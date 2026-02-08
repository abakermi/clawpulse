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
