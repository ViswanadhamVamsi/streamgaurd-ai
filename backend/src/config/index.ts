import dotenv from 'dotenv';
dotenv.config();

export const config = {
  confluent: {
    bootstrapServers: process.env.CONFLUENT_BOOTSTRAP_SERVERS || '',
    apiKey: process.env.CONFLUENT_API_KEY || '',
    apiSecret: process.env.CONFLUENT_API_SECRET || '',
    clusterId: process.env.CONFLUENT_CLUSTER_ID || '',
    cloudApiKey: process.env.CONFLUENT_CLOUD_API_KEY || '',
    cloudApiSecret: process.env.CONFLUENT_CLOUD_API_SECRET || '',
    envId: process.env.CONFLUENT_ENV_ID || '',
  },
  schemaRegistry: {
    url: process.env.SCHEMA_REGISTRY_URL || '',
    apiKey: process.env.SCHEMA_REGISTRY_API_KEY || '',
    apiSecret: process.env.SCHEMA_REGISTRY_API_SECRET || '',
  },
  flink: {
    computePoolId: process.env.FLINK_COMPUTE_POOL_ID || '',
    restEndpoint: process.env.FLINK_REST_ENDPOINT || '',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o',
  },
  app: {
    port: parseInt(process.env.PORT || '4000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    logLevel: process.env.LOG_LEVEL || 'info',
  },
  topics: {
    rawEvents: process.env.TOPIC_RAW_EVENTS || 'raw-events',
    validated: process.env.TOPIC_VALIDATED || 'validated-events',
    quarantine: process.env.TOPIC_QUARANTINE || 'quarantine-events',
    alerts: process.env.TOPIC_ALERTS || 'data-quality-alerts',
    piiMasked: process.env.TOPIC_PII_MASKED || 'pii-masked-events',
    auditLog: process.env.TOPIC_AUDIT_LOG || 'audit-log',
    remediation: process.env.TOPIC_REMEDIATION || 'remediation-actions',
  },
};
