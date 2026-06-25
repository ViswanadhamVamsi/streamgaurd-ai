import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import {
  RawEvent,
  SchemaVersion,
  SchemaDrift,
  SchemaField,
  DataAlert,
} from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 2: Data Contract Agent
 * Responsibility: Detect schema drift by comparing incoming event schema versions
 * against the Confluent Schema Registry. Flags breaking changes and publishes
 * alerts when schemas evolve unexpectedly.
 */
export class DataContractAgent {
  private schemaCache = new Map<string, SchemaVersion>();
  private processedCount = 0;
  private errorCount = 0;
  private isRunning = false;
  private readonly srBase: string;
  private readonly srAuth: string;

  constructor(private eventBus: EventBus) {
    this.srBase = config.schemaRegistry.url;
    this.srAuth = Buffer.from(
      `${config.schemaRegistry.apiKey}:${config.schemaRegistry.apiSecret}`
    ).toString('base64');

    // Listen for ingested events
    this.eventBus.on('event:ingested', (event: RawEvent) => {
      this.processEvent(event);
    });
  }

  start(): void {
    this.isRunning = true;
    logger.info('[DataContractAgent] Running — watching Schema Registry for drift');
    this.emitStatus();
  }

  stop(): void {
    this.isRunning = false;
    logger.info('[DataContractAgent] Stopped.');
  }

  private async processEvent(event: RawEvent): Promise<void> {
    if (!this.isRunning) return;
    try {
      const subject = `${event.source.toLowerCase()}-${event.schema_version}`;
      const drift = await this.detectSchemaDrift(event, subject);

      if (drift) {
        this.publishDriftAlert(drift, event);
      }
      this.processedCount++;
      this.emitStatus();
    } catch (err) {
      this.errorCount++;
      logger.error('[DataContractAgent] Error processing event', { eventId: event.id, err });
    }
  }

  /**
   * Compare incoming payload fields to the registered schema.
   * Uses Schema Registry REST API to fetch the latest schema.
   */
  private async detectSchemaDrift(
    event: RawEvent,
    subject: string
  ): Promise<SchemaDrift | null> {
    const cachedSchema = this.schemaCache.get(event.source);
    const incomingFields = this.extractFields(event.payload);

    // Register / retrieve schema from Schema Registry
    let registeredSchema: SchemaVersion | null = null;
    try {
      registeredSchema = await this.getLatestSchema(subject);
    } catch {
      // First time seeing this subject — register it
      await this.registerSchema(subject, incomingFields, event.schema_version);
      this.schemaCache.set(event.source, {
        subject,
        version: 1,
        id: 1,
        schema: JSON.stringify(incomingFields),
        fields: incomingFields,
        registeredAt: new Date().toISOString(),
      });
      return null;
    }

    if (!cachedSchema && registeredSchema) {
      this.schemaCache.set(event.source, registeredSchema);
      return null;
    }

    if (!cachedSchema) return null;

    // Compare fields
    const prevFields = cachedSchema.fields;
    const addedFields = incomingFields.filter(
      (f) => !prevFields.find((p) => p.name === f.name)
    );
    const removedFields = prevFields.filter(
      (p) => !incomingFields.find((f) => f.name === p.name)
    );
    const typeChanges = incomingFields
      .filter((f) => {
        const prev = prevFields.find((p) => p.name === f.name);
        return prev && prev.type !== f.type;
      })
      .map((f) => ({
        field: f.name,
        from: prevFields.find((p) => p.name === f.name)!.type,
        to: f.type,
      }));

    const isBreaking =
      removedFields.length > 0 ||
      typeChanges.length > 0 ||
      event.schema_version !== cachedSchema.version.toString();

    if (addedFields.length > 0 || removedFields.length > 0 || typeChanges.length > 0) {
      const drift: SchemaDrift = {
        subject,
        previousVersion: cachedSchema.version,
        currentVersion: cachedSchema.version + 1,
        addedFields,
        removedFields,
        typeChanges,
        isBreaking,
        detectedAt: new Date().toISOString(),
      };
      // Update cache
      this.schemaCache.set(event.source, {
        ...cachedSchema,
        version: cachedSchema.version + 1,
        fields: incomingFields,
      });
      return drift;
    }

    return null;
  }

  private extractFields(payload: Record<string, unknown>): SchemaField[] {
    return Object.entries(payload).map(([name, value]) => ({
      name,
      type: this.inferType(value),
      nullable: value === null || value === undefined,
    }));
  }

  private inferType(value: unknown): string {
    if (value === null || value === undefined) return 'null';
    if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'string') return 'string';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';
    return 'unknown';
  }

  private async getLatestSchema(subject: string): Promise<SchemaVersion> {
    const response = await axios.get(
      `${this.srBase}/subjects/${encodeURIComponent(subject)}/versions/latest`,
      { headers: { Authorization: `Basic ${this.srAuth}` }, timeout: 5000 }
    );
    const parsed = JSON.parse(response.data.schema);
    return {
      subject,
      version: response.data.version,
      id: response.data.id,
      schema: response.data.schema,
      fields: parsed.fields || [],
      registeredAt: new Date().toISOString(),
    };
  }

  private async registerSchema(
    subject: string,
    fields: SchemaField[],
    version: string
  ): Promise<void> {
    const avroSchema = {
      type: 'record',
      name: subject.replace(/-/g, '_'),
      namespace: 'ai.streamguard',
      fields: fields.map((f) => ({
        name: f.name,
        type: f.nullable ? [f.type, 'null'] : f.type,
      })),
    };
    await axios.post(
      `${this.srBase}/subjects/${encodeURIComponent(subject)}/versions`,
      { schema: JSON.stringify(avroSchema) },
      {
        headers: {
          Authorization: `Basic ${this.srAuth}`,
          'Content-Type': 'application/vnd.schemaregistry.v1+json',
        },
        timeout: 5000,
      }
    );
    logger.info(`[DataContractAgent] Registered new schema for subject ${subject}`);
  }

  private publishDriftAlert(drift: SchemaDrift, event: RawEvent): void {
    const alert: DataAlert = {
      id: uuidv4(),
      severity: drift.isBreaking ? 'CRITICAL' : 'HIGH',
      type: 'SCHEMA_DRIFT',
      source: event.source,
      topic: event.topic,
      message: drift.isBreaking
        ? `Breaking schema change detected in ${event.source} (v${drift.previousVersion} → v${drift.currentVersion})`
        : `Additive schema change in ${event.source} (v${drift.previousVersion} → v${drift.currentVersion})`,
      details: {
        subject: drift.subject,
        addedFields: drift.addedFields.map((f) => f.name),
        removedFields: drift.removedFields.map((f) => f.name),
        typeChanges: drift.typeChanges,
        isBreaking: drift.isBreaking,
      },
      resolved: false,
      createdAt: drift.detectedAt,
    };

    logger.warn(`[DataContractAgent] Schema drift detected: ${alert.message}`, {
      drift,
    });
    this.eventBus.emit('alert:created', alert);
    this.eventBus.emit('schema:drift', drift);
  }

  private emitStatus(): void {
    this.eventBus.emit('agent:status', {
      name: 'Data Contract Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    });
  }

  getStatus() {
    return {
      name: 'Data Contract Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }
}
