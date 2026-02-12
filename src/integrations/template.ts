/**
 * Message Template Engine
 * Replace variables like ${variable.name} in messages with actual values
 */

import type { GitHubEventData } from './github.js';

export class TemplateEngine {
  /**
   * Replace template variables in a message
   * Supports: ${title}, ${user.login}, ${url}, ${event.type}, etc.
   */
  static replace(template: string, data: Record<string, any>): string {
    // Replace ${variable} and ${object.property} patterns
    return template.replace(/\$\{([^}]+)\}/g, (match, path) => {
      const trimmedPath = path.trim();

      // First check if the exact key exists in the flat structure (e.g., 'user.login')
      if (trimmedPath in data) {
        const value = data[trimmedPath];
        return value !== undefined && value !== null ? String(value) : match;
      }

      // Otherwise try nested access for actual nested objects
      const value = this.getNestedValue(data, trimmedPath);
      return value !== undefined && value !== null ? String(value) : match;
    });
  }

  /**
   * Replace variables specifically for GitHub events
   */
  static replaceGitHubVariables(template: string, eventData: GitHubEventData): string {
    const variables: Record<string, any> = {
      // Event info
      'event.type': eventData.eventType,
      'event.action': eventData.action,

      // Repository
      'repo.name': eventData.repository.name,
      'repo.full_name': eventData.repository.fullName,
      'repo.url': eventData.repository.url,
      'repo.owner': eventData.repository.owner,
      'repository.name': eventData.repository.name,
      'repository.full_name': eventData.repository.fullName,
      'repository.url': eventData.repository.url,

      // Sender/User
      'user.login': eventData.sender.login,
      'user.url': eventData.sender.url,
      'sender.login': eventData.sender.login,
      'sender.url': eventData.sender.url,

      // Issue
      'issue.number': eventData.issue?.number,
      'issue.title': eventData.issue?.title,
      'issue.url': eventData.issue?.url,
      'issue.body': eventData.issue?.body,
      'issue.state': eventData.issue?.state,
      'title': eventData.issue?.title, // Shorthand
      'number': eventData.issue?.number, // Shorthand
      'url': eventData.issue?.url, // Shorthand

      // Pull Request
      'pull_request.number': eventData.pullRequest?.number,
      'pull_request.title': eventData.pullRequest?.title,
      'pull_request.url': eventData.pullRequest?.url,
      'pull_request.body': eventData.pullRequest?.body,
      'pull_request.state': eventData.pullRequest?.state,
      'pull_request.merged': eventData.pullRequest?.merged,
      'pr.number': eventData.pullRequest?.number, // Shorthand
      'pr.title': eventData.pullRequest?.title, // Shorthand
      'pr.url': eventData.pullRequest?.url, // Shorthand
      'pr.merged': eventData.pullRequest?.merged, // Shorthand
      'pr.state': eventData.pullRequest?.state, // Shorthand

      // Release
      'release.tag_name': eventData.release?.tagName,
      'release.name': eventData.release?.name,
      'release.url': eventData.release?.url,
      'release.body': eventData.release?.body,

      // Push/Ref
      'ref': eventData.ref,
      'branch': eventData.ref?.replace('refs/heads/', ''),
      'tag': eventData.ref?.replace('refs/tags/', ''),

      // Commits (for push events)
      'commits.count': eventData.commits?.length,
      'commits.first.message': eventData.commits?.[0]?.message,
      'commits.first.author': eventData.commits?.[0]?.author,
    };

    // If no specific type matched, use title/url from whichever type exists
    if (!variables.title) {
      variables.title = eventData.pullRequest?.title || eventData.release?.name;
    }
    if (!variables.url) {
      variables.url = eventData.pullRequest?.url || eventData.release?.url;
    }
    if (!variables.number) {
      variables.number = eventData.pullRequest?.number;
    }

    return this.replace(template, variables);
  }

  /**
   * Get nested value from object using dot notation
   * Example: getNestedValue({user: {name: 'John'}}, 'user.name') => 'John'
   */
  private static getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current?.[key];
    }, obj);
  }

  /**
   * Get list of available variables for an event type
   */
  static getAvailableVariables(eventType: string): string[] {
    const common = [
      '${event.type}',
      '${event.action}',
      '${repo.name}',
      '${repo.full_name}',
      '${repo.url}',
      '${repo.owner}',
      '${user.login}',
      '${user.url}',
    ];

    const eventVariables: Record<string, string[]> = {
      'issues': [
        ...common,
        '${title}',
        '${number}',
        '${url}',
        '${issue.title}',
        '${issue.number}',
        '${issue.url}',
        '${issue.state}',
        '${issue.body}',
      ],
      'pull_request': [
        ...common,
        '${title}',
        '${number}',
        '${url}',
        '${pr.title}',
        '${pr.number}',
        '${pr.url}',
        '${pr.state}',
        '${pr.merged}',
        '${pr.body}',
      ],
      'release': [
        ...common,
        '${title}',
        '${url}',
        '${release.tag_name}',
        '${release.name}',
        '${release.url}',
        '${release.body}',
      ],
      'push': [
        ...common,
        '${ref}',
        '${branch}',
        '${commits.count}',
        '${commits.first.message}',
        '${commits.first.author}',
      ],
      'star': common,
      'fork': common,
    };

    const baseType = eventType.split('.')[0];
    return eventVariables[baseType] || common;
  }

  /**
   * Validate template (check for syntax errors)
   */
  static validateTemplate(template: string): { valid: boolean; error?: string } {
    try {
      // Check for unmatched braces
      const openBraces = (template.match(/\${/g) || []).length;
      const closeBraces = (template.match(/}/g) || []).length;

      if (openBraces !== closeBraces) {
        return {
          valid: false,
          error: 'Unmatched braces in template',
        };
      }

      // Check for empty variables
      if (template.includes('${}')) {
        return {
          valid: false,
          error: 'Empty variable placeholder',
        };
      }

      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        error: (error as Error).message,
      };
    }
  }
}
