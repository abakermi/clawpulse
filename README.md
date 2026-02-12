# ClawPulse 🦞⚡

> **Reliable cron scheduler for OpenClaw** - Fix broken scheduling and build truly proactive AI agents

[![npm version](https://img.shields.io/npm/v/clawpulse)](https://www.npmjs.com/package/clawpulse)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/clawpulse.svg)](https://nodejs.org)

## The Problem

OpenClaw's built-in cron scheduler has critical issues (10+ bugs in the past month):
- Jobs never fire despite scheduler reporting 'started'
- `schedule.kind: 'every'` without anchorMs never triggers
- Timer re-arms but runDueJobs finds nothing
- Scheduler lane wedges for hours

**Result**: Users cannot build proactive agents. No reminders, no monitoring, no automation.

## The Solution

ClawPulse is a lightweight, reliable event orchestrator that integrates seamlessly with OpenClaw:

- ✅ **Rock-solid scheduling** - Uses battle-tested Croner library
- 🐙 **GitHub integration** - Get notified on issues, PRs, releases, stars, and more
- 🌐 **HTTP webhooks** - Trigger jobs via external services (CI/CD, custom apps)
- 🎨 **Message templates** - Dynamic variables like ${title}, ${user.login}, ${url}
- 📱 **Multi-channel delivery** - WhatsApp, Telegram, Slack, Discord, etc.
- 🎯 **Agent targeting** - Route to specific agents or sessions
- 📊 **Execution history** - Track what fired, when, and results
- 🔒 **Security** - HMAC signature validation for webhooks
- 🔧 **Simple CLI** - Add jobs in seconds
- 💾 **SQLite persistence** - Jobs survive restarts

## Quick Start

### 1. Install

```bash
npm install -g clawpulse
```

### 2. Initialize

```bash
clawpulse init
```

### 3. Add your first job

```bash
# Send to WhatsApp every day at 9 AM
clawpulse add \
  --cron "0 9 * * *" \
  --message "Good morning! What's on the agenda today?" \
  --agent main \
  --channel whatsapp \
  --deliver

# Send to Telegram every hour
clawpulse add \
  --cron "0 * * * *" \
  --message "Hourly status update" \
  --agent main \
  --channel telegram \
  --deliver \
  --reply-to YOUR_CHAT_ID
```

### 4. Start the scheduler

```bash
# Start scheduler + webhook server (default: localhost:8080)
clawpulse daemon

# Custom port and host
clawpulse daemon --port 3000 --host 0.0.0.0
```

## CLI Commands

### Job Management

```bash
# Add a scheduled job
clawpulse add --cron "0 9 * * *" --message "Morning briefing" --agent main

# List all jobs
clawpulse list

# Show scheduler status
clawpulse status

# Update a job
clawpulse update <job-id> --message "Updated message" --cron "0 10 * * *"

# Enable/disable jobs
clawpulse enable <job-id>
clawpulse disable <job-id>

# View execution history
clawpulse logs <job-id> --limit 20

# Remove a job
clawpulse remove <job-id>

# Manually trigger a job
clawpulse trigger <job-id>
```

### Webhook Management

```bash
# Create a webhook for a job
clawpulse webhook create <job-id> --name "My Webhook" --secret "optional-secret"

# List all webhooks
clawpulse webhook list

# View webhook request logs
clawpulse webhook logs <webhook-id> --limit 20

# Test webhook (shows curl command)
clawpulse webhook test <webhook-id> --payload '{"event":"test"}'

# Remove a webhook
clawpulse webhook remove <webhook-id>
```

### GitHub Management

```bash
# Subscribe to GitHub repository events
clawpulse github subscribe owner/repo \
  --events "issues.opened,pull_request.merged" \
  --message "🚀 ${user.login} ${event.action} ${title} - ${url}"

# List all GitHub subscriptions
clawpulse github list

# Unsubscribe from repository
clawpulse github unsubscribe <subscription-id>

# Test subscription (shows webhook setup)
clawpulse github test <subscription-id>
```

## Options

### --cron
Cron expression for scheduling. Examples:
- `"*/5 * * * *"` - Every 5 minutes
- `"0 9 * * *"` - Every day at 9 AM
- `"0 0 * * 0"` - Every Sunday at midnight
- `"0 9 * * 1-5"` - Every weekday at 9 AM

Use [crontab.guru](https://crontab.guru) to create expressions.

### --channel
Delivery channel (optional):
- `whatsapp` - WhatsApp (default personal chat)
- `telegram` - Telegram (requires --reply-to)
- `slack` - Slack
- `discord` - Discord
- `signal` - Signal
- And more...

### --agent
OpenClaw agent ID (default: `main`)

### --deliver
Send the agent's response back to the channel. Without this flag, responses only appear in gateway logs.

### --reply-to
Target for delivery (required for Telegram):
- Telegram: Chat ID (e.g., `123456789`)
- Slack: Channel name (e.g., `#general`)
- Discord: Channel ID

### --session-id
Target specific session instead of agent

### --to
Target phone number in E.164 format (alternative to --agent)

## Examples

### Daily morning briefing to WhatsApp
```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Good morning! Summarize my calendar and top emails" \
  --name "morning-briefing" \
  --agent main \
  --channel whatsapp \
  --deliver
```

### Hourly status check to Telegram
```bash
clawpulse add \
  --cron "0 * * * *" \
  --message "System status check" \
  --name "status-check" \
  --agent main \
  --channel telegram \
  --deliver \
  --reply-to 5661599285
```

### Weekly report every Monday at 10 AM
```bash
clawpulse add \
  --cron "0 10 * * 1" \
  --message "Generate weekly activity report" \
  --name "weekly-report" \
  --agent main \
  --channel slack \
  --deliver \
  --reply-to "#reports"
```

### Every 5 minutes health check (logs only)
```bash
clawpulse add \
  --cron "*/5 * * * *" \
  --message "Health check ping" \
  --name "health-check" \
  --agent main
  # Note: No --deliver flag - responses only in logs
```

## HTTP Webhooks

Trigger jobs via HTTP POST requests from external services (GitHub, custom apps, etc.):

### Create a Webhook

```bash
# Create webhook for a job
clawpulse webhook create <job-id> --name "GitHub Webhook" --secret "my-secret-key"

# Output shows webhook URL:
# http://localhost:8080/webhook/abc123-xyz789
```

### Trigger via HTTP

```bash
# Without signature (no secret)
curl -X POST http://localhost:8080/webhook/abc123-xyz789 \
  -H "Content-Type: application/json" \
  -d '{"event":"deployment","status":"success"}'

# With HMAC signature (if secret is set)
curl -X POST http://localhost:8080/webhook/abc123-xyz789 \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Signature: sha256=<hmac-sha256-signature>" \
  -d '{"event":"deployment","status":"success"}'
```

### Security

- **Optional HMAC-SHA256 signatures** - Validate requests with `--secret` flag
- **Enable/disable webhooks** - Control access without deleting
- **Request logging** - Track all webhook requests and responses
- **Rate limiting** - Prevent abuse

### Use Cases

- **CI/CD pipelines** - Notify on deployments
- **GitHub webhooks** - Alert on issues, PRs, releases
- **Custom integrations** - Connect any HTTP-capable service
- **Monitoring alerts** - Receive notifications from uptime monitors

## GitHub Integration

Get notified in your favorite channels when events happen on your GitHub repositories.

### Subscribe to Repository

```bash
clawpulse github subscribe microsoft/vscode \
  --events "issues.opened,pull_request.merged,release.published" \
  --message "📢 ${user.login} ${event.action}: ${title} - ${url}" \
  --agent main \
  --channel telegram \
  --deliver \
  --reply-to YOUR_CHAT_ID
```

### Supported Events

- **Issues**: `issues.opened`, `issues.closed`, `issues.reopened`
- **Pull Requests**: `pull_request.opened`, `pull_request.closed`, `pull_request.merged`
- **Releases**: `release.published`, `release.created`
- **Stars**: `star.created` (repository starred)
- **Forks**: `fork` (repository forked)
- **Push**: `push` (commits pushed to branches)

### Message Template Variables

Use variables in your message templates to include dynamic data:

```bash
# Issue variables
${title}              # Issue title
${number}             # Issue number
${url}                # Issue URL
${issue.state}        # open/closed
${issue.body}         # Issue description

# Pull Request variables
${pr.title}           # PR title
${pr.number}          # PR number
${pr.url}             # PR URL
${pr.merged}          # true/false
${pr.state}           # open/closed

# Release variables
${release.name}       # Release name
${release.tag_name}   # Version tag
${release.url}        # Release URL

# Common variables
${user.login}         # GitHub username
${repo.name}          # Repository name
${repo.full_name}     # owner/repo
${event.type}         # Event type
${event.action}       # Event action
```

### Setup GitHub Webhook

After subscribing, configure the webhook in your GitHub repository:

1. Go to `https://github.com/owner/repo/settings/hooks/new`
2. Set **Payload URL**: `http://your-server:8080/github`
3. Set **Content type**: `application/json`
4. Select events you subscribed to
5. Click "Add webhook"

For local development, use tools like [ngrok](https://ngrok.com/) to expose your local server.

### Examples

#### Issue Notifications
```bash
clawpulse github subscribe your/repo \
  --events "issues.opened" \
  --message "🐛 New issue #${number}: ${title} by @${user.login}" \
  --agent main \
  --channel slack \
  --deliver \
  --reply-to "#bugs"
```

#### Pull Request Alerts
```bash
clawpulse github subscribe your/repo \
  --events "pull_request.opened,pull_request.merged" \
  --message "🔀 ${user.login} ${event.action} PR #${pr.number}: ${pr.title} - ${pr.url}" \
  --agent main \
  --channel telegram \
  --deliver
```

#### Release Notifications
```bash
clawpulse github subscribe microsoft/vscode \
  --events "release.published" \
  --message "🚀 New VSCode release: ${release.name} (${release.tag_name}) - ${release.url}" \
  --agent main \
  --channel whatsapp \
  --deliver
```

#### Star Notifications
```bash
clawpulse github subscribe your/repo \
  --events "star.created" \
  --message "⭐ ${user.login} starred ${repo.full_name}!" \
  --agent main \
  --channel discord \
  --deliver
```

## How It Works

### Time-Based Triggers (Cron)

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│  ClawPulse   │       │   OpenClaw   │       │   Channels   │
│   Scheduler  │──────▶│   CLI Agent  │──────▶│   (Output)   │
└──────────────┘       └──────────────┘       └──────────────┘
       │                       │                       │
  Cron Jobs               Process Msg            WhatsApp
  SQLite DB               Generate Reply         Telegram
  Job History            Gateway Auth            Slack, etc.
```

### Event-Based Triggers (Webhooks)

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│   External   │       │  ClawPulse   │       │   OpenClaw   │
│   Service    │──────▶│   Webhook    │──────▶│   CLI Agent  │
└──────────────┘       └──────────────┘       └──────────────┘
       │                       │                       │
  GitHub/API          HTTP Server            Process Message
  POST Request        Validate Sig           Trigger Job
  JSON Payload        Log Request            Send Response
```

1. **ClawPulse** stores jobs in SQLite and triggers them on schedule or via webhook
2. **OpenClaw CLI** receives the message and sends it to your agent
3. **Channels** (optional) deliver the agent's response to WhatsApp/Telegram/etc.

## Architecture

- **Language**: TypeScript
- **Runtime**: Node.js 22+
- **Scheduler**: [Croner](https://github.com/hexagon/croner) (battle-tested, 99.9%+ reliability)
- **Database**: SQLite with WAL mode
- **Integration**: OpenClaw CLI (handles authentication automatically)

## Configuration

ClawPulse stores data in `~/.clawpulse/`:
- `data.db` - SQLite database (jobs and execution history)
- `data.db-wal` - Write-ahead log
- `data.db-shm` - Shared memory

### Environment Variables

```bash
# Gateway URL (default: ws://localhost:18789)
export OPENCLAW_GATEWAY_URL=ws://localhost:18789

# Database path (default: ~/.clawpulse/data.db)
export CLAWPULSE_DB=/custom/path/data.db

# Timezone (default: system timezone)
export TZ=America/New_York
```

## Development

```bash
# Clone repository
git clone https://github.com/abakermi/clawpulse.git
cd clawpulse

# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Run in dev mode
npm run dev -- daemon

# Test specific command
npm run dev -- add --cron "*/1 * * * *" --message "Test" --agent main
```

## Troubleshooting

### Jobs not firing?

Check that the daemon is running:
```bash
clawpulse status
```

### Telegram delivery failing?

Make sure you provide a chat ID:
```bash
# Get your Telegram chat ID from @userinfobot
clawpulse add --channel telegram --deliver --reply-to YOUR_CHAT_ID ...
```

### Database errors?

Reset the database:
```bash
rm ~/.clawpulse/data.db*
clawpulse init
```

## Roadmap

### ✅ Phase 1: MVP (Complete)
- [x] Reliable cron scheduling with Croner
- [x] SQLite persistence
- [x] OpenClaw CLI integration
- [x] Multi-channel delivery (WhatsApp, Telegram, etc.)
- [x] Job management (add/list/remove/update/enable/disable/logs)
- [x] Execution history
- [x] Input validation with helpful error messages
- [x] Unit tests (83 tests passing)
- [x] HTTP webhook receiver with HMAC signature validation
- [x] Webhook management CLI commands
- [x] Request logging and history
- [x] GitHub event integration (issues, PRs, stars, releases, push, fork)
- [x] Message template engine with dynamic variables

### 📋 Phase 2: Event Integration (In Progress)
- [ ] RSS feed monitoring
- [ ] Event chains (when A completes, trigger B)
- [ ] Conditional workflows
- [ ] Custom webhook triggers

### 📋 Phase 3: Advanced Features (Future)
- [ ] Web dashboard (Next.js UI)
- [ ] PostgreSQL support for cloud deployment
- [ ] Event marketplace
- [ ] Visual workflow builder

## Contributing

We welcome contributions! See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

## License

MIT License - see [LICENSE](./LICENSE)

Copyright (c) 2026 Abdelhak Akermi

## Support

- **Issues**: [GitHub Issues](https://github.com/abakermi/clawpulse/issues)
- **Discussions**: [GitHub Discussions](https://github.com/abakermi/clawpulse/discussions)
- **OpenClaw Discord**: `#extensions` channel

---

**Built with ❤️ for the OpenClaw community** 🦞

**Status**: Alpha - Working and tested with OpenClaw Gateway
