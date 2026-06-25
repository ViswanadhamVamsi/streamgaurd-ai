import { Router } from 'express';
import { stateStore } from '../index';

export const alertsRouter = Router();

alertsRouter.get('/', (req, res) => {
  const all = stateStore.getAllAlerts();
  const { resolved, severity, type, limit = '50' } = req.query;

  let filtered = all;
  if (resolved !== undefined) {
    filtered = filtered.filter((a) => a.resolved === (resolved === 'true'));
  }
  if (severity) {
    filtered = filtered.filter((a) => a.severity === severity);
  }
  if (type) {
    filtered = filtered.filter((a) => a.type === type);
  }

  res.json(filtered.slice(0, parseInt(limit as string, 10)));
});

alertsRouter.patch('/:id/resolve', (req, res) => {
  const resolved = stateStore.resolveAlert(req.params.id);
  if (resolved) {
    res.json({ success: true, message: 'Alert resolved' });
  } else {
    res.status(404).json({ success: false, message: 'Alert not found' });
  }
});
