import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import invoiceRoutes from './routes/invoices';
import collectionsRoutes from './routes/collections';
import paymentsRoutes from './routes/payments';
import commsRoutes from './routes/comms';
import clientsRoutes from './routes/clients';
import insightsRoutes from './routes/insights';
import webhookRoutes from './routes/webhooks';
import templateRoutes from './routes/templates';
import { errorHandler } from './middleware/errorHandler';
import { authMiddleware } from './middleware/auth';

const app = express();

// Security & logging
app.use(helmet());
app.use(cors({ origin: process.env.APP_URL, credentials: true }));
app.use(morgan('dev'));

// Raw body for webhook signature verification
app.use('/api/v1/webhooks', express.raw({ type: 'application/json' }));

// JSON body for all other routes
app.use(express.json());

// Health check (no auth)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'kollectiq-api', ts: new Date().toISOString() });
});

// Protected routes
app.use('/api/v1', authMiddleware);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/collections', collectionsRoutes);
app.use('/api/v1/payments', paymentsRoutes);
app.use('/api/v1/comms', commsRoutes);
app.use('/api/v1/clients', clientsRoutes);
app.use('/api/v1/insights', insightsRoutes);
app.use('/api/v1/templates', templateRoutes);

// Webhooks (no auth — signature verified inside)
app.use('/api/v1/webhooks', webhookRoutes);

// Global error handler
app.use(errorHandler);

export default app;
