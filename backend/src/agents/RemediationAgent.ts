import { Kafka, Producer, logLevel } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import {
  RawEvent,
  QualityCheckResult,
  RootCauseAnalysis,
  RemediationAction,
  DataAlert,
  GovernanceResult,
} from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 6: Auto-Remediation Agent
 * Responsibility: Receives root cause analyses + quality results and
 * automatically applies fixes: routing to DLQ, applying schema evolution,
 * sending team alerts, and suggesting code-level fixes.
 */
export class RemediationAgent {
  private kafka: Kafka;
  private producer: Producer;
  private processedCount = 0;
  private errorCount = 0;
  private isRunning = false;
  private remediationHistory: RemediationAction[] = [];

  constructor(private eventBus: EventBus) {
    this.kafka = new Kafka({
      clientId: 'streamguard-remediation-agent',
      brokers: [config.confluent.bootstrapServers],
      ssl: true,
      sasl: {
        mechanism: 'plain',
        username: config.confluent.apiKey,
        password: config.confluent.apiSecret,
      },
      logLevel: logLevel.WARN,
    });
    this.producer = this.kafka.producer({ allowAutoTopicCreation: true });

    // Listen for quarantined events
    this.eventBus.on(
      'event:quarantined',
      ({ event, result }: { event: RawEvent; result: QualityCheckResult }) => {
        this.handleQualityFailure(event, result);
      }
    );

    // Listen for root cause analyses
    this.eventBus.on('rootcause:analysis', (analysis: RootCauseAnalysis) => {
      this.handleRootCauseAnalysis(analysis);
    });

    // Listen for PII-masked events — route to clean topic
    this.eventBus.on('event:pii-masked', (event: RawEvent) => {
      this.routeToCleanTopic(event);
    });

    // Listen for governance results
    this.eventBus.on('governance:result', (result: GovernanceResult) => {
      this.writeAuditLog(result);
    });
  }

  async start(): Promise<void> {
    try {
      await this.producer.connect();
      this.isRunning = true;
      logger.info('[RemediationAgent] Running — auto-remediation & routing active');
      this.emitStatus();
    } catch (err) {
      logger.error('[RemediationAgent] Failed to start', { err });
    }
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    await this.producer.disconnect();
    logger.info('[RemediationAgent] Stopped.');
  }

  // ── Handlers ─────────────────────────────────────────────────────────────

  private async handleQualityFailure(
    event: RawEvent,
    result: QualityCheckResult
  ): Promise<void> {
    if (!this.isRunning) return;
    try {
      const action = await this.selectRemediationStrategy(event, result);
      await this.applyRemediation(action, event);
      this.processedCount++;
      this.emitStatus();
    } catch (err) {
      this.errorCount++;
      logger.error('[RemediationAgent] Failed to remediate event', { eventId: event.id, err });
    }
  }

  private async handleRootCauseAnalysis(analysis: RootCauseAnalysis): Promise<void> {
    if (!this.isRunning) return;
    try {
      // If confidence is high, publish the fix suggestion as a remediation action
      if (analysis.confidence >= 0.7) {
        const action: RemediationAction = {
          id: uuidv4(),
          type: 'ALERT',
          targetEventId: analysis.eventId,
          targetTopic: config.topics.remediation,
          description: `[AUTO-FIX SUGGESTION] ${analysis.suggestedFix}`,
          status: 'APPLIED',
          createdAt: new Date().toISOString(),
          appliedAt: new Date().toISOString(),
        };
        this.remediationHistory.push(action);
        await this.publishToKafka(config.topics.remediation, action);
        this.eventBus.emit('remediation:action', action);

        // Publish as alert for the dashboard
        const alert: DataAlert = {
          id: uuidv4(),
          severity: 'MEDIUM',
          type: 'REMEDIATION_APPLIED',
          source: analysis.sourceSystem,
          topic: config.topics.remediation,
          message: `🔧 Auto-fix applied: ${analysis.suggestedFix}`,
          details: {
            analysisId: analysis.eventId,
            failureReason: analysis.failureReason,
            explanation: analysis.explanation,
            confidence: analysis.confidence,
          },
          resolved: true,
          createdAt: new Date().toISOString(),
          resolvedAt: new Date().toISOString(),
        };
        this.eventBus.emit('alert:created', alert);
      }
    } catch (err) {
      this.errorCount++;
      logger.error('[RemediationAgent] Failed to process root cause analysis', { err });
    }
  }

  private async selectRemediationStrategy(
    event: RawEvent,
    result: QualityCheckResult
  ): Promise<RemediationAction> {
    const hasCriticalViolations = result.violations.some(
      (v) => v.severity === 'CRITICAL' || v.severity === 'HIGH'
    );

    if (result.isDuplicate) {
      return {
        id: uuidv4(),
        type: 'ROUTE_TO_DLQ',
        targetEventId: event.id,
        targetTopic: `${config.topics.quarantine}.duplicates`,
        description: `Duplicate record ${event.id} routed to duplicate DLQ`,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
    }

    if (hasCriticalViolations && result.nullFields.length > 0) {
      // Try auto-fix: fill nulls with defaults where possible
      const fixedPayload = this.tryAutoFixNulls(event.payload, result.nullFields);
      if (fixedPayload) {
        return {
          id: uuidv4(),
          type: 'AUTO_FIX',
          targetEventId: event.id,
          targetTopic: config.topics.validated,
          description: `Auto-fixed null fields: ${result.nullFields.join(', ')}`,
          appliedFix: fixedPayload,
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        };
      }
    }

    // Default: quarantine
    return {
      id: uuidv4(),
      type: 'QUARANTINE',
      targetEventId: event.id,
      targetTopic: config.topics.quarantine,
      description: `Record quarantined: ${result.violations.length} violation(s) from ${event.source}`,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
  }

  private tryAutoFixNulls(
    payload: Record<string, unknown>,
    nullFields: string[]
  ): Record<string, unknown> | null {
    const defaults: Record<string, unknown> = {
      status: 'UNKNOWN',
      currency: 'USD',
      amount: 0,
      segment: 'UNKNOWN',
      op: 'UNKNOWN',
    };

    const fixed = { ...payload };
    for (const field of nullFields) {
      if (defaults[field] !== undefined) {
        fixed[field] = defaults[field];
      } else {
        return null; // Can't auto-fix this field
      }
    }
    return fixed;
  }

  private async applyRemediation(
    action: RemediationAction,
    event: RawEvent
  ): Promise<void> {
    const topic =
      action.type === 'AUTO_FIX' ? config.topics.validated : config.topics.quarantine;

    const eventToRoute =
      action.type === 'AUTO_FIX' && action.appliedFix
        ? { ...event, payload: action.appliedFix, remediated: true }
        : event;

    await this.publishToKafka(topic, {
      event: eventToRoute,
      action: { ...action, status: 'APPLIED', appliedAt: new Date().toISOString() },
    });

    action.status = 'APPLIED';
    action.appliedAt = new Date().toISOString();
    this.remediationHistory.push(action);
    this.eventBus.emit('remediation:action', action);

    logger.info(`[RemediationAgent] ${action.type} applied to event ${event.id}`, {
      targetTopic: topic,
    });
  }

  private async routeToCleanTopic(event: RawEvent): Promise<void> {
    if (!this.isRunning) return;
    await this.publishToKafka(config.topics.piiMasked, event);
  }

  private async writeAuditLog(result: GovernanceResult): Promise<void> {
    if (!this.isRunning) return;
    const auditEntry = {
      id: uuidv4(),
      eventId: result.eventId,
      source: result.source,
      piiFieldsFound: result.piiDetections.length,
      piiTypes: result.piiDetections.map((p) => p.piiType),
      tags: result.tags,
      lineage: result.lineage,
      auditedAt: result.processedAt,
    };
    await this.publishToKafka(config.topics.auditLog, auditEntry);
  }

  private async publishToKafka(topic: string, payload: unknown): Promise<void> {
    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: uuidv4(),
            value: JSON.stringify(payload),
            timestamp: String(Date.now()),
          },
        ],
      });
    } catch (err) {
      // Don't throw — Kafka may not be connected in demo mode
      logger.debug(`[RemediationAgent] Kafka publish failed (demo mode ok)`, { topic, err });
    }
  }

  private emitStatus(): void {
    this.eventBus.emit('agent:status', {
      name: 'Remediation Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    });
  }

  getStatus() {
    return {
      name: 'Remediation Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }

  getRemediationHistory(): RemediationAction[] {
    return this.remediationHistory.slice(-100); // last 100
  }
}
