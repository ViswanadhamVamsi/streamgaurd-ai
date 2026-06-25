import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import {
  RawEvent,
  GovernanceResult,
  PIIDetection,
  PIIType,
  DataAlert,
} from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 4: Governance Agent
 * Responsibility: Detect and mask PII in streaming data.
 * Maintains lineage trail and audit log.
 * Uses regex patterns + contextual heuristics for PII detection.
 */
export class GovernanceAgent {
  private processedCount = 0;
  private errorCount = 0;
  private isRunning = false;
  private totalPIIMasked = 0;

  // PII detection patterns
  private piiPatterns: Array<{ type: PIIType; pattern: RegExp; fieldHints: string[] }> = [
    {
      type: 'EMAIL',
      pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      fieldHints: ['email', 'mail', 'e_mail', 'email_address'],
    },
    {
      type: 'PHONE',
      pattern: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
      fieldHints: ['phone', 'mobile', 'cell', 'contact', 'tel'],
    },
    {
      type: 'SSN',
      pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
      fieldHints: ['ssn', 'social_security', 'tax_id', 'national_id'],
    },
    {
      type: 'CREDIT_CARD',
      pattern: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
      fieldHints: ['credit_card', 'card_number', 'cc_num', 'payment'],
    },
    {
      type: 'IP_ADDRESS',
      pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
      fieldHints: ['ip', 'ip_address', 'client_ip', 'remote_ip'],
    },
    {
      type: 'DATE_OF_BIRTH',
      pattern: /\b\d{4}-\d{2}-\d{2}\b/g,
      fieldHints: ['dob', 'date_of_birth', 'birth_date', 'birthday'],
    },
  ];

  constructor(private eventBus: EventBus) {
    // Only process validated events (quality-passed events)
    this.eventBus.on('event:validated', (event: RawEvent) => {
      this.processEvent(event);
    });
    // Also scan quarantined events for PII before they hit DLQ
    this.eventBus.on(
      'event:quarantined',
      ({ event }: { event: RawEvent }) => {
        this.processEvent(event);
      }
    );
  }

  start(): void {
    this.isRunning = true;
    logger.info('[GovernanceAgent] Running — PII detection & lineage tracking active');
    this.emitStatus();
  }

  stop(): void {
    this.isRunning = false;
    logger.info('[GovernanceAgent] Stopped.');
  }

  private async processEvent(event: RawEvent): Promise<void> {
    if (!this.isRunning) return;
    try {
      const result = this.scanAndMask(event);
      this.processedCount++;
      this.totalPIIMasked += result.piiDetections.length;

      if (result.piiDetections.length > 0) {
        this.publishPIIAlert(event, result);
        logger.warn(`[GovernanceAgent] PII detected in event ${event.id} from ${event.source}`, {
          piiTypes: result.piiDetections.map((p) => p.piiType),
        });
      }

      this.eventBus.emit('governance:result', result);
      this.eventBus.emit('event:pii-masked', {
        ...event,
        payload: result.maskedPayload,
      });
      this.emitStatus();
    } catch (err) {
      this.errorCount++;
      logger.error('[GovernanceAgent] Error processing event', { eventId: event.id, err });
    }
  }

  private scanAndMask(event: RawEvent): GovernanceResult {
    const detections: PIIDetection[] = [];
    const maskedPayload: Record<string, unknown> = {};
    const lineage: string[] = [
      `source:${event.source}`,
      `topic:${event.topic}`,
      `ingested_at:${event.timestamp}`,
      `governance_scanned_at:${new Date().toISOString()}`,
    ];

    for (const [field, value] of Object.entries(event.payload)) {
      const strValue = value !== null && value !== undefined ? String(value) : '';
      const fieldLower = field.toLowerCase();
      let maskedValue = strValue;
      let foundPII = false;

      // Check field name hints first (high-confidence)
      for (const { type, pattern, fieldHints } of this.piiPatterns) {
        const isHintField = fieldHints.some((h) => fieldLower.includes(h));
        const matchesPattern = pattern.test(strValue);
        pattern.lastIndex = 0; // reset regex

        if (isHintField || matchesPattern) {
          const masked = this.maskValue(type, strValue);
          detections.push({
            field,
            piiType: type,
            maskedValue: masked,
            confidence: isHintField && matchesPattern ? 0.99 : isHintField ? 0.85 : 0.7,
          });
          maskedValue = masked;
          foundPII = true;
          break;
        }
      }

      // Check string values for embedded PII
      if (!foundPII && typeof value === 'string') {
        for (const { type, pattern } of this.piiPatterns) {
          if (pattern.test(value)) {
            pattern.lastIndex = 0;
            const masked: string = value.replace(pattern, (match: string) => this.maskValue(type, match));
            pattern.lastIndex = 0;
            if (masked !== value) {
              detections.push({
                field,
                piiType: type,
                maskedValue: masked,
                confidence: 0.75,
              });
              maskedValue = masked;
              break;
            }
          }
        }
      }

      maskedPayload[field] = foundPII ? maskedValue : value;
    }

    const tags = [
      ...new Set([
        ...(detections.length > 0 ? ['contains-pii', 'gdpr-relevant'] : []),
        `source-${event.source.toLowerCase()}`,
        'stream-processed',
      ]),
    ];

    return {
      eventId: event.id,
      source: event.source,
      piiDetections: detections,
      maskedPayload,
      tags,
      lineage,
      processedAt: new Date().toISOString(),
    };
  }

  private maskValue(type: PIIType, value: string): string {
    switch (type) {
      case 'EMAIL': {
        const [local, domain] = value.split('@');
        return `${local[0]}***@${domain || '***'}`;
      }
      case 'PHONE':
        return value.replace(/\d(?=\d{4})/g, '*');
      case 'SSN':
        return `***-**-${value.slice(-4)}`;
      case 'CREDIT_CARD':
        return `****-****-****-${value.replace(/\D/g, '').slice(-4)}`;
      case 'IP_ADDRESS': {
        const parts = value.split('.');
        return `${parts[0]}.${parts[1]}.***.***`;
      }
      case 'DATE_OF_BIRTH':
        return `${value.slice(0, 4)}-**-**`;
      default:
        return '***REDACTED***';
    }
  }

  private publishPIIAlert(event: RawEvent, result: GovernanceResult): void {
    const alert: DataAlert = {
      id: uuidv4(),
      severity: 'HIGH',
      type: 'PII_DETECTED',
      source: event.source,
      topic: event.topic,
      message: `PII detected & masked in ${event.source}: ${result.piiDetections.map((p) => p.piiType).join(', ')}`,
      details: {
        eventId: event.id,
        piiFields: result.piiDetections.map((p) => ({ field: p.field, type: p.piiType, confidence: p.confidence })),
        tags: result.tags,
      },
      resolved: true, // auto-resolved because masking was applied
      createdAt: new Date().toISOString(),
      resolvedAt: new Date().toISOString(),
    };

    this.eventBus.emit('alert:created', alert);
  }

  private emitStatus(): void {
    this.eventBus.emit('agent:status', {
      name: 'Governance Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    });
  }

  getStatus() {
    return {
      name: 'Governance Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }

  getTotalPIIMasked(): number {
    return this.totalPIIMasked;
  }
}
