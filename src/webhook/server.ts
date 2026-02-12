/**
 * ClawPulse Webhook Server
 */

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { JobDatabase } from '../database/index.js';
import type { SchedulerEngine } from '../scheduler/engine.js';
import { GitHubWebhookParser } from '../integrations/github.js';
import { TemplateEngine } from '../integrations/template.js';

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

    // GitHub webhook endpoint
    this.app.post('/github', async (c) => {
      try {
        const eventType = c.req.header('x-github-event');
        const deliveryId = c.req.header('x-github-delivery');

        if (!eventType) {
          return c.json({ error: 'Missing X-GitHub-Event header' }, 400);
        }

        // Get payload
        const payload = await c.req.json();
        // Note: GitHub signature validation (X-Hub-Signature-256) can be added in future

        // Parse GitHub event
        const eventData = GitHubWebhookParser.parsePayload(eventType, payload);
        const repoFullName = eventData.repository.fullName;

        if (!repoFullName) {
          return c.json({ error: 'Could not determine repository' }, 400);
        }

        // Find matching subscriptions for this repository
        const subscriptions = this.db.getGitHubSubscriptionsByRepo(repoFullName);

        if (subscriptions.length === 0) {
          console.log(`No subscriptions found for ${repoFullName}`);
          return c.json({
            message: 'No subscriptions for this repository',
            repository: repoFullName,
          });
        }

        const triggeredJobs: string[] = [];
        const errors: string[] = [];

        // Check each subscription
        for (const subscription of subscriptions) {
          // Check if event matches subscription
          const matches = GitHubWebhookParser.matchesSubscription(
            eventType,
            payload.action,
            subscription.events
          );

          if (!matches) {
            continue;
          }

          // Get the job
          const job = this.db.getJob(subscription.jobId);
          if (!job) {
            errors.push(`Job not found: ${subscription.jobId}`);
            continue;
          }

          if (!job.enabled) {
            errors.push(`Job disabled: ${job.name}`);
            continue;
          }

          try {
            // Replace template variables in the job message
            const message = TemplateEngine.replaceGitHubVariables(job.message, eventData);

            // Trigger the job with the templated message
            await this.scheduler.triggerJob(job.id, message);

            // Update subscription stats
            this.db.updateGitHubSubscription(subscription.id, {
              lastTriggeredAt: Date.now(),
              triggerCount: subscription.triggerCount + 1,
            });

            triggeredJobs.push(job.id);
          } catch (error) {
            errors.push(`Failed to trigger job ${job.name}: ${(error as Error).message}`);
          }
        }

        return c.json({
          success: true,
          event: eventType,
          action: payload.action,
          repository: repoFullName,
          triggeredJobs,
          errors: errors.length > 0 ? errors : undefined,
          deliveryId,
        });
      } catch (error) {
        console.error('GitHub webhook error:', error);
        return c.json(
          { error: 'Internal server error', message: (error as Error).message },
          500
        );
      }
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
