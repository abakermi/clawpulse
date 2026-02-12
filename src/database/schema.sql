-- ClawPulse Database Schema

-- Jobs table
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cron TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT,
  agent TEXT,
  session_id TEXT,
  to_number TEXT,
  deliver INTEGER DEFAULT 0,
  reply_to TEXT,
  gateway_url TEXT NOT NULL,
  enabled INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_run_at INTEGER,
  next_run_at INTEGER,
  run_count INTEGER DEFAULT 0,
  fail_count INTEGER DEFAULT 0
);

-- Job runs table (execution history)
CREATE TABLE IF NOT EXISTS job_runs (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('success', 'failed', 'running')),
  error TEXT,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_jobs_enabled ON jobs(enabled);
CREATE INDEX IF NOT EXISTS idx_jobs_next_run ON jobs(next_run_at);
CREATE INDEX IF NOT EXISTS idx_job_runs_job_id ON job_runs(job_id);
CREATE INDEX IF NOT EXISTS idx_job_runs_status ON job_runs(status);
CREATE INDEX IF NOT EXISTS idx_job_runs_started_at ON job_runs(started_at);

-- Webhooks table
CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  name TEXT NOT NULL,
  url_path TEXT UNIQUE NOT NULL,
  secret TEXT,
  enabled INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  last_triggered_at INTEGER,
  trigger_count INTEGER DEFAULT 0,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- Webhook logs table (request history)
CREATE TABLE IF NOT EXISTS webhook_logs (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  payload TEXT,
  headers TEXT,
  status TEXT NOT NULL CHECK(status IN ('success', 'failed')),
  error TEXT,
  triggered_at INTEGER NOT NULL,
  FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
);

-- Webhook indexes
CREATE INDEX IF NOT EXISTS idx_webhooks_job_id ON webhooks(job_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_enabled ON webhooks(enabled);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_webhook_id ON webhook_logs(webhook_id);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_triggered_at ON webhook_logs(triggered_at);

-- GitHub subscriptions table
CREATE TABLE IF NOT EXISTS github_subscriptions (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  repo_full_name TEXT NOT NULL,
  events TEXT NOT NULL,
  webhook_id TEXT,
  enabled INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  last_triggered_at INTEGER,
  trigger_count INTEGER DEFAULT 0,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- GitHub subscription indexes
CREATE INDEX IF NOT EXISTS idx_github_subs_job_id ON github_subscriptions(job_id);
CREATE INDEX IF NOT EXISTS idx_github_subs_repo ON github_subscriptions(repo_full_name);
CREATE INDEX IF NOT EXISTS idx_github_subs_enabled ON github_subscriptions(enabled);
