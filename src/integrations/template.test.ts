/**
 * Template Engine Tests
 */

import { describe, it, expect } from 'vitest';
import { TemplateEngine } from './template.js';
import type { GitHubEventData } from './github.js';

describe('TemplateEngine', () => {
  describe('replace', () => {
    it('should replace simple variables', () => {
      const template = 'Hello ${name}!';
      const data = { name: 'World' };

      const result = TemplateEngine.replace(template, data);
      expect(result).toBe('Hello World!');
    });

    it('should replace nested variables', () => {
      const template = 'User: ${user.name}, Email: ${user.email}';
      const data = { user: { name: 'John', email: 'john@example.com' } };

      const result = TemplateEngine.replace(template, data);
      expect(result).toBe('User: John, Email: john@example.com');
    });

    it('should keep unmatched variables', () => {
      const template = 'Hello ${name}, you are ${age} years old';
      const data = { name: 'Alice' };

      const result = TemplateEngine.replace(template, data);
      expect(result).toBe('Hello Alice, you are ${age} years old');
    });

    it('should handle multiple occurrences', () => {
      const template = '${name} likes ${name}';
      const data = { name: 'Bob' };

      const result = TemplateEngine.replace(template, data);
      expect(result).toBe('Bob likes Bob');
    });

    it('should handle numbers and booleans', () => {
      const template = 'Count: ${count}, Active: ${active}';
      const data = { count: 42, active: true };

      const result = TemplateEngine.replace(template, data);
      expect(result).toBe('Count: 42, Active: true');
    });
  });

  describe('replaceGitHubVariables', () => {
    it('should replace GitHub issue variables', () => {
      const template = 'New issue #${number}: ${title} by ${user.login} - ${url}';
      const eventData: GitHubEventData = {
        eventType: 'issues',
        action: 'opened',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'contributor',
          url: 'https://github.com/contributor',
        },
        issue: {
          number: 123,
          title: 'Bug report',
          url: 'https://github.com/owner/repo/issues/123',
        },
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('New issue #123: Bug report by contributor - https://github.com/owner/repo/issues/123');
    });

    it('should replace pull request variables', () => {
      const template = 'PR #${pr.number}: ${pr.title} ${pr.merged}';
      const eventData: GitHubEventData = {
        eventType: 'pull_request',
        action: 'closed',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'maintainer',
          url: 'https://github.com/maintainer',
        },
        pullRequest: {
          number: 456,
          title: 'Add feature',
          url: 'https://github.com/owner/repo/pull/456',
          merged: true,
        },
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('PR #456: Add feature true');
    });

    it('should replace repository variables', () => {
      const template = 'Repository: ${repo.full_name} (${repo.url})';
      const eventData: GitHubEventData = {
        eventType: 'star',
        action: 'created',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'stargazer',
          url: 'https://github.com/stargazer',
        },
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('Repository: owner/repo (https://github.com/owner/repo)');
    });

    it('should replace release variables', () => {
      const template = 'New release: ${release.name} (${release.tag_name})';
      const eventData: GitHubEventData = {
        eventType: 'release',
        action: 'published',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'releaser',
          url: 'https://github.com/releaser',
        },
        release: {
          tagName: 'v1.0.0',
          name: 'Version 1.0.0',
          url: 'https://github.com/owner/repo/releases/tag/v1.0.0',
        },
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('New release: Version 1.0.0 (v1.0.0)');
    });

    it('should replace push/ref variables', () => {
      const template = 'Push to ${branch} with ${commits.count} commits';
      const eventData: GitHubEventData = {
        eventType: 'push',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'pusher',
          url: 'https://github.com/pusher',
        },
        ref: 'refs/heads/main',
        commits: [
          { message: 'Fix bug', author: 'dev1', url: 'https://github.com/owner/repo/commit/abc' },
          { message: 'Add feature', author: 'dev2', url: 'https://github.com/owner/repo/commit/def' },
        ],
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('Push to main with 2 commits');
    });

    it('should use shorthand variables', () => {
      const template = '${title} - ${url}';
      const eventData: GitHubEventData = {
        eventType: 'issues',
        action: 'opened',
        repository: {
          name: 'repo',
          fullName: 'owner/repo',
          url: 'https://github.com/owner/repo',
          owner: 'owner',
        },
        sender: {
          login: 'user',
          url: 'https://github.com/user',
        },
        issue: {
          number: 1,
          title: 'Test Issue',
          url: 'https://github.com/owner/repo/issues/1',
        },
      };

      const result = TemplateEngine.replaceGitHubVariables(template, eventData);
      expect(result).toBe('Test Issue - https://github.com/owner/repo/issues/1');
    });
  });

  describe('validateTemplate', () => {
    it('should validate correct template', () => {
      const result = TemplateEngine.validateTemplate('Hello ${name}!');
      expect(result.valid).toBe(true);
    });

    it('should detect unmatched braces', () => {
      const result = TemplateEngine.validateTemplate('Hello ${name!');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Unmatched braces in template');
    });

    it('should detect empty variables', () => {
      const result = TemplateEngine.validateTemplate('Hello ${}!');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Empty variable placeholder');
    });
  });

  describe('getAvailableVariables', () => {
    it('should return variables for issues event', () => {
      const variables = TemplateEngine.getAvailableVariables('issues');

      expect(variables).toContain('${title}');
      expect(variables).toContain('${number}');
      expect(variables).toContain('${issue.title}');
      expect(variables).toContain('${user.login}');
    });

    it('should return variables for pull_request event', () => {
      const variables = TemplateEngine.getAvailableVariables('pull_request');

      expect(variables).toContain('${pr.title}');
      expect(variables).toContain('${pr.number}');
      expect(variables).toContain('${pr.merged}');
    });

    it('should return variables for release event', () => {
      const variables = TemplateEngine.getAvailableVariables('release');

      expect(variables).toContain('${release.tag_name}');
      expect(variables).toContain('${release.name}');
    });

    it('should return variables for push event', () => {
      const variables = TemplateEngine.getAvailableVariables('push');

      expect(variables).toContain('${ref}');
      expect(variables).toContain('${branch}');
      expect(variables).toContain('${commits.count}');
    });
  });
});
