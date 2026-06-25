import { useState, useEffect, useRef, useCallback } from 'react';
import { WSMessage, DashboardMetrics, DataAlert, SchemaDrift, RootCauseAnalysis, RemediationAction, AgentStatus } from './types';

const WS_URL = 'ws://localhost:4000';

export interface AppState {
  metrics: DashboardMetrics;
  alerts: DataAlert[];
  schemaDrifts: SchemaDrift[];
  rootCauses: RootCauseAnalysis[];
  remediations: RemediationAction[];
  connected: boolean;
  eventLog: Array<{ type: string; summary: string; ts: string }>;
}

const defaultMetrics: DashboardMetrics = {
  totalProcessed: 0,
  validRecords: 0,
  quarantinedRecords: 0,
  schemaDriftsDetected: 0,
  piiMasked: 0,
  activeAlerts: 0,
  agentStatuses: [],
  recentAlerts: [],
  qualityScore: 100,
  throughputPerMinute: 0,
};

export function useStreamGuard() {
  const [state, setState] = useState<AppState>({
    metrics: defaultMetrics,
    alerts: [],
    schemaDrifts: [],
    rootCauses: [],
    remediations: [],
    connected: false,
    eventLog: [],
  });

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const addLog = useCallback((type: string, summary: string) => {
    setState((prev) => ({
      ...prev,
      eventLog: [{ type, summary, ts: new Date().toISOString() }, ...prev.eventLog].slice(0, 100),
    }));
  }, []);

  const connect = useCallback(() => {
    try {
      ws.current = new WebSocket(WS_URL);

      ws.current.onopen = () => {
        setState((prev) => ({ ...prev, connected: true }));
        addLog('CONNECTED', 'WebSocket connected to StreamGuard AI backend');
      };

      ws.current.onclose = () => {
        setState((prev) => ({ ...prev, connected: false }));
        addLog('DISCONNECTED', 'Reconnecting in 3s...');
        reconnectTimer.current = setTimeout(connect, 3000);
      };

      ws.current.onerror = () => {
        ws.current?.close();
      };

      ws.current.onmessage = (evt) => {
        try {
          const msg: WSMessage = JSON.parse(evt.data);
          handleMessage(msg);
        } catch {
          // ignore malformed
        }
      };
    } catch {
      reconnectTimer.current = setTimeout(connect, 3000);
    }
  }, [addLog]);

  const handleMessage = useCallback((msg: WSMessage) => {
    switch (msg.type) {
      case 'SNAPSHOT': {
        const snap = msg.data as { metrics: DashboardMetrics; schemaDrifts: SchemaDrift[]; rootCauseAnalyses: RootCauseAnalysis[]; remediationActions: RemediationAction[] };
        setState((prev) => ({
          ...prev,
          metrics: snap.metrics,
          alerts: snap.metrics.recentAlerts,
          schemaDrifts: snap.schemaDrifts,
          rootCauses: snap.rootCauseAnalyses,
          remediations: snap.remediationActions,
        }));
        break;
      }
      case 'METRICS_UPDATE': {
        const m = msg.data as DashboardMetrics;
        setState((prev) => ({ ...prev, metrics: m, alerts: m.recentAlerts }));
        break;
      }
      case 'ALERT_CREATED': {
        const alert = msg.data as DataAlert;
        setState((prev) => ({
          ...prev,
          alerts: [alert, ...prev.alerts].slice(0, 100),
        }));
        addLog('ALERT', `${alert.severity}: ${alert.message}`);
        break;
      }
      case 'SCHEMA_DRIFT': {
        const drift = msg.data as SchemaDrift;
        setState((prev) => ({
          ...prev,
          schemaDrifts: [drift, ...prev.schemaDrifts].slice(0, 50),
        }));
        addLog('SCHEMA_DRIFT', `${drift.isBreaking ? 'BREAKING' : 'additive'} drift in ${drift.subject}`);
        break;
      }
      case 'ROOT_CAUSE_ANALYSIS': {
        const rca = msg.data as RootCauseAnalysis;
        setState((prev) => ({
          ...prev,
          rootCauses: [rca, ...prev.rootCauses].slice(0, 50),
        }));
        addLog('ROOT_CAUSE', `${rca.failureReason} (${Math.round(rca.confidence * 100)}% confidence)`);
        break;
      }
      case 'REMEDIATION_ACTION': {
        const action = msg.data as RemediationAction;
        setState((prev) => ({
          ...prev,
          remediations: [action, ...prev.remediations].slice(0, 50),
        }));
        addLog('REMEDIATION', `${action.type}: ${action.description}`);
        break;
      }
      case 'AGENT_STATUS': {
        const status = msg.data as AgentStatus;
        setState((prev) => {
          const updated = prev.metrics.agentStatuses.filter((a) => a.name !== status.name);
          return {
            ...prev,
            metrics: { ...prev.metrics, agentStatuses: [...updated, status] },
          };
        });
        break;
      }
      case 'EVENT_QUARANTINED':
        addLog('QUARANTINE', `Event quarantined from ${(msg.data as { source: string }).source}`);
        break;
    }
  }, [addLog]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      ws.current?.close();
    };
  }, [connect]);

  const resolveAlert = useCallback(async (id: string) => {
    await fetch(`/api/alerts/${id}/resolve`, { method: 'PATCH' });
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) =>
        a.id === id ? { ...a, resolved: true, resolvedAt: new Date().toISOString() } : a
      ),
    }));
  }, []);

  return { state, resolveAlert };
}
