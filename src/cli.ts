#!/usr/bin/env node

/**
 * ClawPulse CLI
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { SchedulerEngine } from './scheduler/engine.js';
import { WebhookServer } from './webhook/server.js';
import type { SchedulerConfig } from './types/index.js';
import {
  validateCronExpression,
  validateJobName,
  validateMessage,
  validateChannel,
  validateTelegramChatId,
  validatePhoneNumber,
  validateAgentId,
  validateJobId,
} from './validation.js';

const program = new Command();

// Default config
const defaultConfigDir = join(homedir(), '.clawpulse');
const defaultDatabasePath = join(defaultConfigDir, 'data.db');
const defaultGatewayUrl = 'ws://localhost:18789';

// Ensure config directory exists
if (!existsSync(defaultConfigDir)) {
  mkdirSync(defaultConfigDir, { recursive: true });
}

// Create scheduler instance
let scheduler: SchedulerEngine | null = null;

function getScheduler(): SchedulerEngine {
  if (!scheduler) {
    const config: SchedulerConfig = {
      databasePath: process.env.CLAWPULSE_DB || defaultDatabasePath,
      gatewayUrl: process.env.OPENCLAW_GATEWAY_URL || defaultGatewayUrl,
      timezone: process.env.TZ,
    };
    scheduler = new SchedulerEngine(config);
  }
  return scheduler;
}

program
  .name('clawpulse')
  .description('🦞 Event-driven orchestrator for OpenClaw')
  .version('0.1.0');

// Init command
program
  .command('init')
  .description('Initialize ClawPulse configuration')
  .option('--gateway <url>', 'OpenClaw Gateway WebSocket URL', defaultGatewayUrl)
  .action((options) => {
    console.log(chalk.blue('🦞 Initializing ClawPulse...'));
    console.log(chalk.gray(`Config directory: ${defaultConfigDir}`));
    console.log(chalk.gray(`Database: ${defaultDatabasePath}`));
    console.log(chalk.gray(`Gateway: ${options.gateway}`));
    console.log(chalk.green('✅ Configuration initialized'));
    console.log(chalk.yellow('\nSet environment variables:'));
    console.log(chalk.gray(`  export OPENCLAW_GATEWAY_URL=${options.gateway}`));
    console.log(chalk.gray(`  export CLAWPULSE_DB=${defaultDatabasePath}`));
  });

// Start daemon
program
  .command('daemon')
  .description('Start the ClawPulse scheduler daemon with webhook server')
  .option('--port <port>', 'Webhook server port', '8080')
  .option('--host <host>', 'Webhook server host', 'localhost')
  .action(async (options) => {
    try {
      const engine = getScheduler();
      await engine.start();

      // Start webhook server
      const webhookServer = new WebhookServer({
        port: parseInt(options.port, 10),
        host: options.host,
        database: engine.db,
        scheduler: engine,
      });
      await webhookServer.start();

      // Handle graceful shutdown
      const shutdown = async () => {
        console.log('\n🛑 Shutting down...');
        await webhookServer.stop();
        await engine.stop();
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    } catch (error) {
      console.error(chalk.red('❌ Failed to start daemon:'), error);
      process.exit(1);
    }
  });

// Add job command
program
  .command('add')
  .description('Add a new scheduled job')
  .requiredOption('--cron <expression>', 'Cron expression (e.g., "0 9 * * *")')
  .requiredOption('--message <text>', 'Message to send to the agent')
  .option('--name <name>', 'Job name')
  .option('--channel <channel>', 'Target channel (optional)')
  .option('--agent <id>', 'Agent ID (default: "main")')
  .option('--session-id <id>', 'Session ID (alternative to --agent)')
  .option('--to <number>', 'Recipient phone number in E.164 format (alternative to --agent)')
  .option('--deliver', 'Deliver agent response back to the channel', false)
  .option('--reply-to <target>', 'Delivery target (e.g., Telegram chat ID, Slack channel)')
  .option('--gateway <url>', 'Gateway URL', defaultGatewayUrl)
  .action((options) => {
    try {
      // Validate inputs
      const cronValidation = validateCronExpression(options.cron);
      if (!cronValidation.valid) {
        console.error(chalk.red(`❌ ${cronValidation.error}`));
        process.exit(1);
      }

      const messageValidation = validateMessage(options.message);
      if (!messageValidation.valid) {
        console.error(chalk.red(`❌ ${messageValidation.error}`));
        process.exit(1);
      }

      const jobName = options.name || `Job-${Date.now()}`;
      const nameValidation = validateJobName(jobName);
      if (!nameValidation.valid) {
        console.error(chalk.red(`❌ ${nameValidation.error}`));
        process.exit(1);
      }

      if (options.channel) {
        const channelValidation = validateChannel(options.channel);
        if (!channelValidation.valid) {
          console.error(chalk.red(`❌ ${channelValidation.error}`));
          process.exit(1);
        }

        // Telegram requires chat ID
        if (options.channel.toLowerCase() === 'telegram' && options.deliver && !options.replyTo) {
          console.error(chalk.red('❌ Telegram delivery requires --reply-to <chat-id>'));
          console.log(chalk.gray('Get your chat ID from @userinfobot on Telegram'));
          process.exit(1);
        }

        // Validate Telegram chat ID if provided
        if (options.channel.toLowerCase() === 'telegram' && options.replyTo) {
          const chatIdValidation = validateTelegramChatId(options.replyTo);
          if (!chatIdValidation.valid) {
            console.error(chalk.red(`❌ ${chatIdValidation.error}`));
            process.exit(1);
          }
        }
      }

      if (options.to) {
        const phoneValidation = validatePhoneNumber(options.to);
        if (!phoneValidation.valid) {
          console.error(chalk.red(`❌ ${phoneValidation.error}`));
          process.exit(1);
        }
      }

      if (options.agent) {
        const agentValidation = validateAgentId(options.agent);
        if (!agentValidation.valid) {
          console.error(chalk.red(`❌ ${agentValidation.error}`));
          process.exit(1);
        }
      }

      const engine = getScheduler();
      const job = engine.addJob({
        name: jobName,
        cron: options.cron,
        message: options.message,
        channel: options.channel,
        agent: options.agent,
        sessionId: options.sessionId,
        to: options.to,
        deliver: options.deliver,
        replyTo: options.replyTo,
        gatewayUrl: options.gateway,
        enabled: true,
      });

      console.log(chalk.green('✅ Job added successfully'));
      console.log(chalk.gray(`ID: ${job.id}`));
      console.log(chalk.gray(`Name: ${job.name}`));
      console.log(chalk.gray(`Cron: ${job.cron}`));
      console.log(chalk.gray(`Message: ${job.message}`));
      if (job.channel) {
        console.log(chalk.gray(`Channel: ${job.channel}`));
      }
      if (job.agent) {
        console.log(chalk.gray(`Agent: ${job.agent}`));
      }
      if (job.sessionId) {
        console.log(chalk.gray(`Session ID: ${job.sessionId}`));
      }
      if (job.to) {
        console.log(chalk.gray(`To: ${job.to}`));
      }
      if (job.deliver) {
        console.log(chalk.gray(`Deliver: ${job.deliver ? 'yes' : 'no'}`));
      }
      if (job.replyTo) {
        console.log(chalk.gray(`Reply To: ${job.replyTo}`));
      }

      // Close database connection and exit
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to add job:'), error);
      process.exit(1);
    }
  });

// List jobs command
program
  .command('list')
  .description('List all scheduled jobs')
  .action(() => {
    try {
      const engine = getScheduler();
      const jobs = engine.getAllJobs();

      if (jobs.length === 0) {
        console.log(chalk.yellow('No jobs found'));
        engine.close();
        process.exit(0);
      }

      console.log(chalk.blue(`\n📋 Found ${jobs.length} jobs:\n`));

      for (const job of jobs) {
        const status = job.enabled ? chalk.green('✓ enabled') : chalk.gray('✗ disabled');
        console.log(chalk.bold(`${job.name} (${job.id})`));
        console.log(`  Status: ${status}`);
        console.log(chalk.gray(`  Cron: ${job.cron}`));
        console.log(chalk.gray(`  Message: ${job.message}`));
        if (job.channel) {
          console.log(chalk.gray(`  Channel: ${job.channel}`));
        }
        console.log(chalk.gray(`  Runs: ${job.runCount} success, ${job.failCount} failed`));
        if (job.lastRunAt) {
          console.log(chalk.gray(`  Last run: ${new Date(job.lastRunAt).toLocaleString()}`));
        }
        if (job.nextRunAt) {
          console.log(chalk.gray(`  Next run: ${new Date(job.nextRunAt).toLocaleString()}`));
        }
        console.log();
      }

      // Close database connection and exit
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to list jobs:'), error);
      process.exit(1);
    }
  });

// Remove job command
program
  .command('remove <job-id>')
  .description('Remove a scheduled job')
  .action((jobId) => {
    try {
      // Validate job ID format
      const validation = validateJobId(jobId);
      if (!validation.valid) {
        console.error(chalk.red(`❌ ${validation.error}`));
        process.exit(1);
      }

      const engine = getScheduler();
      const removed = engine.removeJob(jobId);

      if (removed) {
        console.log(chalk.green(`✅ Job removed: ${jobId}`));
      } else {
        console.log(chalk.yellow(`⚠️  Job not found: ${jobId}`));
      }

      // Close database connection and exit
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to remove job:'), error);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show scheduler status and statistics')
  .action(() => {
    try {
      const engine = getScheduler();
      const stats = engine.getStats();

      console.log(chalk.blue('\n📊 ClawPulse Status\n'));
      console.log(chalk.gray(`Total jobs: ${stats.totalJobs}`));
      console.log(chalk.gray(`Enabled jobs: ${stats.enabledJobs}`));
      console.log(chalk.gray(`Running jobs: ${stats.runningJobs}`));
      console.log(chalk.gray(`Total runs: ${stats.totalRuns}`));
      console.log(chalk.gray(`Successful runs: ${stats.successfulRuns}`));
      console.log(chalk.gray(`Failed runs: ${stats.failedRuns}`));

      if (stats.lastRunAt) {
        console.log(chalk.gray(`Last run: ${new Date(stats.lastRunAt).toLocaleString()}`));
      }
      if (stats.nextRunAt) {
        console.log(chalk.gray(`Next run: ${new Date(stats.nextRunAt).toLocaleString()}`));
      }
      console.log();

      // Close database connection and exit
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to get status:'), error);
      process.exit(1);
    }
  });

// Trigger job command (manual execution)
program
  .command('trigger <job-id>')
  .description('Manually trigger a job (run now)')
  .action(async (jobId) => {
    try {
      // Validate job ID format
      const validation = validateJobId(jobId);
      if (!validation.valid) {
        console.error(chalk.red(`❌ ${validation.error}`));
        process.exit(1);
      }

      const engine = getScheduler();
      await engine.start(); // Ensure scheduler is started
      await engine.triggerJob(jobId);
      console.log(chalk.green(`✅ Job triggered: ${jobId}`));
      await engine.stop();
    } catch (error) {
      console.error(chalk.red('❌ Failed to trigger job:'), error);
      process.exit(1);
    }
  });

// Update job command
program
  .command('update <job-id>')
  .description('Update an existing job')
  .option('--name <name>', 'New job name')
  .option('--cron <expression>', 'New cron expression')
  .option('--message <text>', 'New message')
  .option('--channel <channel>', 'New channel')
  .option('--agent <id>', 'New agent ID')
  .option('--session-id <id>', 'New session ID')
  .option('--to <number>', 'New recipient phone number')
  .option('--deliver', 'Enable delivery')
  .option('--no-deliver', 'Disable delivery')
  .option('--reply-to <target>', 'New delivery target')
  .action((jobId, options) => {
    try {
      // Validate job ID format
      const jobIdValidation = validateJobId(jobId);
      if (!jobIdValidation.valid) {
        console.error(chalk.red(`❌ ${jobIdValidation.error}`));
        process.exit(1);
      }

      // Validate updates
      if (options.cron) {
        const cronValidation = validateCronExpression(options.cron);
        if (!cronValidation.valid) {
          console.error(chalk.red(`❌ ${cronValidation.error}`));
          process.exit(1);
        }
      }

      if (options.message) {
        const messageValidation = validateMessage(options.message);
        if (!messageValidation.valid) {
          console.error(chalk.red(`❌ ${messageValidation.error}`));
          process.exit(1);
        }
      }

      if (options.name) {
        const nameValidation = validateJobName(options.name);
        if (!nameValidation.valid) {
          console.error(chalk.red(`❌ ${nameValidation.error}`));
          process.exit(1);
        }
      }

      if (options.channel) {
        const channelValidation = validateChannel(options.channel);
        if (!channelValidation.valid) {
          console.error(chalk.red(`❌ ${channelValidation.error}`));
          process.exit(1);
        }
      }

      if (options.to) {
        const phoneValidation = validatePhoneNumber(options.to);
        if (!phoneValidation.valid) {
          console.error(chalk.red(`❌ ${phoneValidation.error}`));
          process.exit(1);
        }
      }

      if (options.agent) {
        const agentValidation = validateAgentId(options.agent);
        if (!agentValidation.valid) {
          console.error(chalk.red(`❌ ${agentValidation.error}`));
          process.exit(1);
        }
      }

      const engine = getScheduler();

      // Check if job exists
      const job = engine.getJob(jobId);
      if (!job) {
        console.error(chalk.red(`❌ Job not found: ${jobId}`));
        engine.close();
        process.exit(1);
      }

      // Build updates object
      const updates: any = {};
      if (options.name !== undefined) updates.name = options.name;
      if (options.cron !== undefined) updates.cron = options.cron;
      if (options.message !== undefined) updates.message = options.message;
      if (options.channel !== undefined) updates.channel = options.channel;
      if (options.agent !== undefined) updates.agent = options.agent;
      if (options.sessionId !== undefined) updates.sessionId = options.sessionId;
      if (options.to !== undefined) updates.to = options.to;
      if (options.deliver !== undefined) updates.deliver = options.deliver;
      if (options.replyTo !== undefined) updates.replyTo = options.replyTo;

      if (Object.keys(updates).length === 0) {
        console.error(chalk.yellow('⚠️  No updates provided'));
        console.log(chalk.gray('Use --help to see available options'));
        engine.close();
        process.exit(0);
      }

      // Update job
      const updated = engine.updateJob(jobId, updates);

      if (updated) {
        console.log(chalk.green('✅ Job updated successfully'));
        const updatedJob = engine.getJob(jobId);
        if (updatedJob) {
          console.log(chalk.gray(`Name: ${updatedJob.name}`));
          console.log(chalk.gray(`Cron: ${updatedJob.cron}`));
          console.log(chalk.gray(`Message: ${updatedJob.message}`));
          if (updatedJob.channel) console.log(chalk.gray(`Channel: ${updatedJob.channel}`));
          if (updatedJob.agent) console.log(chalk.gray(`Agent: ${updatedJob.agent}`));
        }
      } else {
        console.error(chalk.red('❌ Failed to update job'));
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to update job:'), error);
      process.exit(1);
    }
  });

// Enable job command
program
  .command('enable <job-id>')
  .description('Enable a disabled job')
  .action((jobId) => {
    try {
      // Validate job ID format
      const validation = validateJobId(jobId);
      if (!validation.valid) {
        console.error(chalk.red(`❌ ${validation.error}`));
        process.exit(1);
      }

      const engine = getScheduler();
      engine.enableJob(jobId);
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to enable job:'), error);
      process.exit(1);
    }
  });

// Disable job command
program
  .command('disable <job-id>')
  .description('Disable a job without deleting it')
  .action((jobId) => {
    try {
      // Validate job ID format
      const validation = validateJobId(jobId);
      if (!validation.valid) {
        console.error(chalk.red(`❌ ${validation.error}`));
        process.exit(1);
      }

      const engine = getScheduler();
      engine.disableJob(jobId);
      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to disable job:'), error);
      process.exit(1);
    }
  });

// Logs command
program
  .command('logs <job-id>')
  .description('Show execution history for a job')
  .option('-n, --limit <number>', 'Number of runs to show', '20')
  .action((jobId, options) => {
    try {
      // Validate job ID format
      const jobIdValidation = validateJobId(jobId);
      if (!jobIdValidation.valid) {
        console.error(chalk.red(`❌ ${jobIdValidation.error}`));
        process.exit(1);
      }

      // Validate limit
      const limit = parseInt(options.limit, 10);
      if (isNaN(limit) || limit < 1 || limit > 1000) {
        console.error(chalk.red('❌ Limit must be a number between 1 and 1000'));
        process.exit(1);
      }

      const engine = getScheduler();

      // Check if job exists
      const job = engine.getJob(jobId);
      if (!job) {
        console.error(chalk.red(`❌ Job not found: ${jobId}`));
        engine.close();
        process.exit(1);
      }

      const runs = engine.getJobRuns(jobId, limit);

      console.log(chalk.blue(`\n📜 Execution History for "${job.name}"\n`));

      if (runs.length === 0) {
        console.log(chalk.yellow('No execution history yet'));
        engine.close();
        process.exit(0);
      }

      for (const run of runs) {
        const status = run.status === 'success'
          ? chalk.green('✓ success')
          : run.status === 'failed'
          ? chalk.red('✗ failed')
          : chalk.yellow('⏳ running');

        const startDate = new Date(run.startedAt);
        const duration = run.finishedAt
          ? `${run.finishedAt - run.startedAt}ms`
          : 'in progress';

        console.log(`${status}  ${chalk.gray(startDate.toLocaleString())}  ${chalk.gray(`(${duration})`)}`);

        if (run.error) {
          console.log(chalk.red(`   Error: ${run.error}`));
        }
      }

      console.log(chalk.gray(`\nShowing ${runs.length} of ${job.runCount + job.failCount} total runs`));
      console.log();

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to get logs:'), error);
      process.exit(1);
    }
  });

// Webhook commands
const webhook = program.command('webhook').description('Manage webhooks');

webhook
  .command('create <job-id>')
  .description('Create a webhook for a job')
  .requiredOption('--name <name>', 'Webhook name')
  .option('--secret <secret>', 'Secret for signature validation (optional)')
  .action((jobId, options) => {
    try {
      const jobIdValidation = validateJobId(jobId);
      if (!jobIdValidation.valid) {
        console.error(chalk.red(`❌ ${jobIdValidation.error}`));
        process.exit(1);
      }

      const engine = getScheduler();

      // Check if job exists
      const job = engine.getJob(jobId);
      if (!job) {
        console.error(chalk.red(`❌ Job not found: ${jobId}`));
        engine.close();
        process.exit(1);
      }

      // Generate unique URL path
      const urlPath = `${jobId}-${Date.now().toString(36)}`;

      const webhook = engine.createWebhook({
        jobId,
        name: options.name,
        urlPath,
        secret: options.secret,
        enabled: true,
      });

      console.log(chalk.green('✅ Webhook created successfully\n'));
      console.log(chalk.bold('Webhook Details:'));
      console.log(chalk.gray(`  ID:       ${webhook.id}`));
      console.log(chalk.gray(`  Name:     ${webhook.name}`));
      console.log(chalk.gray(`  Job:      ${job.name} (${jobId})`));
      console.log(chalk.gray(`  URL Path: ${webhook.urlPath}`));
      if (webhook.secret) {
        console.log(chalk.gray(`  Secret:   ${webhook.secret}`));
      }
      console.log();
      console.log(chalk.yellow('📡 Webhook URL:'));
      console.log(chalk.cyan(`  http://localhost:8080/webhook/${webhook.urlPath}`));
      console.log();
      console.log(chalk.gray('Use this URL to trigger the job via HTTP POST'));
      if (webhook.secret) {
        console.log(chalk.gray('Include X-Webhook-Signature header with sha256 HMAC'));
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to create webhook:'), error);
      process.exit(1);
    }
  });

webhook
  .command('list')
  .description('List all webhooks')
  .action(() => {
    try {
      const engine = getScheduler();
      const webhooks = engine.getAllWebhooks();

      if (webhooks.length === 0) {
        console.log(chalk.yellow('No webhooks configured'));
        engine.close();
        process.exit(0);
      }

      console.log(chalk.blue(`\n📡 Webhooks (${webhooks.length})\n`));

      for (const webhook of webhooks) {
        const job = engine.getJob(webhook.jobId);
        const statusIcon = webhook.enabled ? chalk.green('●') : chalk.gray('○');
        const lastTriggered = webhook.lastTriggeredAt
          ? new Date(webhook.lastTriggeredAt).toLocaleString()
          : 'Never';

        console.log(`${statusIcon} ${chalk.bold(webhook.name)}`);
        console.log(chalk.gray(`  ID:          ${webhook.id}`));
        console.log(chalk.gray(`  Job:         ${job?.name || 'Unknown'} (${webhook.jobId})`));
        console.log(chalk.gray(`  URL:         /webhook/${webhook.urlPath}`));
        console.log(chalk.gray(`  Triggers:    ${webhook.triggerCount}`));
        console.log(chalk.gray(`  Last:        ${lastTriggered}`));
        console.log(chalk.gray(`  Has Secret:  ${webhook.secret ? 'Yes' : 'No'}`));
        console.log();
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to list webhooks:'), error);
      process.exit(1);
    }
  });

webhook
  .command('remove <webhook-id>')
  .description('Remove a webhook')
  .action((webhookId) => {
    try {
      const engine = getScheduler();

      const webhook = engine.getWebhook(webhookId);
      if (!webhook) {
        console.error(chalk.red(`❌ Webhook not found: ${webhookId}`));
        engine.close();
        process.exit(1);
      }

      const deleted = engine.deleteWebhook(webhookId);
      if (deleted) {
        console.log(chalk.green(`✅ Webhook removed: ${webhook.name}`));
      } else {
        console.error(chalk.red(`❌ Failed to remove webhook`));
        process.exit(1);
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to remove webhook:'), error);
      process.exit(1);
    }
  });

webhook
  .command('logs <webhook-id>')
  .description('View webhook request logs')
  .option('--limit <n>', 'Number of logs to show', '20')
  .action((webhookId, options) => {
    try {
      const limit = parseInt(options.limit, 10);

      const engine = getScheduler();

      const webhook = engine.getWebhook(webhookId);
      if (!webhook) {
        console.error(chalk.red(`❌ Webhook not found: ${webhookId}`));
        engine.close();
        process.exit(1);
      }

      const logs = engine.getWebhookLogs(webhookId, limit);

      console.log(chalk.blue(`\n📜 Webhook Logs: ${webhook.name}\n`));

      if (logs.length === 0) {
        console.log(chalk.yellow('No logs yet'));
        engine.close();
        process.exit(0);
      }

      for (const log of logs) {
        const status = log.status === 'success'
          ? chalk.green('✓ success')
          : chalk.red('✗ failed');

        const date = new Date(log.triggeredAt);

        console.log(`${status}  ${chalk.gray(date.toLocaleString())}`);

        if (log.error) {
          console.log(chalk.red(`   Error: ${log.error}`));
        }

        if (log.payload) {
          try {
            const payload = JSON.parse(log.payload);
            console.log(chalk.gray(`   Payload: ${JSON.stringify(payload).substring(0, 100)}...`));
          } catch {
            // Ignore parse errors
          }
        }
        console.log();
      }

      console.log(chalk.gray(`Showing ${logs.length} logs`));
      console.log();

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to get logs:'), error);
      process.exit(1);
    }
  });

webhook
  .command('test <webhook-id>')
  .description('Test a webhook with a sample payload')
  .option('--payload <json>', 'JSON payload', '{}')
  .action((webhookId, options) => {
    try {
      const engine = getScheduler();

      const webhook = engine.getWebhook(webhookId);
      if (!webhook) {
        console.error(chalk.red(`❌ Webhook not found: ${webhookId}`));
        engine.close();
        process.exit(1);
      }

      let payload;
      try {
        payload = JSON.parse(options.payload);
      } catch {
        console.error(chalk.red('❌ Invalid JSON payload'));
        process.exit(1);
      }

      console.log(chalk.blue('🧪 Testing webhook...\n'));
      console.log(chalk.gray(`Webhook:  ${webhook.name}`));
      console.log(chalk.gray(`URL:      /webhook/${webhook.urlPath}`));
      console.log(chalk.gray(`Payload:  ${JSON.stringify(payload)}`));
      console.log();
      console.log(chalk.yellow('To test via curl:'));
      console.log(chalk.cyan(`  curl -X POST http://localhost:8080/webhook/${webhook.urlPath} \\`));
      console.log(chalk.cyan(`    -H "Content-Type: application/json" \\`));
      if (webhook.secret) {
        console.log(chalk.cyan(`    -H "X-Webhook-Signature: sha256=<signature>" \\`));
      }
      console.log(chalk.cyan(`    -d '${JSON.stringify(payload)}'`));
      console.log();

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to test webhook:'), error);
      process.exit(1);
    }
  });

// GitHub commands
const github = program.command('github').description('Manage GitHub integrations');

github
  .command('subscribe <repo>')
  .description('Subscribe to GitHub repository events (e.g., owner/repo)')
  .requiredOption('--events <events>', 'Comma-separated event types (e.g., "issues.opened,pull_request.merged")')
  .requiredOption('--message <text>', 'Message template with variables like ${title}, ${user.login}, ${url}')
  .option('--name <name>', 'Job name')
  .option('--agent <id>', 'Agent ID (default: "main")')
  .option('--channel <channel>', 'Target channel (optional)')
  .option('--deliver', 'Deliver agent response back to the channel', false)
  .option('--reply-to <target>', 'Delivery target (e.g., Telegram chat ID)')
  .option('--gateway <url>', 'Gateway URL', defaultGatewayUrl)
  .action((repo, options) => {
    try {
      // Validate repo format (owner/repo)
      if (!repo.includes('/')) {
        console.error(chalk.red('❌ Repository must be in format: owner/repo'));
        process.exit(1);
      }

      // Parse events
      const events = options.events.split(',').map((e: string) => e.trim());

      const engine = getScheduler();

      // Create job first
      const jobName = options.name || `GitHub: ${repo}`;
      const job = engine.addJob({
        name: jobName,
        cron: '* * * * *', // Placeholder (not used for GitHub events)
        message: options.message,
        channel: options.channel,
        agent: options.agent || 'main',
        deliver: options.deliver,
        replyTo: options.replyTo,
        gatewayUrl: options.gateway,
        enabled: false, // Disable cron scheduling for GitHub jobs
      });

      // Create GitHub subscription
      const subscription = engine.createGitHubSubscription({
        jobId: job.id,
        repoFullName: repo,
        events,
        enabled: true,
      });

      console.log(chalk.green('✅ GitHub subscription created\n'));
      console.log(chalk.bold('Subscription Details:'));
      console.log(chalk.gray(`  ID:         ${subscription.id}`));
      console.log(chalk.gray(`  Repository: ${repo}`));
      console.log(chalk.gray(`  Events:     ${events.join(', ')}`));
      console.log(chalk.gray(`  Job:        ${job.name} (${job.id})`));
      console.log();
      console.log(chalk.yellow('📡 GitHub Webhook URL:'));
      console.log(chalk.cyan('  http://localhost:8080/github'));
      console.log();
      console.log(chalk.gray('Configure this URL in your GitHub repository settings:'));
      console.log(chalk.gray(`  https://github.com/${repo}/settings/hooks/new`));
      console.log(chalk.gray('  - Payload URL: http://localhost:8080/github'));
      console.log(chalk.gray('  - Content type: application/json'));
      console.log(chalk.gray(`  - Events: ${events.join(', ')}`));
      console.log();
      console.log(chalk.gray('💡 Message variables available:'));
      console.log(chalk.gray('  ${title}, ${number}, ${url}, ${user.login}, ${repo.name}'));

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to create subscription:'), error);
      process.exit(1);
    }
  });

github
  .command('list')
  .description('List all GitHub subscriptions')
  .action(() => {
    try {
      const engine = getScheduler();
      const subscriptions = engine.getAllGitHubSubscriptions();

      if (subscriptions.length === 0) {
        console.log(chalk.yellow('No GitHub subscriptions configured'));
        engine.close();
        process.exit(0);
      }

      console.log(chalk.blue(`\n🐙 GitHub Subscriptions (${subscriptions.length})\n`));

      for (const sub of subscriptions) {
        const job = engine.getJob(sub.jobId);
        const statusIcon = sub.enabled ? chalk.green('●') : chalk.gray('○');
        const lastTriggered = sub.lastTriggeredAt
          ? new Date(sub.lastTriggeredAt).toLocaleString()
          : 'Never';

        console.log(`${statusIcon} ${chalk.bold(sub.repoFullName)}`);
        console.log(chalk.gray(`  ID:        ${sub.id}`));
        console.log(chalk.gray(`  Job:       ${job?.name || 'Unknown'} (${sub.jobId})`));
        console.log(chalk.gray(`  Events:    ${sub.events.join(', ')}`));
        console.log(chalk.gray(`  Triggers:  ${sub.triggerCount}`));
        console.log(chalk.gray(`  Last:      ${lastTriggered}`));
        console.log();
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to list subscriptions:'), error);
      process.exit(1);
    }
  });

github
  .command('unsubscribe <subscription-id>')
  .description('Remove a GitHub subscription')
  .action((subscriptionId) => {
    try {
      const engine = getScheduler();

      const subscription = engine.getGitHubSubscription(subscriptionId);
      if (!subscription) {
        console.error(chalk.red(`❌ Subscription not found: ${subscriptionId}`));
        engine.close();
        process.exit(1);
      }

      const deleted = engine.deleteGitHubSubscription(subscriptionId);
      if (deleted) {
        console.log(chalk.green(`✅ Unsubscribed from: ${subscription.repoFullName}`));
      } else {
        console.error(chalk.red(`❌ Failed to remove subscription`));
        process.exit(1);
      }

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to remove subscription:'), error);
      process.exit(1);
    }
  });

github
  .command('test <subscription-id>')
  .description('Test a GitHub subscription with sample payload')
  .action((subscriptionId) => {
    try {
      const engine = getScheduler();

      const subscription = engine.getGitHubSubscription(subscriptionId);
      if (!subscription) {
        console.error(chalk.red(`❌ Subscription not found: ${subscriptionId}`));
        engine.close();
        process.exit(1);
      }

      const job = engine.getJob(subscription.jobId);

      console.log(chalk.blue('🧪 Testing GitHub subscription...\n'));
      console.log(chalk.gray(`Repository: ${subscription.repoFullName}`));
      console.log(chalk.gray(`Events:     ${subscription.events.join(', ')}`));
      console.log(chalk.gray(`Job:        ${job?.name || 'Unknown'}`));
      console.log();
      console.log(chalk.yellow('📡 GitHub Webhook URL:'));
      console.log(chalk.cyan('  http://localhost:8080/github'));
      console.log();
      console.log(chalk.gray('Configure this URL in GitHub:'));
      console.log(chalk.cyan(`  https://github.com/${subscription.repoFullName}/settings/hooks/new`));
      console.log();
      console.log(chalk.gray('Example curl command (simulate GitHub webhook):'));
      console.log(chalk.cyan('  curl -X POST http://localhost:8080/github \\'));
      console.log(chalk.cyan('    -H "Content-Type: application/json" \\'));
      console.log(chalk.cyan('    -H "X-GitHub-Event: issues" \\'));
      console.log(chalk.cyan('    -d \'{"action":"opened","issue":{"number":1,"title":"Test Issue","html_url":"https://github.com/test/repo/issues/1"},"repository":{"name":"repo","full_name":"' + subscription.repoFullName + '","html_url":"https://github.com/' + subscription.repoFullName + '"},"sender":{"login":"testuser","html_url":"https://github.com/testuser"}}\''));
      console.log();

      engine.close();
      process.exit(0);
    } catch (error) {
      console.error(chalk.red('❌ Failed to test subscription:'), error);
      process.exit(1);
    }
  });

program.parse();
