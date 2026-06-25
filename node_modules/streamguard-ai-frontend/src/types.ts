// Shared types mirrored from backend
export type SourceSystem = 'ERP' | 'CRM' | 'IoT' | 'API' | 'Database' | 'Unknown';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AgentStatusType = 'RUNNING' | 'IDLE' | 'ERROR' | 'STARTING';

export interface AgentStatus {
  name: string;
  status: AgentStatusType;
  lastActivity: string;
  processedCount: number;
  errorCount: number;
}

export interface DataAlert {
  id: string;
  severity: AlertSeverity;
  type: string;
  source: SourceSystem;
  topic: string;
  message: string;
  details: Record<string, unknown>;
  resolved: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export interface SchemaDrift {
  subject: string;
  previousVersion: number;
  currentVersion: number;
  addedFields: Array<{ name: string; type: string; nullable: boolean }>;
  removedFields: Array<{ name: string; type: string; nullable: boolean }>;
  typeChanges: Array<{ field: string; from: string; to: string }>;
  isBreaking: boolean;
  detectedAt: string;
}

export interface RootCauseAnalysis {
  eventId: string;
  failureReason: string;
  sourceSystem: SourceSystem;
  affectedFields: string[];
  impactedDownstreamTopics: string[];
  estimatedImpactRecords: number;
  explanation: string;
  suggestedFix: string;
  confidence: number;
  analyzedAt: string;
}

export interface RemediationAction {
  id: string;
  type: 'AUTO_FIX' | 'QUARANTINE' | 'ALERT' | 'SCHEMA_EVOLUTION' | 'ROUTE_TO_DLQ';
  targetEventId: string;
  targetTopic: string;
  description: string;
  status: 'PENDING' | 'APPLIED' | 'FAILED';
  createdAt: string;
  appliedAt?: string;
}

export interface DashboardMetrics {
  totalProcessed: number;
  validRecords: number;
  quarantinedRecords: number;
  schemaDriftsDetected: number;
  piiMasked: number;
  activeAlerts: number;
  agentStatuses: AgentStatus[];
  recentAlerts: DataAlert[];
  qualityScore: number;
  throughputPerMinute: number;
}

export interface WSMessage {
  type: string;
  data: unknown;
  timestamp: string;
}
