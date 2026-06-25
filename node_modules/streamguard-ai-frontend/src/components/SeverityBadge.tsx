import React from 'react';
import { AlertSeverity } from '../types';

interface BadgeProps {
  severity?: AlertSeverity;
  text?: string;
  color?: string;
}

const SEVERITY_COLORS: Record<AlertSeverity, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#f59e0b',
  MEDIUM: '#3b82f6',
  LOW: '#6b7280',
};

export function SeverityBadge({ severity, text, color }: BadgeProps) {
  const bg = color || (severity ? SEVERITY_COLORS[severity] : '#6b7280');
  const label = text || severity || '';
  return (
    <span style={{
      background: `${bg}22`,
      color: bg,
      border: `1px solid ${bg}44`,
      fontSize: 10,
      fontWeight: 700,
      padding: '2px 7px',
      borderRadius: 4,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}
