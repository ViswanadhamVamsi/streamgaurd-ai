import React from 'react';
import { DashboardMetrics, DataAlert, SchemaDrift } from '../types';
import { SeverityBadge } from '../components/SeverityBadge';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, Legend,
} from 'recharts';
import { formatDistanceToNow } from 'date-fns';

interface DashboardProps {
  metrics: DashboardMetrics;
  alerts: DataAlert[];
  schemaDrifts: SchemaDrift[];
}

const CARD_STYLE: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: '16px 20px',
};

const GRID: React.CSSProperties = {
  display: 'grid',
  gap: 16,
};

export function Dashboard({ metrics, alerts, schemaDrifts }: DashboardProps) {
  const activeAlerts = alerts.filter((a) => !a.resolved);
  const alertsBySeverity = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((s) => ({
    name: s,
    value: activeAlerts.filter((a) => a.severity === s).length,
  })).filter((d) => d.value > 0);

  const PIE_COLORS = ['#dc2626', '#f59e0b', '#3b82f6', '#6b7280'];

  const qualityData = [
    { name: 'Valid', value: metrics.validRecords, fill: '#10b981' },
    { name: 'Quarantined', value: metrics.quarantinedRecords, fill: '#ef4444' },
  ];

  return (
    <div style={{ ...GRID, gridTemplateColumns: '1fr', gap: 20 }}>
      {/* KPI Row */}
      <div style={{ ...GRID, gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
        <KPICard label="Total Processed" value={metrics.totalProcessed.toLocaleString()} color="var(--accent)" />
        <KPICard label="Valid Records" value={metrics.validRecords.toLocaleString()} color="var(--success)" />
        <KPICard label="Quarantined" value={metrics.quarantinedRecords.toLocaleString()} color="var(--danger)" />
        <KPICard label="Schema Drifts" value={metrics.schemaDriftsDetected.toLocaleString()} color="var(--warning)" />
        <KPICard label="PII Masked" value={metrics.piiMasked.toLocaleString()} color="var(--accent2)" />
        <KPICard label="Quality Score" value={`${metrics.qualityScore}%`} color={metrics.qualityScore >= 90 ? 'var(--success)' : 'var(--warning)'} />
      </div>

      {/* Charts Row */}
      <div style={{ ...GRID, gridTemplateColumns: '2fr 1fr 1fr', gap: 16 }}>
        {/* Quality over time mock chart */}
        <div style={CARD_STYLE}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
            Quality Score Trend
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={generateTrendData(metrics.qualityScore)} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="qualGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="t" tick={{ fontSize: 10, fill: '#9ca3af' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#9ca3af' }} />
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 6, fontSize: 12 }} />
              <Area type="monotone" dataKey="score" stroke="#10b981" fill="url(#qualGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Quality distribution pie */}
        <div style={CARD_STYLE}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>Record Status</div>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={qualityData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={3}>
                {qualityData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 6, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Alert severity breakdown */}
        <div style={CARD_STYLE}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>Active Alerts</div>
          {alertsBySeverity.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={alertsBySeverity} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#9ca3af' }} />
                <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} />
                <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {alertsBySeverity.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--success)', fontSize: 13 }}>
              ✓ No active alerts
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Alerts + Schema Drifts */}
      <div style={{ ...GRID, gridTemplateColumns: '3fr 2fr', gap: 16 }}>
        {/* Recent Alerts */}
        <div style={CARD_STYLE}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
            Recent Alerts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {alerts.slice(0, 8).map((alert) => (
              <div key={alert.id} style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '8px 10px',
                borderRadius: 6,
                background: alert.resolved ? 'transparent' : 'rgba(239,68,68,0.05)',
                border: '1px solid var(--border)',
                opacity: alert.resolved ? 0.5 : 1,
              }}>
                <SeverityBadge severity={alert.severity} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {alert.message}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                    {alert.source} · {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                  </div>
                </div>
                {alert.resolved && (
                  <span style={{ fontSize: 10, color: 'var(--success)', fontWeight: 600 }}>RESOLVED</span>
                )}
              </div>
            ))}
            {alerts.length === 0 && (
              <div style={{ color: 'var(--muted)', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
                No alerts yet — system running clean
              </div>
            )}
          </div>
        </div>

        {/* Schema Drifts */}
        <div style={CARD_STYLE}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
            Schema Drifts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {schemaDrifts.slice(0, 6).map((drift, i) => (
              <div key={i} style={{
                padding: '8px 10px',
                borderRadius: 6,
                background: drift.isBreaking ? 'rgba(220,38,38,0.06)' : 'rgba(245,158,11,0.06)',
                border: `1px solid ${drift.isBreaking ? '#dc262644' : '#f59e0b44'}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: drift.isBreaking ? 'var(--danger)' : 'var(--warning)' }}>
                    {drift.isBreaking ? '⚡ BREAKING' : '➕ Additive'}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--muted)' }}>
                    v{drift.previousVersion}→v{drift.currentVersion}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {drift.subject}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                  {formatDistanceToNow(new Date(drift.detectedAt), { addSuffix: true })}
                </div>
              </div>
            ))}
            {schemaDrifts.length === 0 && (
              <div style={{ color: 'var(--muted)', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
                No schema drifts detected
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KPICard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: `1px solid var(--border)`,
      borderRadius: 10,
      padding: '14px 16px',
      borderTop: `3px solid ${color}`,
    }}>
      <div style={{ fontSize: 22, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, fontWeight: 500 }}>{label}</div>
    </div>
  );
}

function generateTrendData(currentScore: number) {
  const now = Date.now();
  return Array.from({ length: 12 }, (_, i) => ({
    t: new Date(now - (11 - i) * 5 * 60 * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    score: Math.max(0, Math.min(100, currentScore + (Math.random() - 0.5) * 8)),
  }));
}
