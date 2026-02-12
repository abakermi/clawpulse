/**
 * GitHub Integration Tests
 */

import { describe, it, expect } from 'vitest';
import { GitHubWebhookParser } from './github.js';

describe('GitHubWebhookParser', () => {
  describe('parsePayload', () => {
    it('should parse issues.opened event', () => {
      const payload = {
        action: 'opened',
        issue: {
          number: 123,
          title: 'Bug in feature X',
          html_url: 'https://github.com/owner/repo/issues/123',
          body: 'Description of the bug',
          state: 'open',
        },
        repository: {
          name: 'repo',
          full_name: 'owner/repo',
          html_url: 'https://github.com/owner/repo',
          owner: {
            login: 'owner',
          },
        },
        sender: {
          login: 'contributor',
          html_url: 'https://github.com/contributor',
        },
      };

      const result = GitHubWebhookParser.parsePayload('issues', payload);

      expect(result.eventType).toBe('issues');
      expect(result.action).toBe('opened');
      expect(result.repository.fullName).toBe('owner/repo');
      expect(result.sender.login).toBe('contributor');
      expect(result.issue?.number).toBe(123);
      expect(result.issue?.title).toBe('Bug in feature X');
      expect(result.issue?.url).toBe('https://github.com/owner/repo/issues/123');
    });

    it('should parse pull_request.merged event', () => {
      const payload = {
        action: 'closed',
        pull_request: {
          number: 456,
          title: 'Add new feature',
          html_url: 'https://github.com/owner/repo/pull/456',
          state: 'closed',
          merged: true,
        },
        repository: {
          name: 'repo',
          full_name: 'owner/repo',
          html_url: 'https://github.com/owner/repo',
          owner: {
            login: 'owner',
          },
        },
        sender: {
          login: 'maintainer',
          html_url: 'https://github.com/maintainer',
        },
      };

      const result = GitHubWebhookParser.parsePayload('pull_request', payload);

      expect(result.eventType).toBe('pull_request');
      expect(result.pullRequest?.number).toBe(456);
      expect(result.pullRequest?.merged).toBe(true);
    });

    it('should parse release.published event', () => {
      const payload = {
        action: 'published',
        release: {
          tag_name: 'v1.0.0',
          name: 'Version 1.0.0',
          html_url: 'https://github.com/owner/repo/releases/tag/v1.0.0',
          body: 'Release notes',
        },
        repository: {
          name: 'repo',
          full_name: 'owner/repo',
          html_url: 'https://github.com/owner/repo',
          owner: {
            login: 'owner',
          },
        },
        sender: {
          login: 'releaser',
          html_url: 'https://github.com/releaser',
        },
      };

      const result = GitHubWebhookParser.parsePayload('release', payload);

      expect(result.eventType).toBe('release');
      expect(result.release?.tagName).toBe('v1.0.0');
      expect(result.release?.name).toBe('Version 1.0.0');
    });

    it('should parse push event', () => {
      const payload = {
        ref: 'refs/heads/main',
        commits: [
          {
            message: 'Fix bug',
            author: { name: 'dev1' },
            url: 'https://github.com/owner/repo/commit/abc123',
          },
          {
            message: 'Add feature',
            author: { name: 'dev2' },
            url: 'https://github.com/owner/repo/commit/def456',
          },
        ],
        repository: {
          name: 'repo',
          full_name: 'owner/repo',
          html_url: 'https://github.com/owner/repo',
          owner: {
            login: 'owner',
          },
        },
        sender: {
          login: 'pusher',
          html_url: 'https://github.com/pusher',
        },
      };

      const result = GitHubWebhookParser.parsePayload('push', payload);

      expect(result.eventType).toBe('push');
      expect(result.ref).toBe('refs/heads/main');
      expect(result.commits).toHaveLength(2);
      expect(result.commits?.[0].message).toBe('Fix bug');
    });
  });

  describe('getEventName', () => {
    it('should return human-readable event names', () => {
      expect(GitHubWebhookParser.getEventName('issues', 'opened')).toBe('Issue Opened');
      expect(GitHubWebhookParser.getEventName('pull_request', 'merged')).toBe('Pull Request Merged');
      expect(GitHubWebhookParser.getEventName('star', 'created')).toBe('Repository Starred');
      expect(GitHubWebhookParser.getEventName('push')).toBe('Push to Repository');
    });
  });

  describe('matchesSubscription', () => {
    it('should match exact event', () => {
      const subscribedEvents = ['issues.opened', 'pull_request.merged'];

      expect(GitHubWebhookParser.matchesSubscription('issues', 'opened', subscribedEvents)).toBe(true);
      expect(GitHubWebhookParser.matchesSubscription('issues', 'closed', subscribedEvents)).toBe(false);
    });

    it('should match wildcard event', () => {
      const subscribedEvents = ['issues.*'];

      expect(GitHubWebhookParser.matchesSubscription('issues', 'opened', subscribedEvents)).toBe(true);
      expect(GitHubWebhookParser.matchesSubscription('issues', 'closed', subscribedEvents)).toBe(true);
      expect(GitHubWebhookParser.matchesSubscription('pull_request', 'opened', subscribedEvents)).toBe(false);
    });

    it('should match event type only', () => {
      const subscribedEvents = ['issues'];

      expect(GitHubWebhookParser.matchesSubscription('issues', 'opened', subscribedEvents)).toBe(true);
      expect(GitHubWebhookParser.matchesSubscription('issues', 'closed', subscribedEvents)).toBe(true);
    });
  });

  describe('parseRepoFullName', () => {
    it('should parse repository full name', () => {
      const result = GitHubWebhookParser.parseRepoFullName('owner/repo');

      expect(result.owner).toBe('owner');
      expect(result.repo).toBe('repo');
    });

    it('should handle invalid format', () => {
      const result = GitHubWebhookParser.parseRepoFullName('invalid');

      expect(result.owner).toBe('invalid');
      expect(result.repo).toBe('');
    });
  });

  describe('validateSignature', () => {
    it('should validate correct GitHub signature', () => {
      const payload = JSON.stringify({ test: 'data' });
      const secret = 'my-secret';

      // GitHub uses sha256=<hex>
      const crypto = require('node:crypto');
      const hmac = crypto.createHmac('sha256', secret);
      hmac.update(payload);
      const signature = `sha256=${hmac.digest('hex')}`;

      const isValid = GitHubWebhookParser.validateSignature(payload, signature, secret);
      expect(isValid).toBe(true);
    });

    it('should reject invalid signature', () => {
      const payload = JSON.stringify({ test: 'data' });
      const secret = 'my-secret';
      const wrongSignature = 'sha256=invalid';

      const isValid = GitHubWebhookParser.validateSignature(payload, wrongSignature, secret);
      expect(isValid).toBe(false);
    });
  });
});
