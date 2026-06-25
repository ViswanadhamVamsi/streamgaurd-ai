import { Router } from 'express';
import { stateStore } from '../index';

export const metricsRouter = Router();

metricsRouter.get('/', (_req, res) => {
  res.json(stateStore.getMetrics());
});

metricsRouter.get('/snapshot', (_req, res) => {
  res.json(stateStore.getSnapshot());
});

metricsRouter.get('/schema-drifts', (_req, res) => {
  res.json(stateStore.getSchemaDrifts());
});

metricsRouter.get('/root-cause', (_req, res) => {
  res.json(stateStore.getRootCauseAnalyses());
});

metricsRouter.get('/remediations', (_req, res) => {
  res.json(stateStore.getRemediationActions());
});
