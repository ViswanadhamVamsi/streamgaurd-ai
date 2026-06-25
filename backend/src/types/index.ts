// Shared types for all StreamGuard AI agents

export type SourceSystem = 'ERP' | 'CRM' | 'IoT' | 'API' | 'Database' | 'Unknown';

export type DataQualityStatus = 'VALID' | 'INVALID' | 'QUARANTINED' | 'WARNING';

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type PIIType =
  | 'EMAIL'
  | 'PHONE'
  | 'SSN'
  | 'CREDIT_CARD'
  | 'IP_ADDRESS'
  | 'NAME'
  | 'ADDRESS'
  | 'DATE_OF_BIRTH';

export interface RawEvent {
  id: string;
  source: SourceSystem;
  topic: string;
  timestamp: string;
  schema_version: string;
  payload: Record<string, unknown>;
}

export interface SchemaField {
  name: string;
  type: string;
  nullable: boolean;
}

export interface SchemaVersion {
  subject: string;
  version: number;
  id: number;
  schema: string;
  fields: SchemaField[];
  registeredAt: string;
}

export interface SchemaDrift {
  subject: string;
  previousVersion: number;
  currentVersion: number;
  addedFields: SchemaField[];
  removedFields: SchemaField[];
  typeChanges: Array<{ field: string; from: string; to: string }>;
  isBreaking: boolean;
  detectedAt: string;
}

export interface QualityViolation {
  field: string;
  rule: string;
  expected: string;
  actual: string;
  severity: AlertSeverity;
}

export interface QualityCheckResult {
  eventId: string;
  source: SourceSystem;
  topic: string;
  status: DataQualityStatus;
  violations: QualityViolation[];
  nullFields: string[];
  isDuplicate: boolean;
  anomalyScore: number;
  checkedAt: string;
}

export interface PIIDetection {
  field: string;
  piiType: PIIType;
  maskedValue: string;
  originalValue?: string; // only in secure audit log
  confidence: number;
}

export interface GovernanceResult {
  eventId: string;
  source: SourceSystem;
  piiDetections: PIIDetection[];
  maskedPayload: Record<string, unknown>;
  tags: string[];
  lineage: string[];
  processedAt: string;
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
  appliedFix?: Record<string, unknown>;
  status: 'PENDING' | 'APPLIED' | 'FAILED';
  createdAt: string;
  appliedAt?: string;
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

export interface AgentStatus {
  name: string;
  status: 'RUNNING' | 'IDLE' | 'ERROR' | 'STARTING';
  lastActivity: string;
  processedCount: number;
  errorCount: number;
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
