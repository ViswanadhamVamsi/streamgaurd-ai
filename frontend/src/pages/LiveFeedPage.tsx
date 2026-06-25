import React, { useEffect, useRef } from 'react';
import { formatDistanceToNow } from 'date-fns';

interface LogEntry {
  type: string;
  summary: string;
  ts: string;
}

interface LiveFeedPageProps {
  eventLog: LogEntry[];
}

const TYPE_COLORS: Record<string, string> = {
  CONNECTED: '#10b981',
  DISCONNECTED: '#ef4444',
  ALERT: '#f59e0b',
  SCHEMA_DRIFT: '#8b5cf6',
  ROOT_CAUSE: '#3b82f6',
  REMEDIATION: '#10b981',
  QUARANTINE: '#ef4444',
  EVENT_INGESTED: '#6b7280',
};

export function LiveFeedPage({ eventLog }: LiveFeedPageProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [eventLog.length]);

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Live Event Feed</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Real-time stream of all agent activity — {eventLog.length} events captured
        </p>
      </div>

      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: '16px',
        fontFamily: 'monospace',
        fontSize: 12,
        maxHeight: 'calc(100vh - 220px)',
        overflowY: 'auto',
      }}>
        {eventLog.length === 0 ? (
          <div style={{ color: 'var(--muted)', textAlign: 'center', padding: '40px 0' }}>
            Waiting for events...
          </div>
        ) : (
          [...eventLog].reverse().map((entry, i) => {
            const color = TYPE_COLORS[entry.type] || '#9ca3af';
            return (
              <div key={i} style={{
                display: 'flex',
                gap: 10,
                padding: '4px 0',
                borderBottom: '1px solid rgba(255,255,255,0.03)',
                alignItems: 'baseline',
              }}>
                <span style={{ color: '#6b7280', fontSize: 10, whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {new Date(entry.ts).toLocaleTimeString()}
                </span>
                <span style={{
                  color,
                  fontWeight: 700,
                  fontSize: 10,
                  minWidth: 120,
                  flexShrink: 0,
                }}>
                  [{entry.type}]
                </span>
                <span style={{ color: 'var(--text)' }}>{entry.summary}</span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
