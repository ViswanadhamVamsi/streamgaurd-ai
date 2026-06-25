import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { config } from './config';
import { logger } from './utils/logger';
import { globalEventBus } from './agents/EventBus';
import { IngestionAgent } from './agents/IngestionAgent';
import { DataContractAgent } from './agents/DataContractAgent';
import { DataQualityAgent } from './agents/DataQualityAgent';
import { GovernanceAgent } from './agents/GovernanceAgent';
import { RootCauseAgent } from './agents/RootCauseAgent';
import { RemediationAgent } from './agents/RemediationAgent';
import { metricsRouter } from './api/metrics';
import { alertsRouter } from './api/alerts';
import { agentsRouter } from './api/agents';
import { StateStore } from './api/StateStore';

// ── Express App ─────────────────────────────────────────────────────────────
const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

// ── HTTP + WebSocket Server ──────────────────────────────────────────────────
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

// ── State Store (in-memory, shared between all routes) ───────────────────────
export const stateStore = new StateStore();

// ── Agents ──────────────────────────────────────────────────────────────────
const ingestionAgent = new IngestionAgent(globalEventBus);
const contractAgent = new DataContractAgent(globalEventBus);
const qualityAgent = new DataQualityAgent(globalEventBus);
const governanceAgent = new GovernanceAgent(globalEventBus);
const rootCauseAgent = new RootCauseAgent(globalEventBus);
const remediationAgent = new RemediationAgent(globalEventBus);

// ── Register API Routes ──────────────────────────────────────────────────────
app.use('/api/metrics', metricsRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/agents', agentsRouter);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// ── WebSocket: broadcast agent events to dashboard ───────────────────────────
function broadcast(type: string, data: unknown): void {
  const payload = JSON.stringify({ type, data, timestamp: new Date().toISOString() });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

wss.on('connection', (ws) => {
  logger.info('[WS] Client connected');
  // Send current state snapshot on connect
  ws.send(
    JSON.stringify({
      type: 'SNAPSHOT',
      data: stateStore.getSnapshot(),
      timestamp: new Date().toISOString(),
    })
  );
  ws.on('close', () => logger.info('[WS] Client disconnected'));
});

// ── Wire EventBus → StateStore + WebSocket ───────────────────────────────────
globalEventBus.on('event:ingested', (event) => {
  stateStore.recordIngested(event);
  broadcast('EVENT_INGESTED', { id: event.id, source: event.source, timestamp: event.timestamp });
});

globalEventBus.on('event:validated', (event) => {
  stateStore.recordValidated(event);
  broadcast('EVENT_VALIDATED', { id: event.id, source: event.source });
});

globalEventBus.on('event:quarantined', ({ event, result }) => {
  stateStore.recordQuarantined(event, result);
  broadcast('EVENT_QUARANTINED', {
    id: event.id,
    source: event.source,
    violations: result.violations,
  });
});

globalEventBus.on('alert:created', (alert) => {
  stateStore.addAlert(alert);
  broadcast('ALERT_CREATED', alert);
});

globalEventBus.on('agent:status', (status) => {
  stateStore.updateAgentStatus(status);
  broadcast('AGENT_STATUS', status);
});

globalEventBus.on('schema:drift', (drift) => {
  stateStore.recordSchemaDrift(drift);
  broadcast('SCHEMA_DRIFT', drift);
});

globalEventBus.on('rootcause:analysis', (analysis) => {
  stateStore.addRootCauseAnalysis(analysis);
  broadcast('ROOT_CAUSE_ANALYSIS', analysis);
});

globalEventBus.on('remediation:action', (action) => {
  stateStore.addRemediationAction(action);
  broadcast('REMEDIATION_ACTION', action);
});

globalEventBus.on('governance:result', (result) => {
  stateStore.recordGovernance(result);
  broadcast('GOVERNANCE_RESULT', {
    eventId: result.eventId,
    piiCount: result.piiDetections.length,
    piiTypes: result.piiDetections.map((p: { piiType: string }) => p.piiType),
  });
});

// ── Broadcast live metrics every 5 seconds ───────────────────────────────────
setInterval(() => {
  broadcast('METRICS_UPDATE', stateStore.getMetrics());
}, 5000);

// ── Start All Agents ─────────────────────────────────────────────────────────
async function startAgents(): Promise<void> {
  logger.info('Starting StreamGuard AI agents...');

  contractAgent.start();
  qualityAgent.start();
  governanceAgent.start();
  rootCauseAgent.start();
  await remediationAgent.start();

  // Ingestion agent connects to Kafka last
  try {
    await ingestionAgent.start();
  } catch (err) {
    logger.warn(
      '[Orchestrator] Ingestion agent Kafka connect failed — running in demo/simulation mode',
      { err }
    );
    // Start simulation mode without real Kafka connection
    startDemoSimulation();
  }
}

/**
 * Demo simulation mode — generates synthetic events when Kafka is unavailable.
 * This allows the dashboard to work without a real Confluent Cloud connection.
 */
function startDemoSimulation(): void {
  logger.info('[Orchestrator] Demo simulation mode active');
  const { v4: uuidv4 } = require('uuid');
  const sources = ['ERP', 'CRM', 'IoT', 'Database'] as const;

  setInterval(() => {
    const source = sources[Math.floor(Math.random() * sources.length)];
    const shouldFail = Math.random() < 0.2; // 20% failure rate for demo
    const hasPII = Math.random() < 0.15;

    const event = {
      id: uuidv4(),
      source,
      topic: 'raw-events',
      timestamp: new Date().toISOString(),
      schema_version: shouldFail && Math.random() < 0.3 ? '2.0.0' : '1.0.0',
      payload: buildDemoPayload(source, shouldFail, hasPII),
    };

    globalEventBus.emit('event:ingested', event);
  }, 2000);
}

function buildDemoPayload(
  source: string,
  shouldFail: boolean,
  hasPII: boolean
): Record<string, unknown> {
  const base: Record<string, Record<string, unknown>> = {
    ERP: {
      order_id: shouldFail ? null : `ORD-${Math.floor(Math.random() * 99999)}`,
      customer_id: `CUST-${Math.floor(Math.random() * 9999)}`,
      amount: shouldFail ? -999 : parseFloat((Math.random() * 5000).toFixed(2)),
      status: 'CREATED',
    },
    CRM: {
      customer_id: `CUST-${Math.floor(Math.random() * 9999)}`,
      email: hasPII ? `user${Math.floor(Math.random() * 9999)}@gmail.com` : `u***@example.com`,
      phone: hasPII ? `+1-555-${Math.floor(Math.random() * 9000) + 1000}` : undefined,
      ssn: hasPII ? '123-45-6789' : undefined,
    },
    IoT: {
      device_id: `DEVICE-${Math.floor(Math.random() * 500)}`,
      temperature: shouldFail ? 9999 : parseFloat((20 + Math.random() * 40).toFixed(1)),
      humidity: shouldFail ? -50 : parseFloat((30 + Math.random() * 60).toFixed(1)),
      battery_level: parseFloat((Math.random() * 100).toFixed(1)),
    },
    Database: {
      op: ['INSERT', 'UPDATE', 'DELETE'][Math.floor(Math.random() * 3)],
      table: ['users', 'orders', 'products'][Math.floor(Math.random() * 3)],
      after: { id: Math.floor(Math.random() * 99999), value: Math.random() * 1000 },
      ts_ms: Date.now(),
    },
  };
  return base[source] || base.ERP;
}

// ── Boot ─────────────────────────────────────────────────────────────────────
httpServer.listen(config.app.port, async () => {
  logger.info(`StreamGuard AI server running on port ${config.app.port}`);
  await startAgents();
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down gracefully...');
  await ingestionAgent.stop();
  await remediationAgent.stop();
  process.exit(0);
});
