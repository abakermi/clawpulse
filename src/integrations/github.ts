/**
 * GitHub Webhook Integration
 */

export interface GitHubEventData {
  eventType: string;
  action?: string;
  repository: {
    name: string;
    fullName: string;
    url: string;
    owner: string;
  };
  sender: {
    login: string;
    url: string;
  };
  // Event-specific data
  issue?: {
    number: number;
    title: string;
    url: string;
    body?: string;
    state?: string;
  };
  pullRequest?: {
    number: number;
    title: string;
    url: string;
    body?: string;
    state?: string;
    merged?: boolean;
  };
  release?: {
    tagName: string;
    name: string;
    url: string;
    body?: string;
  };
  commits?: Array<{
    message: string;
    author: string;
    url: string;
  }>;
  ref?: string; // For push events (branch/tag name)
}

export interface GitHubWebhookPayload {
  action?: string;
  repository?: {
    name: string;
    full_name: string;
    html_url: string;
    owner: {
      login: string;
    };
  };
  sender?: {
    login: string;
    html_url: string;
  };
  issue?: {
    number: number;
    title: string;
    html_url: string;
    body?: string;
    state?: string;
  };
  pull_request?: {
    number: number;
    title: string;
    html_url: string;
    body?: string;
    state?: string;
    merged?: boolean;
  };
  release?: {
    tag_name: string;
    name: string;
    html_url: string;
    body?: string;
  };
  commits?: Array<{
    message: string;
    author: {
      name: string;
    };
    url: string;
  }>;
  ref?: string;
}

export class GitHubWebhookParser {
  /**
   * Parse GitHub webhook payload and extract relevant data
   */
  static parsePayload(eventType: string, payload: GitHubWebhookPayload): GitHubEventData {
    const data: GitHubEventData = {
      eventType,
      action: payload.action,
      repository: {
        name: payload.repository?.name || '',
        fullName: payload.repository?.full_name || '',
        url: payload.repository?.html_url || '',
        owner: payload.repository?.owner?.login || '',
      },
      sender: {
        login: payload.sender?.login || '',
        url: payload.sender?.html_url || '',
      },
    };

    // Parse event-specific data
    if (payload.issue) {
      data.issue = {
        number: payload.issue.number,
        title: payload.issue.title,
        url: payload.issue.html_url,
        body: payload.issue.body,
        state: payload.issue.state,
      };
    }

    if (payload.pull_request) {
      data.pullRequest = {
        number: payload.pull_request.number,
        title: payload.pull_request.title,
        url: payload.pull_request.html_url,
        body: payload.pull_request.body,
        state: payload.pull_request.state,
        merged: payload.pull_request.merged,
      };
    }

    if (payload.release) {
      data.release = {
        tagName: payload.release.tag_name,
        name: payload.release.name,
        url: payload.release.html_url,
        body: payload.release.body,
      };
    }

    if (payload.commits) {
      data.commits = payload.commits.map((commit) => ({
        message: commit.message,
        author: commit.author.name,
        url: commit.url,
      }));
    }

    if (payload.ref) {
      data.ref = payload.ref;
    }

    return data;
  }

  /**
   * Validate GitHub webhook signature (X-Hub-Signature-256)
   */
  static validateSignature(payload: string, signature: string, secret: string): boolean {
    const crypto = require('node:crypto');

    try {
      const hmac = crypto.createHmac('sha256', secret);
      hmac.update(payload);
      const expectedSignature = `sha256=${hmac.digest('hex')}`;

      // Timing-safe comparison
      const sigBuffer = Buffer.from(signature);
      const expectedBuffer = Buffer.from(expectedSignature);

      if (sigBuffer.length !== expectedBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
    } catch (error) {
      console.error('GitHub signature validation error:', error);
      return false;
    }
  }

  /**
   * Get human-readable event name
   */
  static getEventName(eventType: string, action?: string): string {
    const eventMap: Record<string, string> = {
      'issues.opened': 'Issue Opened',
      'issues.closed': 'Issue Closed',
      'issues.reopened': 'Issue Reopened',
      'pull_request.opened': 'Pull Request Opened',
      'pull_request.closed': 'Pull Request Closed',
      'pull_request.merged': 'Pull Request Merged',
      'pull_request.reopened': 'Pull Request Reopened',
      'release.published': 'Release Published',
      'release.created': 'Release Created',
      'star.created': 'Repository Starred',
      'fork': 'Repository Forked',
      'push': 'Push to Repository',
      'create': 'Branch/Tag Created',
      'delete': 'Branch/Tag Deleted',
    };

    const key = action ? `${eventType}.${action}` : eventType;
    return eventMap[key] || `${eventType} ${action || ''}`.trim();
  }

  /**
   * Check if event matches subscription
   */
  static matchesSubscription(
    eventType: string,
    action: string | undefined,
    subscribedEvents: string[]
  ): boolean {
    // Check exact match (e.g., "issues.opened")
    const fullEvent = action ? `${eventType}.${action}` : eventType;
    if (subscribedEvents.includes(fullEvent)) {
      return true;
    }

    // Check wildcard match (e.g., "issues.*")
    const wildcardEvent = `${eventType}.*`;
    if (subscribedEvents.includes(wildcardEvent)) {
      return true;
    }

    // Check event type only (e.g., "issues")
    if (subscribedEvents.includes(eventType)) {
      return true;
    }

    return false;
  }

  /**
   * Extract repository owner and name from full name
   */
  static parseRepoFullName(fullName: string): { owner: string; repo: string } {
    const parts = fullName.split('/');
    return {
      owner: parts[0] || '',
      repo: parts[1] || '',
    };
  }
}
