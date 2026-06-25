import React, { useState } from 'react';
import { DataAlert, AlertSeverity } from '../types';
import { SeverityBadge } from '../components/SeverityBadge';
import { formatDistanceToNow } from 'date-fns';

interface AlertsPageProps {
  alerts: DataAlert[];
  onResolve: (id: string) => void;
}

const SEVERITY_ORDER: Record<AlertSeverity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

export function AlertsPage({ alerts, onResolve }: AlertsPageProps) {
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ACTIVE');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');

  const filtered = alerts
    .filter((a) => {
      if (filter === 'ACTIVE') return !a.resolved;
      if (filter === 'RESOLVED') return a.resolved;
      return true;
    })
    .filter((a) => severityFilter === 'ALL' || a.severity === severityFilter)
    .sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]);

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Alerts</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          {alerts.filter((a) => !a.resolved).length} active · {alerts.length} total
        </p>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {(['ALL', 'ACTIVE', 'RESOLVED'] as const).map((f) => (
          <FilterBtn key={f} active={filter === f} onClick={() => setFilter(f)}>{f}</FilterBtn>
        ))}
        <div style={{ width: 1, background: 'var(--border)', margin: '0 8px' }} />
        {(['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((s) => (
          <FilterBtn key={s} active={severityFilter === s} onClick={() => setSeverityFilter(s)}>{s}</FilterBtn>
        ))}
      </div>

      {/* Alert list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.map((alert) => (
          <AlertCard key={alert.id} alert={alert} onResolve={onResolve} />
        ))}
        {filtered.length === 0 && (
          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '40px',
            textAlign: 'center',
            color: 'var(--muted)',
          }}>
            No alerts match the current filters
          </div>
        )}
      </div>
    </div>
  );
}

function AlertCard({ alert, onResolve }: { alert: DataAlert; onResolve: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '14px 16px',
      borderLeft: `3px solid ${alert.resolved ? '#6b7280' : getSeverityColor(alert.severity)}`,
      opacity: alert.resolved ? 0.65 : 1,
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <SeverityBadge severity={alert.severity} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 4 }}>
            {alert.message}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>Source: {alert.source}</span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>Type: {alert.type}</span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>
              {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button onClick={() => setExpanded(!expanded)} style={btnStyle('var(--surface2)')}>
            {expanded ? 'Less' : 'Details'}
          </button>
          {!alert.resolved && (
            <button onClick={() => onResolve(alert.id)} style={btnStyle('var(--success)')}>
              Resolve
            </button>
          )}
          {alert.resolved && (
            <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 600, padding: '4px 0' }}>✓ Resolved</span>
          )}
        </div>
      </div>

      {expanded && (
        <div style={{
          marginTop: 12,
          padding: '10px 12px',
          background: 'var(--surface2)',
          borderRadius: 6,
          fontSize: 12,
          color: 'var(--muted)',
        }}>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: 11 }}>
            {JSON.stringify(alert.details, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

function FilterBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      padding: '5px 12px',
      borderRadius: 6,
      border: '1px solid var(--border)',
      background: active ? 'var(--accent)' : 'var(--surface)',
      color: active ? '#fff' : 'var(--muted)',
      fontSize: 12,
      fontWeight: active ? 600 : 400,
      cursor: 'pointer',
    }}>
      {children}
    </button>
  );
}

function btnStyle(bg: string): React.CSSProperties {
  return {
    padding: '4px 10px',
    borderRadius: 6,
    border: `1px solid ${bg}44`,
    background: `${bg}22`,
    color: bg === 'var(--success)' ? '#10b981' : 'var(--muted)',
    fontSize: 11,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };
}

function getSeverityColor(s: AlertSeverity): string {
  const map: Record<AlertSeverity, string> = {
    CRITICAL: '#dc2626', HIGH: '#f59e0b', MEDIUM: '#3b82f6', LOW: '#6b7280',
  };
  return map[s];
}
