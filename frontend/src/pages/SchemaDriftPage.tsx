import React from 'react';
import { SchemaDrift } from '../types';
import { formatDistanceToNow } from 'date-fns';

interface SchemaDriftPageProps {
  drifts: SchemaDrift[];
}

export function SchemaDriftPage({ drifts }: SchemaDriftPageProps) {
  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Schema Drift Detection</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Monitored by the Data Contract Agent via Confluent Schema Registry
        </p>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
          <div style={{ width: 10, height: 10, borderRadius: 2, background: '#dc2626' }} />
          Breaking Change — downstream consumers may fail
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
          <div style={{ width: 10, height: 10, borderRadius: 2, background: '#f59e0b' }} />
          Additive Change — backward compatible
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {drifts.map((drift, i) => (
          <DriftCard key={i} drift={drift} />
        ))}
        {drifts.length === 0 && (
          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '40px',
            textAlign: 'center',
            color: 'var(--muted)',
          }}>
            ✓ No schema drifts detected yet. All schemas are stable.
          </div>
        )}
      </div>
    </div>
  );
}

function DriftCard({ drift }: { drift: SchemaDrift }) {
  const accent = drift.isBreaking ? '#dc2626' : '#f59e0b';
  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid ${accent}55`,
      borderRadius: 10,
      padding: '16px 18px',
      borderLeft: `4px solid ${accent}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)', marginBottom: 2 }}>
            {drift.subject}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            v{drift.previousVersion} → v{drift.currentVersion} ·{' '}
            {formatDistanceToNow(new Date(drift.detectedAt), { addSuffix: true })}
          </div>
        </div>
        <span style={{
          background: `${accent}22`,
          color: accent,
          border: `1px solid ${accent}44`,
          fontSize: 11,
          fontWeight: 700,
          padding: '3px 9px',
          borderRadius: 5,
        }}>
          {drift.isBreaking ? '⚡ BREAKING' : '➕ ADDITIVE'}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <FieldGroup title="Added Fields" items={drift.addedFields.map((f) => f.name)} color="#10b981" />
        <FieldGroup title="Removed Fields" items={drift.removedFields.map((f) => f.name)} color="#ef4444" />
        <TypeChanges changes={drift.typeChanges} />
      </div>
    </div>
  );
}

function FieldGroup({ title, items, color }: { title: string; items: string[]; color: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 600, color, marginBottom: 4 }}>{title}</div>
      {items.length > 0 ? (
        items.map((f, i) => (
          <code key={i} style={{
            display: 'block',
            fontSize: 11,
            background: `${color}11`,
            border: `1px solid ${color}33`,
            borderRadius: 4,
            padding: '2px 6px',
            marginBottom: 3,
            color,
            fontFamily: 'monospace',
          }}>
            {f}
          </code>
        ))
      ) : (
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>—</span>
      )}
    </div>
  );
}

function TypeChanges({ changes }: { changes: Array<{ field: string; from: string; to: string }> }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 600, color: '#f59e0b', marginBottom: 4 }}>Type Changes</div>
      {changes.length > 0 ? (
        changes.map((c, i) => (
          <div key={i} style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 3 }}>
            <code style={{ fontFamily: 'monospace', color: 'var(--text)' }}>{c.field}</code>
            {' '}<span style={{ color: '#ef4444' }}>{c.from}</span>
            {' → '}<span style={{ color: '#10b981' }}>{c.to}</span>
          </div>
        ))
      ) : (
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>—</span>
      )}
    </div>
  );
}
