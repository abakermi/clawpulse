/**
 * ClawPulse Types
 */

export interface Job {
  id: string;
  name: string;
  cron: string;
  message: string;
  channel?: string;
  agent?: string;
  sessionId?: string;
  to?: string;
  deliver?: boolean;
  replyTo?: string;
  gatewayUrl: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  lastRunAt?: number;
  nextRunAt?: number;
  runCount: number;
  failCount: number;
}

export interface JobRun {
  id: string;
  jobId: string;
  startedAt: number;
  finishedAt?: number;
  status: 'success' | 'failed' | 'running';
  error?: string;
}

export interface SchedulerConfig {
  databasePath: string;
  gatewayUrl: string;
  timezone?: string;
  maxRetries?: number;
  retryDelay?: number;
}

export interface GatewayMessage {
  channel?: string;
  message: string;
  sessionId?: string;
  agent?: string;
  to?: string;
  deliver?: boolean;
  replyTo?: string;
}

export interface SchedulerStats {
  totalJobs: number;
  enabledJobs: number;
  runningJobs: number;
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  lastRunAt?: number;
  nextRunAt?: number;
}

export type JobStatus = 'enabled' | 'disabled' | 'running';

export interface Webhook {
  id: string;
  jobId: string;
  name: string;
  urlPath: string;
  secret?: string;
  enabled: boolean;
  createdAt: number;
  lastTriggeredAt?: number;
  triggerCount: number;
}

export interface WebhookLog {
  id: string;
  webhookId: string;
  payload?: string;
  headers?: string;
  status: 'success' | 'failed';
  error?: string;
  triggeredAt: number;
}

export interface WebhookRequest {
  payload: any;
  headers: Record<string, string>;
  signature?: string;
}

export interface GitHubSubscription {
  id: string;
  jobId: string;
  repoFullName: string;
  events: string[]; // Array of event types like ["issues.opened", "pull_request.merged"]
  webhookId?: string; // GitHub webhook ID (for future GitHub API integration)
  enabled: boolean;
  createdAt: number;
  lastTriggeredAt?: number;
  triggerCount: number;
}
