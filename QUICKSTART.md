# ClawPulse - Quick Start Guide

Get ClawPulse running in 5 minutes! 🚀

## Prerequisites

- Node.js 22+ installed
- OpenClaw Gateway running on your system
- OpenClaw CLI installed (`openclaw` command available)

## Installation

### Option 1: From npm (when published)
```bash
npm install -g clawpulse
```

### Option 2: From source
```bash
git clone https://github.com/abakermi/clawpulse.git
cd clawpulse
npm install
npm run build
npm link  # Makes 'clawpulse' command available globally
```

## Quick Start

### Step 1: Initialize

```bash
clawpulse init
```

This creates `~/.clawpulse/` with your database.

### Step 2: Add Your First Job

```bash
# Simple job (logs only)
clawpulse add \
  --cron "*/5 * * * *" \
  --message "What's the time?" \
  --name "time-check" \
  --agent main
```

### Step 3: Start the Scheduler

```bash
clawpulse daemon
```

You should see:
```
🦞 Starting ClawPulse Scheduler...
✅ OpenClaw CLI found
📋 Loaded 1 enabled jobs
⏰ Scheduled job: time-check (*/5 * * * *)
✅ ClawPulse Scheduler started
```

Every 5 minutes, the job will execute and you'll see responses in the OpenClaw Gateway logs.

### Step 4: View Your Jobs

```bash
clawpulse list
```

---

## Common Examples

### 1. Daily Morning Briefing to WhatsApp

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Good morning! What's on my agenda today?" \
  --name "morning-briefing" \
  --agent main \
  --channel whatsapp \
  --deliver
```

**Result**: Every day at 9 AM, you'll receive a WhatsApp message with your agenda!

### 2. Hourly Status Update to Telegram

```bash
# First, get your Telegram chat ID from @userinfobot
clawpulse add \
  --cron "0 * * * *" \
  --message "Hourly system status check" \
  --name "status-telegram" \
  --agent main \
  --channel telegram \
  --deliver \
  --reply-to YOUR_CHAT_ID
```

**Result**: Every hour, you'll receive a Telegram message with the status!

### 3. Weekly Report every Monday

```bash
clawpulse add \
  --cron "0 10 * * 1" \
  --message "Generate weekly activity report from last 7 days" \
  --name "weekly-report" \
  --agent main \
  --channel whatsapp \
  --deliver
```

**Result**: Every Monday at 10 AM, get your weekly report!

### 4. Every 15 Minutes Health Check (Logs Only)

```bash
clawpulse add \
  --cron "*/15 * * * *" \
  --message "System health check" \
  --name "health-check" \
  --agent main
  # Note: No --channel or --deliver = responses only in logs
```

**Result**: Agent responds every 15 minutes, visible in gateway logs.

---

## Understanding Cron Expressions

Cron format: `minute hour day month weekday`

### Common Patterns

```bash
# Every minute
*/1 * * * *

# Every 5 minutes
*/5 * * * *

# Every hour
0 * * * *

# Every day at 9 AM
0 9 * * *

# Every day at 9 AM and 5 PM
0 9,17 * * *

# Every weekday at 9 AM
0 9 * * 1-5

# Every Monday at 10 AM
0 10 * * 1

# Every Sunday at midnight
0 0 * * 0

# First day of every month at 9 AM
0 9 1 * *
```

**Need help?** Use [crontab.guru](https://crontab.guru) to build and test expressions!

---

## Channel Delivery

### WhatsApp (Easiest)

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Morning update" \
  --agent main \
  --channel whatsapp \
  --deliver
  # No --reply-to needed - uses your personal WhatsApp chat
```

### Telegram (Requires Chat ID)

```bash
# 1. Get chat ID from @userinfobot on Telegram
# 2. Use it with --reply-to
clawpulse add \
  --cron "0 9 * * *" \
  --message "Morning update" \
  --agent main \
  --channel telegram \
  --deliver \
  --reply-to 123456789
```

### Slack (Requires Channel)

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Morning update" \
  --agent main \
  --channel slack \
  --deliver \
  --reply-to "#general"
```

### Logs Only (No Delivery)

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Morning update" \
  --agent main
  # Omit --channel and --deliver flags
  # Response only appears in OpenClaw Gateway logs
```

---

## CLI Commands

### Add a Job
```bash
clawpulse add --cron "0 9 * * *" --message "Morning briefing" --agent main
```

### List All Jobs
```bash
clawpulse list
```

Output:
```
📋 Found 2 jobs:

morning-briefing (1770547841976-d382qjv)
  Status: ✓ enabled
  Cron: */1 * * * *
  Message: Good morning! What's on the agenda today?
  Channel: whatsapp
  Agent: main
  Deliver: yes
  Runs: 5 success, 0 failed
  Last run: 2/8/2026, 10:48:35 AM
  Next run: 2/8/2026, 10:49:00 AM
```

### Show Status
```bash
clawpulse status
```

Output:
```
📊 ClawPulse Status

Total jobs: 2
Enabled jobs: 2
Running jobs: 2
Total runs: 10
Successful runs: 10
Failed runs: 0
Last run: 2/8/2026, 10:48:35 AM
Next run: 2/8/2026, 10:49:00 AM
```

### Remove a Job
```bash
clawpulse remove 1770547841976-d382qjv
```

### Manually Trigger a Job
```bash
clawpulse trigger 1770547841976-d382qjv
```

---

## Troubleshooting

### 1. Jobs not firing?

Make sure the daemon is running:
```bash
# In one terminal
clawpulse daemon

# In another terminal
clawpulse status
```

### 2. "OpenClaw CLI not found"?

Check OpenClaw is installed:
```bash
which openclaw
openclaw --version
```

If not installed, install OpenClaw first.

### 3. Telegram delivery fails?

Error: `Delivering to Telegram requires target <chatId>`

**Solution**: Add `--reply-to` with your Telegram chat ID:
```bash
# Get chat ID from @userinfobot
clawpulse add ... --channel telegram --deliver --reply-to 123456789
```

### 4. Database errors?

Reset the database:
```bash
rm ~/.clawpulse/data.db*
clawpulse init
```

### 5. "Command hangs after adding job"?

This was a bug in earlier versions. Make sure you have the latest build:
```bash
cd clawpulse
npm run build
```

---

## Advanced Usage

### Custom Agent

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Analyze yesterday's metrics" \
  --agent analytics  # Use 'analytics' agent instead of 'main'
  --channel slack \
  --deliver \
  --reply-to "#metrics"
```

### Target Specific Session

```bash
clawpulse add \
  --cron "0 9 * * *" \
  --message "Continue our discussion about project X" \
  --session-id abc123  # Resume specific conversation
  --channel whatsapp \
  --deliver
```

### Custom Timezone

```bash
export TZ=America/New_York
clawpulse daemon
```

---

## Real-World Use Cases

### Personal Assistant
```bash
# Morning briefing
clawpulse add --cron "0 8 * * 1-5" --message "Good morning! Summarize my calendar and top 3 priorities" --agent main --channel whatsapp --deliver

# Evening wrap-up
clawpulse add --cron "0 18 * * 1-5" --message "Summarize what I accomplished today" --agent main --channel whatsapp --deliver

# Weekend planning
clawpulse add --cron "0 9 * * 6" --message "What's on my calendar for next week?" --agent main --channel whatsapp --deliver
```

### Team Notifications
```bash
# Daily standup reminder
clawpulse add --cron "0 9 * * 1-5" --message "Daily standup in 30 minutes! Prepare your updates" --agent main --channel slack --deliver --reply-to "#team"

# Weekly retrospective
clawpulse add --cron "0 15 * * 5" --message "Weekly retro in 1 hour! Review the sprint board" --agent main --channel slack --deliver --reply-to "#team"
```

### Monitoring & Alerts
```bash
# Health checks
clawpulse add --cron "*/15 * * * *" --message "Check system health and alert if issues" --agent monitoring --channel telegram --deliver --reply-to 123456789

# Daily metrics
clawpulse add --cron "0 10 * * *" --message "Generate yesterday's metrics report" --agent analytics --channel slack --deliver --reply-to "#metrics"
```

---

## What's Next?

1. **Check the full README** for all options: [README.md](./README.md)
2. **Join the community**: OpenClaw Discord `#extensions` channel
3. **Report issues**: GitHub Issues (when repo is public)
4. **Contribute**: See [CONTRIBUTING.md](./CONTRIBUTING.md)

---

**You're all set!** ClawPulse is now scheduling your jobs reliably. 🦞⚡
