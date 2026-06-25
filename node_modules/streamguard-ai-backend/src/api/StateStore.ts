import {
  RawEvent,
  QualityCheckResult,
  DataAlert,
  AgentStatus,
  SchemaDrift,
  RootCauseAnalysis,
  RemediationAction,
  GovernanceResult,
  DashboardMetrics,
} from '../types';

/**
 * In-memory state store — single source of truth for all dashboard data.
 * In production, replace with Redis or a time-series DB.
 */
export class StateStore {
  private ingestedCount = 0;
  private validatedCount = 0;
  private quarantinedCount = 0;
  private schemaDriftCount = 0;
  private piiMaskedCount = 0;

  private alerts: DataAlert[] = [];
  private agentStatuses = new Map<string, AgentStatus>();
  private schemaDrifts: SchemaDrift[] = [];
  private rootCauseAnalyses: RootCauseAnalysis[] = [];
  private remediationActions: RemediationAction[] = [];

  // Throughput ring buffer (last 60 ticks × 5s = 5 min)
  private throughputBuffer: number[] = new Array(60).fill(0);
  private throughputIndex = 0;
  private tickCount = 0;
  private lastTickTime = Date.now();

  recordIngested(event: RawEvent): void {
    this.ingestedCount++;
    this.tickCount++;
  }

  recordValidated(_event: RawEvent): void {
    this.validatedCount++;
  }

  recordQuarantined(_event: RawEvent, _result: QualityCheckResult): void {
    this.quarantinedCount++;
  }

  recordSchemaDrift(drift: SchemaDrift): void {
    this.schemaDriftCount++;
    this.schemaDrifts.unshift(drift);
    if (this.schemaDrifts.length > 50) this.schemaDrifts.pop();
  }

  recordGovernance(result: GovernanceResult): void {
    this.piiMaskedCount += result.piiDetections.length;
  }

  addAlert(alert: DataAlert): void {
    this.alerts.unshift(alert);
    if (this.alerts.length > 200) this.alerts.pop();
  }

  resolveAlert(alertId: string): boolean {
    const alert = this.alerts.find((a) => a.id === alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  updateAgentStatus(status: AgentStatus): void {
    this.agentStatuses.set(status.name, status);
  }

  addRootCauseAnalysis(analysis: RootCauseAnalysis): void {
    this.rootCauseAnalyses.unshift(analysis);
    if (this.rootCauseAnalyses.length > 100) this.rootCauseAnalyses.pop();
  }

  addRemediationAction(action: RemediationAction): void {
    this.remediationActions.unshift(action);
    if (this.remediationActions.length > 100) this.remediationActions.pop();
  }

  getMetrics(): DashboardMetrics {
    // Update throughput
    const now = Date.now();
    if (now - this.lastTickTime >= 5000) {
      this.throughputBuffer[this.throughputIndex % 60] = this.tickCount;
      this.tickCount = 0;
      this.throughputIndex++;
      this.lastTickTime = now;
    }
    const recentThroughput = this.throughputBuffer.reduce((a, b) => a + b, 0) / 60;

    const activeAlerts = this.alerts.filter((a) => !a.resolved).length;
    const qualityScore =
      this.ingestedCount > 0
        ? Math.round(((this.ingestedCount - this.quarantinedCount) / this.ingestedCount) * 100)
        : 100;

    return {
      totalProcessed: this.ingestedCount,
      validRecords: this.validatedCount,
      quarantinedRecords: this.quarantinedCount,
      schemaDriftsDetected: this.schemaDriftCount,
      piiMasked: this.piiMaskedCount,
      activeAlerts,
      agentStatuses: Array.from(this.agentStatuses.values()),
      recentAlerts: this.alerts.slice(0, 20),
      qualityScore,
      throughputPerMinute: Math.round(recentThroughput * 12), // 5s ticks → per minute
    };
  }

  getSnapshot() {
    return {
      metrics: this.getMetrics(),
      schemaDrifts: this.schemaDrifts.slice(0, 10),
      rootCauseAnalyses: this.rootCauseAnalyses.slice(0, 10),
      remediationActions: this.remediationActions.slice(0, 10),
    };
  }

  getAllAlerts(): DataAlert[] {
    return this.alerts;
  }

  getSchemaDrifts(): SchemaDrift[] {
    return this.schemaDrifts;
  }

  getRootCauseAnalyses(): RootCauseAnalysis[] {
    return this.rootCauseAnalyses;
  }

  getRemediationActions(): RemediationAction[] {
    return this.remediationActions;
  }
}
