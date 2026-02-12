/**
 * ClawPulse Webhook Server
 */

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { JobDatabase } from '../database/index.js';
import type { SchedulerEngine } from '../scheduler/engine.js';

export interface WebhookServerConfig {
  port: number;
  host: string;
  database: JobDatabase;
  scheduler: SchedulerEngine;
}

export class WebhookServer {
  private app: Hono;
  private db: JobDatabase;
  private scheduler: SchedulerEngine;
  private config: WebhookServerConfig;
  private server: any;

  constructor(config: WebhookServerConfig) {
    this.config = config;
    this.db = config.database;
    this.scheduler = config.scheduler;
    this.app = new Hono();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (c) => {
      return c.json({ status: 'ok', timestamp: Date.now() });
    });

    // Webhook endpoint
    this.app.post('/webhook/:path', async (c) => {
      const path = c.req.param('path');

      try {
        // Get webhook from database
        const webhook = this.db.getWebhookByPath(path);

        if (!webhook) {
          return c.json({ error: 'Webhook not found' }, 404);
        }

        if (!webhook.enabled) {
          return c.json({ error: 'Webhook disabled' }, 403);
        }

        // Get request data
        const payload = await c.req.json().catch(() => ({}));
        const headers = Object.fromEntries(
          Object.entries(c.req.header()).map(([k, v]) => [k.toLowerCase(), v])
        );

        // Validate signature if secret is set
        if (webhook.secret) {
          const signature = headers['x-webhook-signature'];
          if (!signature || !this.validateSignature(payload, signature, webhook.secret)) {
            this.logWebhookRequest(webhook.id, payload, headers, 'failed', 'Invalid signature');
            return c.json({ error: 'Invalid signature' }, 401);
          }
        }

        // Get the job
        const job = this.db.getJob(webhook.jobId);
        if (!job) {
          this.logWebhookRequest(webhook.id, payload, headers, 'failed', 'Job not found');
          return c.json({ error: 'Associated job not found' }, 404);
        }

        if (!job.enabled) {
          this.logWebhookRequest(webhook.id, payload, headers, 'failed', 'Job disabled');
          return c.json({ error: 'Associated job is disabled' }, 403);
        }

        // Trigger the job
        await this.scheduler.triggerJob(job.id);

        // Update webhook stats
        this.db.updateWebhook(webhook.id, {
          lastTriggeredAt: Date.now(),
          triggerCount: webhook.triggerCount + 1,
        });

        // Log success
        this.logWebhookRequest(webhook.id, payload, headers, 'success');

        return c.json({
          success: true,
          webhookId: webhook.id,
          jobId: job.id,
          triggeredAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error('Webhook error:', error);
        return c.json(
          { error: 'Internal server error', message: (error as Error).message },
          500
        );
      }
    });

    // List all webhooks
    this.app.get('/webhooks', (c) => {
      const webhooks = this.db.getAllWebhooks();
      return c.json({ webhooks });
    });

    // Get webhook details
    this.app.get('/webhook/:id/details', (c) => {
      const id = c.req.param('id');
      const webhook = this.db.getWebhook(id);

      if (!webhook) {
        return c.json({ error: 'Webhook not found' }, 404);
      }

      return c.json({ webhook });
    });

    // Get webhook logs
    this.app.get('/webhook/:id/logs', (c) => {
      const id = c.req.param('id');
      const limitParam = c.req.query('limit');
      const limit = limitParam ? parseInt(limitParam, 10) : 50;

      const logs = this.db.getWebhookLogs(id, limit);
      return c.json({ logs });
    });

    // 404 handler
    this.app.notFound((c) => {
      return c.json({ error: 'Not found' }, 404);
    });

    // Error handler
    this.app.onError((err, c) => {
      console.error('Server error:', err);
      return c.json({ error: 'Internal server error', message: err.message }, 500);
    });
  }

  private validateSignature(payload: any, signature: string, secret: string): boolean {
    try {
      const expectedSignature = this.generateSignature(payload, secret);

      // Use timing-safe comparison to prevent timing attacks
      const sigBuffer = Buffer.from(signature.replace('sha256=', ''));
      const expectedBuffer = Buffer.from(expectedSignature.replace('sha256=', ''));

      if (sigBuffer.length !== expectedBuffer.length) {
        return false;
      }

      return timingSafeEqual(sigBuffer, expectedBuffer);
    } catch (error) {
      console.error('Signature validation error:', error);
      return false;
    }
  }

  private generateSignature(payload: any, secret: string): string {
    const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const hmac = createHmac('sha256', secret);
    hmac.update(payloadString);
    return `sha256=${hmac.digest('hex')}`;
  }

  private logWebhookRequest(
    webhookId: string,
    payload: any,
    headers: Record<string, string>,
    status: 'success' | 'failed',
    error?: string
  ): void {
    try {
      this.db.createWebhookLog({
        webhookId,
        payload: JSON.stringify(payload),
        headers: JSON.stringify(headers),
        status,
        error,
        triggeredAt: Date.now(),
      });
    } catch (err) {
      console.error('Failed to log webhook request:', err);
    }
  }

  start(): Promise<void> {
    return new Promise((resolve) => {
      this.server = serve(
        {
          fetch: this.app.fetch,
          port: this.config.port,
          hostname: this.config.host,
        },
        (info) => {
          console.log(`🌐 Webhook server listening on http://${info.address}:${info.port}`);
          resolve();
        }
      );
    });
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          console.log('Webhook server stopped');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  getUrl(webhookPath: string): string {
    return `http://${this.config.host}:${this.config.port}/webhook/${webhookPath}`;
  }
}
