import { Kafka, Producer, Consumer, CompressionTypes, logLevel } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import { RawEvent, SourceSystem } from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 1: Ingestion Agent
 * Responsibility: Connect to Confluent Cloud via Kafka, simulate multiple
 * source connectors (ERP, CRM, IoT, API, Database), and publish raw events
 * to the raw-events topic for downstream agents to process.
 */
export class IngestionAgent {
  private kafka: Kafka;
  private producer: Producer;
  private isRunning = false;
  private processedCount = 0;
  private errorCount = 0;
  private simulationIntervals: NodeJS.Timeout[] = [];

  constructor(private eventBus: EventBus) {
    this.kafka = new Kafka({
      clientId: 'streamguard-ingestion-agent',
      brokers: [config.confluent.bootstrapServers],
      ssl: true,
      sasl: {
        mechanism: 'plain',
        username: config.confluent.apiKey,
        password: config.confluent.apiSecret,
      },
      logLevel: logLevel.WARN,
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000,
    });
  }

  async start(): Promise<void> {
    logger.info('[IngestionAgent] Starting...');
    try {
      await this.producer.connect();
      this.isRunning = true;
      this.startSimulatedConnectors();
      logger.info('[IngestionAgent] Running — simulating ERP, CRM, IoT, API, Database connectors');
      this.eventBus.emit('agent:status', {
        name: 'Ingestion Agent',
        status: 'RUNNING',
        lastActivity: new Date().toISOString(),
        processedCount: 0,
        errorCount: 0,
      });
    } catch (err) {
      logger.error('[IngestionAgent] Failed to start', { err });
      this.eventBus.emit('agent:status', {
        name: 'Ingestion Agent',
        status: 'ERROR',
        lastActivity: new Date().toISOString(),
        processedCount: this.processedCount,
        errorCount: ++this.errorCount,
      });
    }
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.simulationIntervals.forEach(clearInterval);
    this.simulationIntervals = [];
    await this.producer.disconnect();
    logger.info('[IngestionAgent] Stopped.');
  }

  // ── Simulated Connectors ─────────────────────────────────────────────────

  private startSimulatedConnectors(): void {
    // ERP connector — order events every 3s
    this.simulationIntervals.push(
      setInterval(() => this.emitERPEvent(), 3000)
    );
    // CRM connector — customer events every 4s
    this.simulationIntervals.push(
      setInterval(() => this.emitCRMEvent(), 4000)
    );
    // IoT connector — sensor readings every 2s
    this.simulationIntervals.push(
      setInterval(() => this.emitIoTEvent(), 2000)
    );
    // Database CDC connector — change events every 5s
    this.simulationIntervals.push(
      setInterval(() => this.emitDatabaseCDCEvent(), 5000)
    );
    // Inject anomalies every 15s to trigger agents
    this.simulationIntervals.push(
      setInterval(() => this.emitAnomalousEvent(), 15000)
    );
    // Inject schema drift every 30s
    this.simulationIntervals.push(
      setInterval(() => this.emitSchemaDriftEvent(), 30000)
    );
  }

  private async publishEvent(event: RawEvent): Promise<void> {
    try {
      await this.producer.send({
        topic: config.topics.rawEvents,
        compression: CompressionTypes.GZIP,
        messages: [
          {
            key: event.id,
            value: JSON.stringify(event),
            headers: {
              source: event.source,
              'schema-version': event.schema_version,
              'event-timestamp': event.timestamp,
            },
          },
        ],
      });
      this.processedCount++;
      this.eventBus.emit('event:ingested', event);
      this.eventBus.emit('agent:status', {
        name: 'Ingestion Agent',
        status: 'RUNNING',
        lastActivity: new Date().toISOString(),
        processedCount: this.processedCount,
        errorCount: this.errorCount,
      });
    } catch (err) {
      this.errorCount++;
      logger.error('[IngestionAgent] Failed to publish event', { eventId: event.id, err });
    }
  }

  private emitERPEvent(): void {
    const event: RawEvent = {
      id: uuidv4(),
      source: 'ERP',
      topic: config.topics.rawEvents,
      timestamp: new Date().toISOString(),
      schema_version: '1.0.0',
      payload: {
        order_id: `ORD-${Math.floor(Math.random() * 100000)}`,
        customer_id: `CUST-${Math.floor(Math.random() * 10000)}`,
        amount: parseFloat((Math.random() * 5000 + 10).toFixed(2)),
        currency: 'USD',
        status: ['CREATED', 'PROCESSING', 'SHIPPED', 'DELIVERED'][Math.floor(Math.random() * 4)],
        product_ids: [uuidv4(), uuidv4()],
        created_at: new Date().toISOString(),
      },
    };
    this.publishEvent(event);
  }

  private emitCRMEvent(): void {
    const event: RawEvent = {
      id: uuidv4(),
      source: 'CRM',
      topic: config.topics.rawEvents,
      timestamp: new Date().toISOString(),
      schema_version: '1.0.0',
      payload: {
        customer_id: `CUST-${Math.floor(Math.random() * 10000)}`,
        name: `Customer ${Math.floor(Math.random() * 1000)}`,
        email: `user${Math.floor(Math.random() * 10000)}@example.com`,
        phone: `+1-555-${String(Math.floor(Math.random() * 9000) + 1000)}`,
        segment: ['PREMIUM', 'STANDARD', 'BASIC'][Math.floor(Math.random() * 3)],
        last_purchase: new Date(Date.now() - Math.random() * 30 * 24 * 3600 * 1000).toISOString(),
        lifetime_value: parseFloat((Math.random() * 50000).toFixed(2)),
      },
    };
    this.publishEvent(event);
  }

  private emitIoTEvent(): void {
    const event: RawEvent = {
      id: uuidv4(),
      source: 'IoT',
      topic: config.topics.rawEvents,
      timestamp: new Date().toISOString(),
      schema_version: '1.0.0',
      payload: {
        device_id: `DEVICE-${Math.floor(Math.random() * 500)}`,
        device_type: ['SENSOR', 'GATEWAY', 'ACTUATOR'][Math.floor(Math.random() * 3)],
        temperature: parseFloat((20 + Math.random() * 40).toFixed(1)),
        humidity: parseFloat((30 + Math.random() * 60).toFixed(1)),
        pressure: parseFloat((980 + Math.random() * 60).toFixed(2)),
        battery_level: parseFloat((Math.random() * 100).toFixed(1)),
        location: {
          lat: parseFloat((12.9716 + Math.random() * 0.1).toFixed(4)),
          lng: parseFloat((77.5946 + Math.random() * 0.1).toFixed(4)),
        },
        reading_at: new Date().toISOString(),
      },
    };
    this.publishEvent(event);
  }

  private emitDatabaseCDCEvent(): void {
    const operations = ['INSERT', 'UPDATE', 'DELETE'] as const;
    const event: RawEvent = {
      id: uuidv4(),
      source: 'Database',
      topic: config.topics.rawEvents,
      timestamp: new Date().toISOString(),
      schema_version: '1.0.0',
      payload: {
        op: operations[Math.floor(Math.random() * 3)],
        table: ['users', 'orders', 'products', 'inventory'][Math.floor(Math.random() * 4)],
        before: null,
        after: {
          id: Math.floor(Math.random() * 100000),
          updated_at: new Date().toISOString(),
          value: Math.random() * 1000,
        },
        lsn: Math.floor(Math.random() * 9999999),
        ts_ms: Date.now(),
      },
    };
    this.publishEvent(event);
  }

  private emitAnomalousEvent(): void {
    const anomalyTypes = [
      // Null critical fields
      {
        id: uuidv4(),
        source: 'ERP' as SourceSystem,
        topic: config.topics.rawEvents,
        timestamp: new Date().toISOString(),
        schema_version: '1.0.0',
        payload: {
          order_id: null,
          customer_id: null,
          amount: -999,
          status: 'UNKNOWN',
        },
      },
      // PII in wrong place
      {
        id: uuidv4(),
        source: 'CRM' as SourceSystem,
        topic: config.topics.rawEvents,
        timestamp: new Date().toISOString(),
        schema_version: '1.0.0',
        payload: {
          customer_id: 'CUST-9999',
          ssn: '123-45-6789',
          credit_card: '4532-1234-5678-9012',
          ip_address: '192.168.1.100',
          dob: '1985-03-15',
          note: 'Customer SSN: 123-45-6789 verified',
        },
      },
      // Extreme value anomaly (IoT)
      {
        id: uuidv4(),
        source: 'IoT' as SourceSystem,
        topic: config.topics.rawEvents,
        timestamp: new Date().toISOString(),
        schema_version: '1.0.0',
        payload: {
          device_id: 'DEVICE-001',
          temperature: 9999.99, // anomaly
          humidity: -50,         // anomaly
          battery_level: 150,    // impossible
        },
      },
    ];
    const anomaly = anomalyTypes[Math.floor(Math.random() * anomalyTypes.length)];
    this.publishEvent(anomaly);
  }

  private emitSchemaDriftEvent(): void {
    // Simulates a schema change from the ERP source
    const event: RawEvent = {
      id: uuidv4(),
      source: 'ERP',
      topic: config.topics.rawEvents,
      timestamp: new Date().toISOString(),
      schema_version: '2.0.0', // Bumped version — triggers drift detection
      payload: {
        order_id: `ORD-DRIFT-${Math.floor(Math.random() * 1000)}`,
        customer_ref: `CUST-${Math.floor(Math.random() * 10000)}`, // renamed field (was customer_id)
        total_amount: parseFloat((Math.random() * 5000 + 10).toFixed(2)), // renamed (was amount)
        currency_code: 'USD', // renamed (was currency)
        order_status: 'CREATED', // renamed (was status)
        // items[] is a new field not in v1.0.0
        items: [{ sku: 'SKU-001', qty: 2, price: 99.99 }],
      },
    };
    this.publishEvent(event);
  }

  getStatus() {
    return {
      name: 'Ingestion Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }
}
