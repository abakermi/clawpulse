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
  .description('Start the ClawPulse scheduler daemon')
  .action(async () => {
    try {
      const engine = getScheduler();
      await engine.start();

      // Handle graceful shutdown
      process.on('SIGINT', async () => {
        console.log('\n🛑 Shutting down...');
        await engine.stop();
        process.exit(0);
      });

      process.on('SIGTERM', async () => {
        console.log('\n🛑 Shutting down...');
        await engine.stop();
        process.exit(0);
      });
    } catch (error) {
      console.error(chalk.red('❌ Failed to start scheduler:'), error);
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

program.parse();
