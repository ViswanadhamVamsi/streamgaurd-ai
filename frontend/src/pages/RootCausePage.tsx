import React from 'react';
import { RootCauseAnalysis, RemediationAction } from '../types';
import { formatDistanceToNow } from 'date-fns';

interface RootCausePageProps {
  analyses: RootCauseAnalysis[];
  remediations: RemediationAction[];
}

export function RootCausePage({ analyses, remediations }: RootCausePageProps) {
  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Root Cause & Remediation</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Powered by GPT-4o AI Model Inference — explains WHY records failed and suggests fixes
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Root Cause Analyses */}
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
            AI Root Cause Analyses
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {analyses.map((a, i) => (
              <RCACard key={i} analysis={a} />
            ))}
            {analyses.length === 0 && (
              <EmptyState text="No failures analyzed yet — system running cleanly" />
            )}
          </div>
        </div>

        {/* Remediation Actions */}
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
            Auto-Remediation Actions
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {remediations.map((r, i) => (
              <RemediationCard key={i} action={r} />
            ))}
            {remediations.length === 0 && (
              <EmptyState text="No remediation actions yet" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RCACard({ analysis }: { analysis: RootCauseAnalysis }) {
  const confColor = analysis.confidence >= 0.8 ? '#10b981' : analysis.confidence >= 0.6 ? '#f59e0b' : '#ef4444';
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '14px 16px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', flex: 1, marginRight: 10 }}>
          {analysis.failureReason}
        </div>
        <span style={{ fontSize: 11, fontWeight: 700, color: confColor, whiteSpace: 'nowrap' }}>
          {Math.round(analysis.confidence * 100)}% conf.
        </span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8, lineHeight: 1.5 }}>
        {analysis.explanation}
      </div>
      <div style={{
        fontSize: 12,
        color: '#10b981',
        background: '#10b98111',
        border: '1px solid #10b98133',
        borderRadius: 6,
        padding: '6px 10px',
        marginBottom: 8,
      }}>
        💡 <strong>Fix:</strong> {analysis.suggestedFix}
      </div>
      <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--muted)', flexWrap: 'wrap' }}>
        <span>Source: {analysis.sourceSystem}</span>
        <span>Impact: ~{analysis.estimatedImpactRecords} records</span>
        <span>{formatDistanceToNow(new Date(analysis.analyzedAt), { addSuffix: true })}</span>
      </div>
      {analysis.affectedFields.length > 0 && (
        <div style={{ marginTop: 6, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {analysis.affectedFields.map((f, i) => (
            <code key={i} style={{
              fontSize: 10,
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: 3,
              padding: '1px 5px',
              color: 'var(--muted)',
              fontFamily: 'monospace',
            }}>
              {f}
            </code>
          ))}
        </div>
      )}
    </div>
  );
}

function RemediationCard({ action }: { action: RemediationAction }) {
  const typeColors: Record<string, string> = {
    AUTO_FIX: '#10b981',
    QUARANTINE: '#f59e0b',
    ALERT: '#3b82f6',
    SCHEMA_EVOLUTION: '#8b5cf6',
    ROUTE_TO_DLQ: '#ef4444',
  };
  const color = typeColors[action.type] || '#6b7280';

  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid ${color}44`,
      borderRadius: 10,
      padding: '12px 14px',
      borderLeft: `3px solid ${color}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{
          fontSize: 10,
          fontWeight: 700,
          background: `${color}22`,
          color,
          border: `1px solid ${color}44`,
          padding: '2px 7px',
          borderRadius: 4,
        }}>
          {action.type.replace('_', ' ')}
        </span>
        <span style={{
          fontSize: 10,
          color: action.status === 'APPLIED' ? '#10b981' : action.status === 'FAILED' ? '#ef4444' : '#f59e0b',
          fontWeight: 600,
        }}>
          {action.status}
        </span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text)', marginBottom: 4 }}>{action.description}</div>
      <div style={{ fontSize: 11, color: 'var(--muted)' }}>
        {formatDistanceToNow(new Date(action.createdAt), { addSuffix: true })}
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '30px',
      textAlign: 'center',
      color: 'var(--muted)',
      fontSize: 13,
    }}>
      {text}
    </div>
  );
}
