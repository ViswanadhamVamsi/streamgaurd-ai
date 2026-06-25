import OpenAI from 'openai';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import {
  RawEvent,
  QualityCheckResult,
  SchemaDrift,
  RootCauseAnalysis,
  SourceSystem,
} from '../types';
import { EventBus } from './EventBus';

/**
 * Agent 5: AI Root Cause Agent
 * Responsibility: Uses OpenAI GPT-4o (Flink AI Model Inference equivalent)
 * to explain WHY records failed, which source caused it, and what the
 * business impact is. Produces human-readable root cause analyses.
 */
export class RootCauseAgent {
  private openai: OpenAI;
  private processedCount = 0;
  private errorCount = 0;
  private isRunning = false;
  private analysisQueue: Array<{
    event: RawEvent;
    qualityResult?: QualityCheckResult;
    drift?: SchemaDrift;
  }> = [];
  private isProcessingQueue = false;

  constructor(private eventBus: EventBus) {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });

    // Listen for quarantined events (quality failures)
    this.eventBus.on(
      'event:quarantined',
      ({ event, result }: { event: RawEvent; result: QualityCheckResult }) => {
        this.analysisQueue.push({ event, qualityResult: result });
        this.processQueue();
      }
    );

    // Listen for schema drift events
    this.eventBus.on('schema:drift', (drift: SchemaDrift) => {
      // Create a synthetic event for drift analysis
      const syntheticEvent: RawEvent = {
        id: uuidv4(),
        source: 'Unknown',
        topic: drift.subject,
        timestamp: drift.detectedAt,
        schema_version: String(drift.currentVersion),
        payload: { drift_subject: drift.subject },
      };
      this.analysisQueue.push({ event: syntheticEvent, drift });
      this.processQueue();
    });
  }

  start(): void {
    this.isRunning = true;
    logger.info('[RootCauseAgent] Running — GPT-4o powered root cause analysis active');
    this.emitStatus();
  }

  stop(): void {
    this.isRunning = false;
    logger.info('[RootCauseAgent] Stopped.');
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || !this.isRunning) return;
    this.isProcessingQueue = true;

    while (this.analysisQueue.length > 0 && this.isRunning) {
      const item = this.analysisQueue.shift()!;
      await this.analyzeFailure(item);
      // Rate limiting — avoid OpenAI throttle
      await new Promise((r) => setTimeout(r, 500));
    }

    this.isProcessingQueue = false;
  }

  private async analyzeFailure(item: {
    event: RawEvent;
    qualityResult?: QualityCheckResult;
    drift?: SchemaDrift;
  }): Promise<void> {
    try {
      const prompt = this.buildPrompt(item);
      const response = await this.openai.chat.completions.create({
        model: config.openai.model,
        messages: [
          {
            role: 'system',
            content: `You are StreamGuard AI's Root Cause Analysis engine. 
You analyze streaming data failures and produce concise, actionable root cause analyses.
Always respond with a valid JSON object matching this schema exactly:
{
  "failureReason": "string — one line, what broke",
  "sourceSystem": "ERP|CRM|IoT|API|Database|Unknown",
  "affectedFields": ["field1", "field2"],
  "impactedDownstreamTopics": ["topic1", "topic2"],
  "estimatedImpactRecords": number,
  "explanation": "string — 2-3 sentences explaining the root cause",
  "suggestedFix": "string — specific, actionable fix in 1-2 sentences",
  "confidence": number between 0 and 1
}`,
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 500,
        response_format: { type: 'json_object' },
      });

      const raw = response.choices[0]?.message?.content || '{}';
      const parsed = JSON.parse(raw);

      const analysis: RootCauseAnalysis = {
        eventId: item.event.id,
        failureReason: parsed.failureReason || 'Unknown failure',
        sourceSystem: (parsed.sourceSystem as SourceSystem) || item.event.source,
        affectedFields: parsed.affectedFields || [],
        impactedDownstreamTopics: parsed.impactedDownstreamTopics || [config.topics.validated],
        estimatedImpactRecords: parsed.estimatedImpactRecords || 1,
        explanation: parsed.explanation || '',
        suggestedFix: parsed.suggestedFix || '',
        confidence: parsed.confidence || 0.5,
        analyzedAt: new Date().toISOString(),
      };

      this.processedCount++;
      logger.info(`[RootCauseAgent] Analysis complete for event ${item.event.id}`, {
        reason: analysis.failureReason,
        confidence: analysis.confidence,
      });

      this.eventBus.emit('rootcause:analysis', analysis);
      this.emitStatus();
    } catch (err) {
      this.errorCount++;
      logger.error('[RootCauseAgent] OpenAI analysis failed — using fallback', {
        eventId: item.event.id,
        err,
      });
      // Fallback: rule-based analysis when OpenAI is unavailable
      const fallback = this.fallbackAnalysis(item);
      this.eventBus.emit('rootcause:analysis', fallback);
    }
  }

  private buildPrompt(item: {
    event: RawEvent;
    qualityResult?: QualityCheckResult;
    drift?: SchemaDrift;
  }): string {
    if (item.drift) {
      return `A schema drift was detected in the data stream.
Source Event ID: ${item.event.id}
Schema Subject: ${item.drift.subject}
Previous Version: ${item.drift.previousVersion}
Current Version: ${item.drift.currentVersion}
Added Fields: ${JSON.stringify(item.drift.addedFields.map((f) => f.name))}
Removed Fields: ${JSON.stringify(item.drift.removedFields.map((f) => f.name))}
Type Changes: ${JSON.stringify(item.drift.typeChanges)}
Is Breaking Change: ${item.drift.isBreaking}

Analyze this schema drift and provide root cause analysis.`;
    }

    return `A data quality failure occurred in the streaming pipeline.
Event ID: ${item.event.id}
Source System: ${item.event.source}
Topic: ${item.event.topic}
Schema Version: ${item.event.schema_version}
Timestamp: ${item.event.timestamp}
Payload (redacted): ${JSON.stringify(
      Object.entries(item.event.payload).reduce((acc, [k, v]) => {
        // Redact PII-looking fields before sending to OpenAI
        const piFields = ['email', 'phone', 'ssn', 'credit_card', 'dob'];
        acc[k] = piFields.some((p) => k.toLowerCase().includes(p)) ? '[REDACTED]' : v;
        return acc;
      }, {} as Record<string, unknown>)
    )}
Quality Violations: ${JSON.stringify(item.qualityResult?.violations)}
Null Fields: ${JSON.stringify(item.qualityResult?.nullFields)}
Anomaly Score: ${item.qualityResult?.anomalyScore}
Is Duplicate: ${item.qualityResult?.isDuplicate}

Provide a root cause analysis for why this record failed quality checks.`;
  }

  private fallbackAnalysis(item: {
    event: RawEvent;
    qualityResult?: QualityCheckResult;
    drift?: SchemaDrift;
  }): RootCauseAnalysis {
    const qr = item.qualityResult;
    let reason = 'Data quality violation detected';
    let fix = 'Review source system data before publishing';

    if (item.drift?.isBreaking) {
      reason = `Breaking schema change in ${item.drift.subject}`;
      fix = 'Use Schema Registry compatibility checks before deploying schema changes';
    } else if (qr?.isDuplicate) {
      reason = `Duplicate event detected — event ID ${item.event.id} already processed`;
      fix = 'Implement idempotency keys in the source connector';
    } else if (qr && qr.nullFields.length > 0) {
      reason = `Required fields are null: ${qr.nullFields.join(', ')}`;
      fix = `Ensure ${item.event.source} system populates required fields before publishing`;
    } else if (qr && qr.anomalyScore > 3) {
      reason = `Statistical anomaly detected (z-score: ${qr.anomalyScore.toFixed(2)})`;
      fix = 'Investigate sensor calibration or data pipeline for upstream data corruption';
    }

    return {
      eventId: item.event.id,
      failureReason: reason,
      sourceSystem: item.event.source,
      affectedFields: qr?.nullFields || item.drift?.removedFields.map((f) => f.name) || [],
      impactedDownstreamTopics: [config.topics.validated, config.topics.piiMasked],
      estimatedImpactRecords: 1,
      explanation: reason,
      suggestedFix: fix,
      confidence: 0.6,
      analyzedAt: new Date().toISOString(),
    };
  }

  private emitStatus(): void {
    this.eventBus.emit('agent:status', {
      name: 'Root Cause Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    });
  }

  getStatus() {
    return {
      name: 'Root Cause Agent',
      status: this.isRunning ? 'RUNNING' : 'IDLE',
      lastActivity: new Date().toISOString(),
      processedCount: this.processedCount,
      errorCount: this.errorCount,
    };
  }
}
