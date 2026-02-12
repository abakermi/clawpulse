/**
 * ClawPulse Scheduler Engine
 *
 * Reliable job scheduling using Croner
 */

import { Cron } from 'croner';
import type { Job, JobRun, SchedulerConfig, SchedulerStats, Webhook, WebhookLog, GitHubSubscription } from '../types/index.js';
import { JobDatabase } from '../database/index.js';
import { GatewayClient } from '../gateway/client.js';

interface ScheduledJob {
  job: Job;
  cron: Cron;
}

export class SchedulerEngine {
  public db: JobDatabase; // Public for webhook server access
  private gateway: GatewayClient;
  private scheduledJobs: Map<string, ScheduledJob> = new Map();
  private config: SchedulerConfig;
  private running = false;

  constructor(config: SchedulerConfig) {
    this.config = config;
    this.db = new JobDatabase(config.databasePath);
    this.gateway = new GatewayClient(config.gatewayUrl);
  }

  /**
   * Start the scheduler
   */
  async start(): Promise<void> {
    if (this.running) {
      throw new Error('Scheduler is already running');
    }

    console.log('🦞 Starting ClawPulse Scheduler...');

    // Connect to OpenClaw Gateway
    await this.gateway.connect();

    // Load all enabled jobs
    const jobs = this.db.getEnabledJobs();
    console.log(`📋 Loaded ${jobs.length} enabled jobs`);

    // Schedule each job
    for (const job of jobs) {
      this.scheduleJob(job);
    }

    this.running = true;
    console.log('✅ ClawPulse Scheduler started');
  }

  /**
   * Stop the scheduler
   */
  async stop(): Promise<void> {
    if (!this.running) return;

    console.log('🛑 Stopping ClawPulse Scheduler...');

    // Stop all scheduled jobs
    for (const [jobId, scheduledJob] of this.scheduledJobs.entries()) {
      scheduledJob.cron.stop();
      this.scheduledJobs.delete(jobId);
    }

    // Disconnect from gateway
    await this.gateway.disconnect();

    this.running = false;
    console.log('✅ ClawPulse Scheduler stopped');
  }

  /**
   * Add a new job and schedule it
   */
  addJob(jobData: Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'runCount' | 'failCount'>): Job {
    // Validate cron expression
    try {
      new Cron(jobData.cron, () => {});
    } catch (error) {
      throw new Error(`Invalid cron expression: ${jobData.cron}`);
    }

    // Create job in database
    const job = this.db.createJob(jobData);

    // Schedule if enabled and scheduler is running
    if (job.enabled && this.running) {
      this.scheduleJob(job);
    }

    console.log(`➕ Added job: ${job.name} (${job.id})`);
    return job;
  }

  /**
   * Remove a job and unschedule it
   */
  removeJob(jobId: string): boolean {
    // Unschedule if running
    const scheduledJob = this.scheduledJobs.get(jobId);
    if (scheduledJob) {
      scheduledJob.cron.stop();
      this.scheduledJobs.delete(jobId);
    }

    // Delete from database
    const deleted = this.db.deleteJob(jobId);

    if (deleted) {
      console.log(`➖ Removed job: ${jobId}`);
    }

    return deleted;
  }

  /**
   * Update a job
   */
  updateJob(jobId: string, updates: Partial<Job>): boolean {
    const updated = this.db.updateJob(jobId, updates);

    if (updated) {
      // If cron or enabled status changed, reschedule
      if (updates.cron !== undefined || updates.enabled !== undefined) {
        const job = this.db.getJob(jobId);
        if (job) {
          // Unschedule old
          const scheduledJob = this.scheduledJobs.get(jobId);
          if (scheduledJob) {
            scheduledJob.cron.stop();
            this.scheduledJobs.delete(jobId);
          }

          // Schedule new if enabled
          if (job.enabled && this.running) {
            this.scheduleJob(job);
          }
        }
      }

      console.log(`✏️ Updated job: ${jobId}`);
    }

    return updated;
  }

  /**
   * Get job by ID
   */
  getJob(jobId: string): Job | undefined {
    return this.db.getJob(jobId);
  }

  /**
   * Get all jobs
   */
  getAllJobs(): Job[] {
    return this.db.getAllJobs();
  }

  /**
   * Get scheduler statistics
   */
  getStats(): SchedulerStats {
    const jobs = this.db.getAllJobs();
    const recentRuns = this.db.getRecentRuns(100);

    const stats: SchedulerStats = {
      totalJobs: jobs.length,
      enabledJobs: jobs.filter(j => j.enabled).length,
      runningJobs: this.scheduledJobs.size,
      totalRuns: recentRuns.length,
      successfulRuns: recentRuns.filter(r => r.status === 'success').length,
      failedRuns: recentRuns.filter(r => r.status === 'failed').length,
    };

    // Find next run time
    const enabledJobs = jobs.filter(j => j.enabled && j.nextRunAt);
    if (enabledJobs.length > 0) {
      stats.nextRunAt = Math.min(...enabledJobs.map(j => j.nextRunAt!));
    }

    // Find last run time
    if (recentRuns.length > 0) {
      stats.lastRunAt = Math.max(...recentRuns.map(r => r.startedAt));
    }

    return stats;
  }

  /**
   * Schedule a job using Croner
   */
  private scheduleJob(job: Job): void {
    try {
      const cron = new Cron(
        job.cron,
        {
          timezone: this.config.timezone,
        },
        async () => {
          await this.executeJob(job);
        }
      );

      // Update next run time
      const nextRun = cron.nextRun();
      if (nextRun) {
        this.db.updateJob(job.id, {
          nextRunAt: nextRun.getTime(),
        });
      }

      this.scheduledJobs.set(job.id, { job, cron });
      console.log(`⏰ Scheduled job: ${job.name} (${job.cron})`);
    } catch (error) {
      console.error(`❌ Failed to schedule job ${job.id}:`, error);
    }
  }

  /**
   * Execute a job
   */
  private async executeJob(job: Job, customMessage?: string): Promise<void> {
    console.log(`▶️ Executing job: ${job.name} (${job.id})`);

    const startedAt = Date.now();

    // Create job run record
    const jobRun = this.db.createJobRun({
      jobId: job.id,
      startedAt,
      status: 'running',
    });

    try {
      // Send message to OpenClaw Gateway (use custom message if provided)
      await this.gateway.sendMessage({
        message: customMessage || job.message,
        channel: job.channel,
        agent: job.agent,
        sessionId: job.sessionId,
        to: job.to,
        deliver: job.deliver,
        replyTo: job.replyTo,
      });

      // Mark as success
      const finishedAt = Date.now();
      this.db.updateJobRun(jobRun.id, {
        status: 'success',
        finishedAt,
      });

      // Update job stats
      const currentJob = this.db.getJob(job.id);
      if (currentJob) {
        this.db.updateJob(job.id, {
          lastRunAt: finishedAt,
          runCount: currentJob.runCount + 1,
        });

        // Update next run time
        const scheduledJob = this.scheduledJobs.get(job.id);
        if (scheduledJob) {
          const nextRun = scheduledJob.cron.nextRun();
          if (nextRun) {
            this.db.updateJob(job.id, {
              nextRunAt: nextRun.getTime(),
            });
          }
        }
      }

      console.log(`✅ Job completed: ${job.name} (${finishedAt - startedAt}ms)`);
    } catch (error) {
      // Mark as failed
      const finishedAt = Date.now();
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.db.updateJobRun(jobRun.id, {
        status: 'failed',
        finishedAt,
        error: errorMessage,
      });

      // Update failure count
      const currentJob = this.db.getJob(job.id);
      if (currentJob) {
        this.db.updateJob(job.id, {
          lastRunAt: finishedAt,
          failCount: currentJob.failCount + 1,
        });
      }

      console.error(`❌ Job failed: ${job.name} - ${errorMessage}`);
    }
  }

  /**
   * Manually trigger a job (run now)
   * @param jobId - The job ID to trigger
   * @param customMessage - Optional custom message to use instead of job's default message
   */
  async triggerJob(jobId: string, customMessage?: string): Promise<void> {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    await this.executeJob(job, customMessage);
  }

  /**
   * Get execution history for a job
   */
  getJobRuns(jobId: string, limit = 50): JobRun[] {
    return this.db.getJobRuns(jobId, limit);
  }

  /**
   * Enable a job
   */
  enableJob(jobId: string): boolean {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    const updated = this.updateJob(jobId, { enabled: true });
    if (updated) {
      console.log(`✅ Job enabled: ${jobId}`);
    }
    return updated;
  }

  /**
   * Disable a job
   */
  disableJob(jobId: string): boolean {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    const updated = this.updateJob(jobId, { enabled: false });
    if (updated) {
      console.log(`⏸️ Job disabled: ${jobId}`);
    }
    return updated;
  }

  /**
   * Webhook operations (delegate to database)
   */
  createWebhook(webhook: Omit<Webhook, 'id' | 'createdAt' | 'triggerCount'>): Webhook {
    return this.db.createWebhook(webhook);
  }

  getWebhook(id: string): Webhook | undefined {
    return this.db.getWebhook(id);
  }

  getAllWebhooks(): Webhook[] {
    return this.db.getAllWebhooks();
  }

  deleteWebhook(id: string): boolean {
    return this.db.deleteWebhook(id);
  }

  getWebhookLogs(webhookId: string, limit = 50): WebhookLog[] {
    return this.db.getWebhookLogs(webhookId, limit);
  }

  /**
   * GitHub subscription operations (delegate to database)
   */
  createGitHubSubscription(
    subscription: Omit<GitHubSubscription, 'id' | 'createdAt' | 'triggerCount'>
  ): GitHubSubscription {
    return this.db.createGitHubSubscription(subscription);
  }

  getGitHubSubscription(id: string): GitHubSubscription | undefined {
    return this.db.getGitHubSubscription(id);
  }

  getAllGitHubSubscriptions(): GitHubSubscription[] {
    return this.db.getAllGitHubSubscriptions();
  }

  getGitHubSubscriptionsByRepo(repoFullName: string): GitHubSubscription[] {
    return this.db.getGitHubSubscriptionsByRepo(repoFullName);
  }

  deleteGitHubSubscription(id: string): boolean {
    return this.db.deleteGitHubSubscription(id);
  }

  /**
   * Close database connection
   */
  close(): void {
    this.db.close();
  }
}
