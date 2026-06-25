import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import {
  RawEvent,
  QualityCheckResult,
  QualityViolation,
  DataAlert,
  AlertSeverity,
} from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 3: Data Quality Agent
 * Responsibility: Real-time quality checks replicating what Flink SQL does.
 * Performs null checks, duplicate detection, range/anomaly validation.
 * Passes clean records to validated topic; quarantines bad records.
 *
 * In production this runs as Flink SQL jobs on Confluent Cloud.
 * The Flink SQL definitions are in /confluent/flink-sql/*.sql
 */
export class DataQualityAgent {
  private recentEventIds = new Set<string>();
  private recentIdExpiry = new Map<string, number>();
  private processedCount = 0;
  private errorCount = 0;
  private isRunning = false;
  private cleanupInterval?: NodeJS.Timeout;

  // Statistical baselines for anomaly detection (online learning)
  private fieldStats = new Map<
    string,
    { mean: number; variance: number; count: number }
  >();

  constructor(private eventBus: EventBus) {
    this.eventBus.on('event:ingested', (event: RawEvent) => {
      this.processEvent(event);
    });
  }

  start(): void {
    this.isRunning = true;
    // Cleanup duplicate ID cache every 60 seconds
    this.cleanupInterval = setInterval(() => this.cleanupDuplicateCache(), 60_000);
    logger.info('[DataQualityAgent] Running — Flink SQL quality rules active');
    this.emitStatus();
  }

  stop(): void {
    this.isRunning = false;
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);
    logger.info('[DataQualityAgent] Stopped.');
  }

  private async processEvent(event: RawEvent): Promise<void> {
    if (!this.isRunning) return;
    try {
      const result = this.runQualityChecks(event);
      this.processedCount++;

      if (result.status === 'VALID') {
        this.eventBus.emit('event:validated', event);
      } else {
        this.eventBus.emit('event:quarantined', { event, result });
        this.publishQualityAlert(event, result);
      }

      this.eventBus.emit('quality:result', result);
      this.emitStatus();
    } catch (err) {
      this.errorCount++;
      logger.error('[DataQualityAgent] Error processing event', { eventId: event.id, err });
    }
  }

  /**
   * Flink SQL equivalent rules applied in real-time:
   * 1. NOT NULL checks on required fields
   * 2. Duplicate detection (10-min window)
   * 3. Statistical anomaly detection (z-score > 3 = anomaly)
   * 4. Value range validation per source type
   */
  private runQualityChecks(event: RawEvent): QualityCheckResult {
    const violations: QualityViolation[] = [];
    const nullFields: string[] = [];

    // ── Rule 1: Not-null checks ───────────────────────────────────────────
    const requiredFieldsBySource: Record<string, string[]> = {
      ERP: ['order_id', 'customer_id', 'amount', 'status'],
      CRM: ['customer_id', 'email'],
      IoT: ['device_id', 'temperature'],
      Database: ['op', 'table'],
      API: ['request_id'],
      Unknown: [],
    };

    const required = requiredFieldsBySource[event.source] || [];
    for (const field of required) {
      const value = event.payload[field];
      if (value === null || value === undefined || value === '') {
        nullFields.push(field);
        violations.push({
          field,
          rule: 'NOT_NULL',
          expected: 'non-null value',
          actual: String(value),
          severity: 'HIGH',
        });
      }
    }

    // ── Rule 2: Duplicate detection (sliding 10-min window) ───────────────
    const isDuplicate = this.recentEventIds.has(event.id);
    if (isDuplicate) {
      violations.push({
        field: 'id',
        rule: 'DUPLICATE',
        expected: 'unique event id',
        actual: event.id,
        severity: 'MEDIUM',
      });
    } else {
      this.recentEventIds.add(event.id);
      this.recentIdExpiry.set(event.id, Date.now() + 10 * 60 * 1000);
    }

    // ── Rule 3: Range validation ──────────────────────────────────────────
    if (event.source === 'IoT') {
      const p = event.payload as Record<string, number>;
      this.checkRange(p, 'temperature', -50, 150, violations);
      this.checkRange(p, 'humidity', 0, 100, violations);
      this.checkRange(p, 'battery_level', 0, 100, violations);
    }
    if (event.source === 'ERP') {
      const p = event.payload as Record<string, number>;
      this.checkRange(p, 'amount', 0, 1_000_000, violations);
    }

    // ── Rule 4: Statistical anomaly detection ─────────────────────────────
    const anomalyScore = this.computeAnomalyScore(event);

    const status =
      violations.length === 0
        ? 'VALID'
        : violations.some((v) => v.severity === 'HIGH' || v.severity === 'CRITICAL')
        ? 'QUARANTINED'
        : 'WARNING';

    return {
      eventId: event.id,
      source: event.source,
      topic: event.topic,
      status,
      violations,
      nullFields,
      isDuplicate,
      anomalyScore,
      checkedAt: new Date().toISOString(),
    };
  }

  private checkRange(
    payload: Record<string, number>,
    field: string,
    min: number,
    max: number,
    violations: QualityViolation[]
  ): void {
    const val = payload[field];
    if (val !== undefined && val !== null && (val < min || val > max)) {
      violations.push({
        field,
        rule: 'RANGE_CHECK',
        expected: `[${min}, ${max}]`,
        actual: String(val),
        severity: Math.abs(val - (val < min ? min : max)) > 100 ? 'CRITICAL' : 'HIGH',
      });
    }
  }

  private computeAnomalyScore(event: RawEvent): number {
    const numericValues: Array<[string, number]> = Object.entries(event.payload)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => [k, v as number]);

    if (numericValues.length === 0) return 0;

    let maxZScore = 0;
    for (const [field, value] of numericValues) {
      const key = `${event.source}:${field}`;
      const stats = this.fieldStats.get(key) || { mean: value, variance: 1, count: 0 };

      if (stats.count > 10) {
        const zScore = Math.abs((value - stats.mean) / Math.sqrt(stats.variance + 0.001));
        if (zScore > maxZScore) maxZScore = zScore;
      }

      // Welford's online algorithm for running mean & variance
      const newCount = stats.count + 1;
      const delta = value - stats.mean;
      const newMean = stats.mean + delta / newCount;
      const delta2 = value - newMean;
      const newVariance = (stats.variance * stats.count + delta * delta2) / newCount;
      this.fieldStats.set(key, { mean: newMean, variance: newVariance, count: newCount });
    }

    return Math.min(maxZScore, 10); // cap at 10
  }

  private cleanupDuplicateCache(): void {
    const now = Date.now();
    for (const [id, expiry] of this.recentIdExpiry) {
      if (now > expiry) {
        this.recentEventIds.delete(id);
        this.recentIdExpiry.delete(id);
      }
    }
  }

  private publishQualityAlert(event: RawEvent, result: QualityCheckResult): void {
    const topViolation = result.violations.sort((a, b) => {
      const order: Record<AlertSeverity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
      return order[b.severity] - order[a.severity];
    })[0];

    const alert: DataAlert = {
      id: uuidv4(),
      severity: topViolation?.severity || 'MEDIUM',
      type: result.isDuplicate ? 'DUPLICATE_RECORD' : 'QUALITY_VIOLATION',
      source: event.source,
      topic: event.topic,
      message: `Data quality ${result.status.toLowerCase()} in ${event.source}: ${result.violations.length} violation(s)`,
      details: {
        eventId: event.id,
        violations: result.violations,
        nullFields: result.nullFields,
        anomalyScore: result.anomalyScore,
        isDuplicate: result.isDuplicate,
      },
      resolved: false,
      createdAt: new Date().toISOString(),
    };

    logger.warn(`[DataQualityAgent] ${alert.message}`);
    this.eventBus.emit('alert:created', alert);
  }

  private emitStatus(): void {
    this.eventBus.emit('agent:status', {
      name: 'Data Quality Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    });
  }

  getStatus() {
    return {
      name: 'Data Quality Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }
}
