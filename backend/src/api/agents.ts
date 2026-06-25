import { Router } from 'express';
import { stateStore } from '../index';

export const agentsRouter = Router();

agentsRouter.get('/', (_req, res) => {
  const metrics = stateStore.getMetrics();
  res.json(metrics.agentStatuses);
});
