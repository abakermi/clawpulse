/**
 * ClawPulse Database Layer (SQLite)
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Job, JobRun, Webhook, WebhookLog, GitHubSubscription } from '../types/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class JobDatabase {
  private db: Database.Database;

  constructor(databasePath: string) {
    this.db = new Database(databasePath);
    this.db.pragma('journal_mode = WAL'); // Better concurrency
    this.db.pragma('foreign_keys = ON');
    this.initialize();
  }

  private initialize(): void {
    const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
    this.db.exec(schema);
  }

  // Job operations
  createJob(job: Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'runCount' | 'failCount'>): Job {
    const id = this.generateId();
    const now = Date.now();

    const newJob: Job = {
      id,
      ...job,
      enabled: job.enabled ?? true,
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      failCount: 0,
    };

    const stmt = this.db.prepare(`
      INSERT INTO jobs (
        id, name, cron, message, channel, agent, session_id, to_number, deliver, reply_to, gateway_url,
        enabled, created_at, updated_at, last_run_at,
        next_run_at, run_count, fail_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      newJob.id,
      newJob.name,
      newJob.cron,
      newJob.message,
      newJob.channel || null,
      newJob.agent || null,
      newJob.sessionId || null,
      newJob.to || null,
      newJob.deliver ? 1 : 0,
      newJob.replyTo || null,
      newJob.gatewayUrl,
      newJob.enabled ? 1 : 0,
      newJob.createdAt,
      newJob.updatedAt,
      newJob.lastRunAt || null,
      newJob.nextRunAt || null,
      newJob.runCount,
      newJob.failCount
    );

    return newJob;
  }

  getJob(id: string): Job | undefined {
    const stmt = this.db.prepare('SELECT * FROM jobs WHERE id = ?');
    const row = stmt.get(id) as any;
    return row ? this.mapRowToJob(row) : undefined;
  }

  getAllJobs(): Job[] {
    const stmt = this.db.prepare('SELECT * FROM jobs ORDER BY created_at DESC');
    const rows = stmt.all() as any[];
    return rows.map(row => this.mapRowToJob(row));
  }

  getEnabledJobs(): Job[] {
    const stmt = this.db.prepare('SELECT * FROM jobs WHERE enabled = 1');
    const rows = stmt.all() as any[];
    return rows.map(row => this.mapRowToJob(row));
  }

  updateJob(id: string, updates: Partial<Job>): boolean {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.cron !== undefined) {
      fields.push('cron = ?');
      values.push(updates.cron);
    }
    if (updates.message !== undefined) {
      fields.push('message = ?');
      values.push(updates.message);
    }
    if (updates.channel !== undefined) {
      fields.push('channel = ?');
      values.push(updates.channel);
    }
    if (updates.agent !== undefined) {
      fields.push('agent = ?');
      values.push(updates.agent);
    }
    if (updates.sessionId !== undefined) {
      fields.push('session_id = ?');
      values.push(updates.sessionId);
    }
    if (updates.to !== undefined) {
      fields.push('to_number = ?');
      values.push(updates.to);
    }
    if (updates.deliver !== undefined) {
      fields.push('deliver = ?');
      values.push(updates.deliver ? 1 : 0);
    }
    if (updates.replyTo !== undefined) {
      fields.push('reply_to = ?');
      values.push(updates.replyTo);
    }
    if (updates.gatewayUrl !== undefined) {
      fields.push('gateway_url = ?');
      values.push(updates.gatewayUrl);
    }
    if (updates.enabled !== undefined) {
      fields.push('enabled = ?');
      values.push(updates.enabled ? 1 : 0);
    }
    if (updates.lastRunAt !== undefined) {
      fields.push('last_run_at = ?');
      values.push(updates.lastRunAt);
    }
    if (updates.nextRunAt !== undefined) {
      fields.push('next_run_at = ?');
      values.push(updates.nextRunAt);
    }
    if (updates.runCount !== undefined) {
      fields.push('run_count = ?');
      values.push(updates.runCount);
    }
    if (updates.failCount !== undefined) {
      fields.push('fail_count = ?');
      values.push(updates.failCount);
    }

    if (fields.length === 0) return false;

    fields.push('updated_at = ?');
    values.push(Date.now());
    values.push(id);

    const stmt = this.db.prepare(`
      UPDATE jobs SET ${fields.join(', ')} WHERE id = ?
    `);

    const result = stmt.run(...values);
    return result.changes > 0;
  }

  deleteJob(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM jobs WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  // Job run operations
  createJobRun(jobRun: Omit<JobRun, 'id'>): JobRun {
    const id = this.generateId();
    const newRun: JobRun = { id, ...jobRun };

    const stmt = this.db.prepare(`
      INSERT INTO job_runs (id, job_id, started_at, finished_at, status, error)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      newRun.id,
      newRun.jobId,
      newRun.startedAt,
      newRun.finishedAt || null,
      newRun.status,
      newRun.error || null
    );

    return newRun;
  }

  updateJobRun(id: string, updates: Partial<JobRun>): boolean {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.finishedAt !== undefined) {
      fields.push('finished_at = ?');
      values.push(updates.finishedAt);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }
    if (updates.error !== undefined) {
      fields.push('error = ?');
      values.push(updates.error);
    }

    if (fields.length === 0) return false;

    values.push(id);

    const stmt = this.db.prepare(`
      UPDATE job_runs SET ${fields.join(', ')} WHERE id = ?
    `);

    const result = stmt.run(...values);
    return result.changes > 0;
  }

  getJobRuns(jobId: string, limit = 50): JobRun[] {
    const stmt = this.db.prepare(`
      SELECT * FROM job_runs
      WHERE job_id = ?
      ORDER BY started_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(jobId, limit) as any[];
    return rows.map(row => this.mapRowToJobRun(row));
  }

  getRecentRuns(limit = 50): JobRun[] {
    const stmt = this.db.prepare(`
      SELECT * FROM job_runs
      ORDER BY started_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as any[];
    return rows.map(row => this.mapRowToJobRun(row));
  }

  // Helper methods
  private mapRowToJob(row: any): Job {
    return {
      id: row.id,
      name: row.name,
      cron: row.cron,
      message: row.message,
      channel: row.channel || undefined,
      agent: row.agent || undefined,
      sessionId: row.session_id || undefined,
      to: row.to_number || undefined,
      deliver: Boolean(row.deliver),
      replyTo: row.reply_to || undefined,
      gatewayUrl: row.gateway_url,
      enabled: Boolean(row.enabled),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastRunAt: row.last_run_at || undefined,
      nextRunAt: row.next_run_at || undefined,
      runCount: row.run_count,
      failCount: row.fail_count,
    };
  }

  private mapRowToJobRun(row: any): JobRun {
    return {
      id: row.id,
      jobId: row.job_id,
      startedAt: row.started_at,
      finishedAt: row.finished_at || undefined,
      status: row.status,
      error: row.error || undefined,
    };
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }

  // Webhook operations
  createWebhook(webhook: Omit<Webhook, 'id' | 'createdAt' | 'triggerCount'>): Webhook {
    const id = this.generateId();
    const now = Date.now();

    const newWebhook: Webhook = {
      id,
      ...webhook,
      enabled: webhook.enabled ?? true,
      createdAt: now,
      triggerCount: 0,
    };

    const stmt = this.db.prepare(`
      INSERT INTO webhooks (
        id, job_id, name, url_path, secret, enabled, created_at, last_triggered_at, trigger_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      newWebhook.id,
      newWebhook.jobId,
      newWebhook.name,
      newWebhook.urlPath,
      newWebhook.secret || null,
      newWebhook.enabled ? 1 : 0,
      newWebhook.createdAt,
      newWebhook.lastTriggeredAt || null,
      newWebhook.triggerCount
    );

    return newWebhook;
  }

  getWebhook(id: string): Webhook | undefined {
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE id = ?');
    const row = stmt.get(id) as any;
    return row ? this.mapRowToWebhook(row) : undefined;
  }

  getWebhookByPath(urlPath: string): Webhook | undefined {
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE url_path = ?');
    const row = stmt.get(urlPath) as any;
    return row ? this.mapRowToWebhook(row) : undefined;
  }

  getAllWebhooks(): Webhook[] {
    const stmt = this.db.prepare('SELECT * FROM webhooks ORDER BY created_at DESC');
    const rows = stmt.all() as any[];
    return rows.map(row => this.mapRowToWebhook(row));
  }

  getWebhooksByJob(jobId: string): Webhook[] {
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE job_id = ?');
    const rows = stmt.all(jobId) as any[];
    return rows.map(row => this.mapRowToWebhook(row));
  }

  updateWebhook(id: string, updates: Partial<Webhook>): boolean {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.secret !== undefined) {
      fields.push('secret = ?');
      values.push(updates.secret);
    }
    if (updates.enabled !== undefined) {
      fields.push('enabled = ?');
      values.push(updates.enabled ? 1 : 0);
    }
    if (updates.lastTriggeredAt !== undefined) {
      fields.push('last_triggered_at = ?');
      values.push(updates.lastTriggeredAt);
    }
    if (updates.triggerCount !== undefined) {
      fields.push('trigger_count = ?');
      values.push(updates.triggerCount);
    }

    if (fields.length === 0) return false;

    values.push(id);

    const stmt = this.db.prepare(`
      UPDATE webhooks SET ${fields.join(', ')} WHERE id = ?
    `);

    const result = stmt.run(...values);
    return result.changes > 0;
  }

  deleteWebhook(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM webhooks WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  // Webhook log operations
  createWebhookLog(log: Omit<WebhookLog, 'id'>): WebhookLog {
    const id = this.generateId();
    const newLog: WebhookLog = { id, ...log };

    const stmt = this.db.prepare(`
      INSERT INTO webhook_logs (id, webhook_id, payload, headers, status, error, triggered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      newLog.id,
      newLog.webhookId,
      newLog.payload || null,
      newLog.headers || null,
      newLog.status,
      newLog.error || null,
      newLog.triggeredAt
    );

    return newLog;
  }

  getWebhookLogs(webhookId: string, limit = 50): WebhookLog[] {
    const stmt = this.db.prepare(`
      SELECT * FROM webhook_logs
      WHERE webhook_id = ?
      ORDER BY triggered_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(webhookId, limit) as any[];
    return rows.map(row => this.mapRowToWebhookLog(row));
  }

  private mapRowToWebhook(row: any): Webhook {
    return {
      id: row.id,
      jobId: row.job_id,
      name: row.name,
      urlPath: row.url_path,
      secret: row.secret || undefined,
      enabled: Boolean(row.enabled),
      createdAt: row.created_at,
      lastTriggeredAt: row.last_triggered_at || undefined,
      triggerCount: row.trigger_count,
    };
  }

  private mapRowToWebhookLog(row: any): WebhookLog {
    return {
      id: row.id,
      webhookId: row.webhook_id,
      payload: row.payload || undefined,
      headers: row.headers || undefined,
      status: row.status,
      error: row.error || undefined,
      triggeredAt: row.triggered_at,
    };
  }

  // GitHub subscription operations
  createGitHubSubscription(
    subscription: Omit<GitHubSubscription, 'id' | 'createdAt' | 'triggerCount'>
  ): GitHubSubscription {
    const id = this.generateId();
    const now = Date.now();

    const newSubscription: GitHubSubscription = {
      id,
      ...subscription,
      enabled: subscription.enabled ?? true,
      createdAt: now,
      triggerCount: 0,
    };

    const stmt = this.db.prepare(`
      INSERT INTO github_subscriptions (
        id, job_id, repo_full_name, events, webhook_id, enabled,
        created_at, last_triggered_at, trigger_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      newSubscription.id,
      newSubscription.jobId,
      newSubscription.repoFullName,
      JSON.stringify(newSubscription.events),
      newSubscription.webhookId || null,
      newSubscription.enabled ? 1 : 0,
      newSubscription.createdAt,
      newSubscription.lastTriggeredAt || null,
      newSubscription.triggerCount
    );

    return newSubscription;
  }

  getGitHubSubscription(id: string): GitHubSubscription | undefined {
    const stmt = this.db.prepare('SELECT * FROM github_subscriptions WHERE id = ?');
    const row = stmt.get(id) as any;
    return row ? this.mapRowToGitHubSubscription(row) : undefined;
  }

  getAllGitHubSubscriptions(): GitHubSubscription[] {
    const stmt = this.db.prepare('SELECT * FROM github_subscriptions ORDER BY created_at DESC');
    const rows = stmt.all() as any[];
    return rows.map(row => this.mapRowToGitHubSubscription(row));
  }

  getGitHubSubscriptionsByRepo(repoFullName: string): GitHubSubscription[] {
    const stmt = this.db.prepare('SELECT * FROM github_subscriptions WHERE repo_full_name = ? AND enabled = 1');
    const rows = stmt.all(repoFullName) as any[];
    return rows.map(row => this.mapRowToGitHubSubscription(row));
  }

  getGitHubSubscriptionsByJob(jobId: string): GitHubSubscription[] {
    const stmt = this.db.prepare('SELECT * FROM github_subscriptions WHERE job_id = ?');
    const rows = stmt.all(jobId) as any[];
    return rows.map(row => this.mapRowToGitHubSubscription(row));
  }

  updateGitHubSubscription(id: string, updates: Partial<GitHubSubscription>): boolean {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.events !== undefined) {
      fields.push('events = ?');
      values.push(JSON.stringify(updates.events));
    }
    if (updates.enabled !== undefined) {
      fields.push('enabled = ?');
      values.push(updates.enabled ? 1 : 0);
    }
    if (updates.webhookId !== undefined) {
      fields.push('webhook_id = ?');
      values.push(updates.webhookId);
    }
    if (updates.lastTriggeredAt !== undefined) {
      fields.push('last_triggered_at = ?');
      values.push(updates.lastTriggeredAt);
    }
    if (updates.triggerCount !== undefined) {
      fields.push('trigger_count = ?');
      values.push(updates.triggerCount);
    }

    if (fields.length === 0) return false;

    values.push(id);

    const stmt = this.db.prepare(`
      UPDATE github_subscriptions SET ${fields.join(', ')} WHERE id = ?
    `);

    const result = stmt.run(...values);
    return result.changes > 0;
  }

  deleteGitHubSubscription(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM github_subscriptions WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  private mapRowToGitHubSubscription(row: any): GitHubSubscription {
    return {
      id: row.id,
      jobId: row.job_id,
      repoFullName: row.repo_full_name,
      events: JSON.parse(row.events),
      webhookId: row.webhook_id || undefined,
      enabled: Boolean(row.enabled),
      createdAt: row.created_at,
      lastTriggeredAt: row.last_triggered_at || undefined,
      triggerCount: row.trigger_count,
    };
  }

  close(): void {
    this.db.close();
  }
}
