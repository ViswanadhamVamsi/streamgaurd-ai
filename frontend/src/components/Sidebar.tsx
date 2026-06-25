import React from 'react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'alerts', label: 'Alerts', icon: '⚠' },
  { id: 'schema', label: 'Schema Drift', icon: '⎘' },
  { id: 'rootcause', label: 'Root Cause', icon: '⬡' },
  { id: 'agents', label: 'Agents', icon: '◈' },
  { id: 'livefeed', label: 'Live Feed', icon: '◉' },
];

interface SidebarProps {
  activePage: string;
  onNavigate: (page: string) => void;
}

export function Sidebar({ activePage, onNavigate }: SidebarProps) {
  return (
    <nav style={{
      width: 220,
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      padding: '0',
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{
        padding: '20px 16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}>
        <div style={{
          width: 36,
          height: 36,
          background: 'linear-gradient(135deg, var(--accent), var(--accent2))',
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          fontWeight: 'bold',
        }}>⬡</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>StreamGuard</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>AI Platform</div>
        </div>
      </div>

      {/* Nav links */}
      <div style={{ padding: '12px 8px', flex: 1 }}>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 8,
              border: 'none',
              background: activePage === item.id ? 'rgba(59,130,246,0.15)' : 'transparent',
              color: activePage === item.id ? 'var(--accent)' : 'var(--muted)',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              fontWeight: activePage === item.id ? 600 : 400,
              marginBottom: 2,
              transition: 'all 0.15s',
              borderLeft: activePage === item.id ? '2px solid var(--accent)' : '2px solid transparent',
            }}
          >
            <span style={{ fontSize: 16 }}>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {/* Footer */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--muted)' }}>
        Confluent Cloud · Flink SQL<br />
        Schema Registry · GPT-4o
      </div>
    </nav>
  );
}
