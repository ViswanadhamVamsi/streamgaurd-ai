import React from 'react';
import { DashboardMetrics } from '../types';

interface TopBarProps {
  connected: boolean;
  metrics: DashboardMetrics;
}

export function TopBar({ connected, metrics }: TopBarProps) {
  return (
    <header style={{
      background: 'var(--surface)',
      borderBottom: '1px solid var(--border)',
      padding: '12px 20px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>
          Real-Time Data Stream Observability
        </div>
        {metrics.activeAlerts > 0 && (
          <span style={{
            background: 'var(--danger)',
            color: '#fff',
            fontSize: 11,
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: 100,
          }}>
            {metrics.activeAlerts} ACTIVE ALERTS
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          <span style={{ color: 'var(--text)', fontWeight: 600 }}>{metrics.throughputPerMinute}</span> events/min
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          Quality Score:{' '}
          <span style={{
            color: metrics.qualityScore >= 90 ? 'var(--success)' : metrics.qualityScore >= 70 ? 'var(--warning)' : 'var(--danger)',
            fontWeight: 700,
          }}>
            {metrics.qualityScore}%
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: connected ? 'var(--success)' : 'var(--danger)',
            boxShadow: connected ? '0 0 6px var(--success)' : 'none',
          }} />
          <span style={{ fontSize: 12, color: connected ? 'var(--success)' : 'var(--danger)' }}>
            {connected ? 'Live' : 'Disconnected'}
          </span>
        </div>
      </div>
    </header>
  );
}
