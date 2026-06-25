import React from 'react';
import { AgentStatus, AgentStatusType } from '../types';
import { formatDistanceToNow } from 'date-fns';

const AGENT_DESCRIPTIONS: Record<string, { desc: string; tech: string }> = {
  'Ingestion Agent': { desc: 'Connects via Confluent Connectors to ERP, CRM, IoT, API & Database sources. Publishes raw events to Kafka.', tech: 'Confluent Connectors · Kafka Producer' },
  'Data Contract Agent': { desc: 'Detects schema drift by comparing incoming payloads against Confluent Schema Registry. Flags breaking changes.', tech: 'Schema Registry · Avro · Compatibility Checks' },
  'Data Quality Agent': { desc: 'Real-time null checks, duplicate detection, range validation, and statistical anomaly scoring via Flink SQL rules.', tech: 'Flink SQL · Z-score · Welford\'s Algorithm' },
  'Governance Agent': { desc: 'Identifies PII (email, phone, SSN, credit card, IP) and automatically masks it. Maintains lineage and audit trail.', tech: 'Regex PII Engine · Lineage Tracking · GDPR' },
  'Root Cause Agent': { desc: 'Uses GPT-4o to explain WHY records failed, which source caused it, and estimated business impact.', tech: 'OpenAI GPT-4o · Flink AI Model Inference' },
  'Remediation Agent': { desc: 'Auto-applies fixes: routes to quarantine/DLQ, applies schema evolution, suggests code-level fixes.', tech: 'Kafka Producer · Auto-Fix · Alert Routing' },
};

const STATUS_COLORS: Record<AgentStatusType, string> = {
  RUNNING: '#10b981',
  IDLE: '#f59e0b',
  ERROR: '#ef4444',
  STARTING: '#3b82f6',
};

interface AgentsPageProps {
  agents: AgentStatus[];
}

export function AgentsPage({ agents }: AgentsPageProps) {
  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Agent Status</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          {agents.filter((a) => a.status === 'RUNNING').length} of {agents.length} agents running
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {agents.map((agent) => (
          <AgentCard key={agent.name} agent={agent} />
        ))}
        {agents.length === 0 && (
          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '40px',
            textAlign: 'center',
            color: 'var(--muted)',
            gridColumn: '1 / -1',
          }}>
            Waiting for agents to initialize...
          </div>
        )}
      </div>
    </div>
  );
}

function AgentCard({ agent }: { agent: AgentStatus }) {
  const color = STATUS_COLORS[agent.status];
  const info = AGENT_DESCRIPTIONS[agent.name];
  const successRate = agent.processedCount > 0
    ? Math.round(((agent.processedCount - agent.errorCount) / agent.processedCount) * 100)
    : 100;

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '16px 18px',
      borderTop: `3px solid ${color}`,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{agent.name}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%', background: color,
            boxShadow: agent.status === 'RUNNING' ? `0 0 6px ${color}` : 'none',
          }} />
          <span style={{ fontSize: 11, color, fontWeight: 600 }}>{agent.status}</span>
        </div>
      </div>

      {/* Description */}
      {info && (
        <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5, marginBottom: 10 }}>
          {info.desc}
        </p>
      )}

      {/* Tech badges */}
      {info && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12 }}>
          {info.tech.split(' · ').map((t, i) => (
            <span key={i} style={{
              fontSize: 10,
              background: 'rgba(59,130,246,0.1)',
              color: 'var(--accent)',
              border: '1px solid rgba(59,130,246,0.2)',
              borderRadius: 4,
              padding: '2px 6px',
            }}>
              {t}
            </span>
          ))}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <Stat label="Processed" value={agent.processedCount.toLocaleString()} />
        <Stat label="Errors" value={agent.errorCount.toLocaleString()} color={agent.errorCount > 0 ? '#ef4444' : undefined} />
        <Stat label="Success Rate" value={`${successRate}%`} color={successRate >= 95 ? '#10b981' : '#f59e0b'} />
      </div>

      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
        Last activity: {agent.lastActivity ? formatDistanceToNow(new Date(agent.lastActivity), { addSuffix: true }) : '—'}
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{
      background: 'var(--surface2)',
      borderRadius: 6,
      padding: '8px 10px',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: color || 'var(--text)' }}>{value}</div>
      <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{label}</div>
    </div>
  );
}
