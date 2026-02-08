/**
 * OpenClaw Gateway Client
 *
 * Uses the OpenClaw CLI to send messages, which handles all authentication automatically.
 */

import { execSync } from 'node:child_process';
import type { GatewayMessage } from '../types/index.js';

export class GatewayClient {
  constructor(_gatewayUrl: string) {
    // Gateway URL not needed when using CLI
  }

  /**
   * Connect to OpenClaw Gateway
   * (No-op since we use CLI which handles connection)
   */
  async connect(): Promise<void> {
    // Verify OpenClaw CLI is available
    try {
      execSync('which openclaw', { stdio: 'pipe' });
      console.log('✅ OpenClaw CLI found');
    } catch (error) {
      throw new Error('OpenClaw CLI not found. Please install OpenClaw first.');
    }
  }

  /**
   * Disconnect from gateway
   * (No-op since we use CLI)
   */
  async disconnect(): Promise<void> {
    // Nothing to disconnect
  }

  /**
   * Send a message through the OpenClaw CLI
   */
  async sendMessage(message: GatewayMessage): Promise<void> {
    try {
      // Build command with proper OpenClaw CLI syntax
      let cmd = `openclaw agent --message "${message.message.replace(/"/g, '\\"')}"`;

      // Must specify one of: --agent, --session-id, or --to
      if (message.agent) {
        cmd += ` --agent ${message.agent}`;
      } else if (message.sessionId) {
        cmd += ` --session-id ${message.sessionId}`;
      } else if (message.to) {
        cmd += ` --to ${message.to}`;
      } else {
        // Default to 'main' agent (OpenClaw's default agent)
        cmd += ` --agent main`;
      }

      if (message.channel) {
        cmd += ` --channel ${message.channel}`;
      }

      if (message.deliver) {
        cmd += ` --deliver`;
      }

      if (message.replyTo) {
        cmd += ` --reply-to ${message.replyTo}`;
      }

      // Execute OpenClaw CLI
      execSync(cmd, {
        stdio: 'pipe',
        encoding: 'utf-8'
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to send message via OpenClaw CLI: ${errorMessage}`);
    }
  }

  /**
   * Check if connected (always true since we use CLI)
   */
  isConnected(): boolean {
    return true;
  }
}
