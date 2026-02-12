/**
 * Webhook Server Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JobDatabase } from '../database/index.js';
import { SchedulerEngine } from '../scheduler/engine.js';
import { WebhookServer } from './server.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';

describe('WebhookServer', () => {
  let db: JobDatabase;
  let scheduler: SchedulerEngine;
  let server: WebhookServer;
  let dbPath: string;

  beforeEach(async () => {
    // Create temporary database
    dbPath = join(tmpdir(), `test-webhooks-${Date.now()}.db`);

    scheduler = new SchedulerEngine({
      databasePath: dbPath,
      gatewayUrl: 'ws://localhost:18789',
    });

    db = scheduler.db;

    // Create test server
    server = new WebhookServer({
      port: 8081,
      host: 'localhost',
      database: db,
      scheduler: scheduler,
    });
  });

  afterEach(async () => {
    if (server) {
      await server.stop();
    }
    if (db) {
      db.close();
    }
  });

  describe('Webhook Creation', () => {
    it('should create a webhook', () => {
      // Create a test job
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test message',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      // Create webhook
      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      expect(webhook.id).toBeDefined();
      expect(webhook.jobId).toBe(job.id);
      expect(webhook.name).toBe('Test Webhook');
      expect(webhook.urlPath).toBe('test-path');
      expect(webhook.enabled).toBe(true);
      expect(webhook.triggerCount).toBe(0);
    });

    it('should create a webhook with secret', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Secure Webhook',
        urlPath: 'secure-path',
        secret: 'my-secret-key',
        enabled: true,
      });

      expect(webhook.secret).toBe('my-secret-key');
    });
  });

  describe('Webhook Retrieval', () => {
    it('should get webhook by ID', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const created = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      const retrieved = db.getWebhook(created.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.name).toBe('Test Webhook');
    });

    it('should get webhook by URL path', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const created = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'unique-path',
        enabled: true,
      });

      const retrieved = db.getWebhookByPath('unique-path');

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.urlPath).toBe('unique-path');
    });

    it('should get all webhooks', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      db.createWebhook({
        jobId: job.id,
        name: 'Webhook 1',
        urlPath: 'path-1',
        enabled: true,
      });

      db.createWebhook({
        jobId: job.id,
        name: 'Webhook 2',
        urlPath: 'path-2',
        enabled: true,
      });

      const webhooks = db.getAllWebhooks();
      expect(webhooks).toHaveLength(2);
    });
  });

  describe('Webhook Updates', () => {
    it('should update webhook trigger count', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      const now = Date.now();
      db.updateWebhook(webhook.id, {
        triggerCount: 5,
        lastTriggeredAt: now,
      });

      const updated = db.getWebhook(webhook.id);
      expect(updated?.triggerCount).toBe(5);
      expect(updated?.lastTriggeredAt).toBe(now);
    });

    it('should enable/disable webhook', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      db.updateWebhook(webhook.id, { enabled: false });
      let updated = db.getWebhook(webhook.id);
      expect(updated?.enabled).toBe(false);

      db.updateWebhook(webhook.id, { enabled: true });
      updated = db.getWebhook(webhook.id);
      expect(updated?.enabled).toBe(true);
    });
  });

  describe('Webhook Deletion', () => {
    it('should delete a webhook', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      const deleted = db.deleteWebhook(webhook.id);
      expect(deleted).toBe(true);

      const retrieved = db.getWebhook(webhook.id);
      expect(retrieved).toBeUndefined();
    });

    it('should return false when deleting non-existent webhook', () => {
      const deleted = db.deleteWebhook('non-existent-id');
      expect(deleted).toBe(false);
    });
  });

  describe('Webhook Logs', () => {
    it('should create webhook log', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      const log = db.createWebhookLog({
        webhookId: webhook.id,
        payload: JSON.stringify({ test: true }),
        headers: JSON.stringify({ 'content-type': 'application/json' }),
        status: 'success',
        triggeredAt: Date.now(),
      });

      expect(log.id).toBeDefined();
      expect(log.webhookId).toBe(webhook.id);
      expect(log.status).toBe('success');
    });

    it('should get webhook logs', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      // Create multiple logs
      for (let i = 0; i < 5; i++) {
        db.createWebhookLog({
          webhookId: webhook.id,
          payload: JSON.stringify({ count: i }),
          status: 'success',
          triggeredAt: Date.now() + i,
        });
      }

      const logs = db.getWebhookLogs(webhook.id, 10);
      expect(logs).toHaveLength(5);
    });

    it('should log failed webhook requests', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const webhook = db.createWebhook({
        jobId: job.id,
        name: 'Test Webhook',
        urlPath: 'test-path',
        enabled: true,
      });

      const log = db.createWebhookLog({
        webhookId: webhook.id,
        payload: JSON.stringify({ test: true }),
        status: 'failed',
        error: 'Invalid signature',
        triggeredAt: Date.now(),
      });

      expect(log.status).toBe('failed');
      expect(log.error).toBe('Invalid signature');
    });
  });

  describe('Signature Validation', () => {
    it('should generate correct HMAC signature', () => {
      const payload = { test: 'data' };
      const secret = 'my-secret';

      const payloadString = JSON.stringify(payload);
      const hmac = createHmac('sha256', secret);
      hmac.update(payloadString);
      const signature = `sha256=${hmac.digest('hex')}`;

      expect(signature).toMatch(/^sha256=[a-f0-9]{64}$/);
    });
  });

  describe('Server URL Generation', () => {
    it('should generate correct webhook URL', () => {
      const url = server.getUrl('test-webhook-path');
      expect(url).toBe('http://localhost:8081/webhook/test-webhook-path');
    });
  });
});
