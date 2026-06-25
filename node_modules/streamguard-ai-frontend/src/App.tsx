import { useState } from 'react';
import { useStreamGuard } from './useStreamGuard';
import { Dashboard } from './pages/Dashboard';
import { AlertsPage } from './pages/AlertsPage';
import { SchemaDriftPage } from './pages/SchemaDriftPage';
import { RootCausePage } from './pages/RootCausePage';
import { AgentsPage } from './pages/AgentsPage';
import { LiveFeedPage } from './pages/LiveFeedPage';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const { state, resolveAlert } = useStreamGuard();

  const pages: Record<string, React.ReactNode> = {
    dashboard: <Dashboard metrics={state.metrics} alerts={state.alerts} schemaDrifts={state.schemaDrifts} />,
    alerts: <AlertsPage alerts={state.alerts} onResolve={resolveAlert} />,
    schema: <SchemaDriftPage drifts={state.schemaDrifts} />,
    rootcause: <RootCausePage analyses={state.rootCauses} remediations={state.remediations} />,
    agents: <AgentsPage agents={state.metrics.agentStatuses} />,
    livefeed: <LiveFeedPage eventLog={state.eventLog} />,
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <TopBar connected={state.connected} metrics={state.metrics} />
        <main style={{ flex: 1, overflow: 'auto', padding: '20px', background: 'var(--bg)' }}>
          {pages[activePage]}
        </main>
      </div>
    </div>
  );
}
