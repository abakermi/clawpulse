/**
 * Validation tests
 */

import { describe, it, expect } from 'vitest';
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

describe('validateCronExpression', () => {
  it('should accept valid cron expressions', () => {
    expect(validateCronExpression('* * * * *')).toEqual({ valid: true });
    expect(validateCronExpression('0 9 * * *')).toEqual({ valid: true });
    expect(validateCronExpression('*/5 * * * *')).toEqual({ valid: true });
    expect(validateCronExpression('0 0 * * 0')).toEqual({ valid: true });
  });

  it('should reject invalid cron expressions', () => {
    const result = validateCronExpression('invalid');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid cron expression');
  });

  it('should reject empty cron expressions', () => {
    const result = validateCronExpression('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });
});

describe('validateJobName', () => {
  it('should accept valid job names', () => {
    expect(validateJobName('test-job')).toEqual({ valid: true });
    expect(validateJobName('My Job 123')).toEqual({ valid: true });
    expect(validateJobName('job_name')).toEqual({ valid: true });
  });

  it('should reject empty job names', () => {
    const result = validateJobName('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });

  it('should reject job names that are too long', () => {
    const result = validateJobName('a'.repeat(101));
    expect(result.valid).toBe(false);
    expect(result.error).toContain('100 characters');
  });

  it('should reject job names with invalid characters', () => {
    const result = validateJobName('job@name!');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('letters, numbers');
  });
});

describe('validateMessage', () => {
  it('should accept valid messages', () => {
    expect(validateMessage('Hello world')).toEqual({ valid: true });
    expect(validateMessage('Test message with special chars !@#$%')).toEqual({ valid: true });
  });

  it('should reject empty messages', () => {
    const result = validateMessage('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });

  it('should reject messages that are too long', () => {
    const result = validateMessage('a'.repeat(5001));
    expect(result.valid).toBe(false);
    expect(result.error).toContain('5000 characters');
  });
});

describe('validateChannel', () => {
  it('should accept valid channels', () => {
    expect(validateChannel('whatsapp')).toEqual({ valid: true });
    expect(validateChannel('telegram')).toEqual({ valid: true });
    expect(validateChannel('slack')).toEqual({ valid: true });
  });

  it('should reject invalid channels', () => {
    const result = validateChannel('invalid-channel');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid channel');
  });

  it('should be case insensitive', () => {
    expect(validateChannel('WhatsApp')).toEqual({ valid: true });
    expect(validateChannel('TELEGRAM')).toEqual({ valid: true });
  });
});

describe('validateTelegramChatId', () => {
  it('should accept valid Telegram chat IDs', () => {
    expect(validateTelegramChatId('123456789')).toEqual({ valid: true });
    expect(validateTelegramChatId('-123456789')).toEqual({ valid: true });
  });

  it('should reject non-numeric chat IDs', () => {
    const result = validateTelegramChatId('abc123');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('number');
  });

  it('should reject empty chat IDs', () => {
    const result = validateTelegramChatId('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });
});

describe('validatePhoneNumber', () => {
  it('should accept valid E.164 phone numbers', () => {
    expect(validatePhoneNumber('+15555551234')).toEqual({ valid: true });
    expect(validatePhoneNumber('+447911123456')).toEqual({ valid: true });
  });

  it('should reject phone numbers without + prefix', () => {
    const result = validatePhoneNumber('15555551234');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('E.164');
  });

  it('should reject invalid phone numbers', () => {
    const result = validatePhoneNumber('+1');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('E.164');
  });
});

describe('validateAgentId', () => {
  it('should accept valid agent IDs', () => {
    expect(validateAgentId('main')).toEqual({ valid: true });
    expect(validateAgentId('my-agent')).toEqual({ valid: true });
  });

  it('should reject empty agent IDs', () => {
    const result = validateAgentId('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });

  it('should reject agent IDs that are too long', () => {
    const result = validateAgentId('a'.repeat(51));
    expect(result.valid).toBe(false);
    expect(result.error).toContain('50 characters');
  });
});

describe('validateJobId', () => {
  it('should accept valid job IDs', () => {
    expect(validateJobId('1234567890-abc123')).toEqual({ valid: true });
    expect(validateJobId('1770548679760-vcoopoti')).toEqual({ valid: true });
  });

  it('should reject invalid job ID formats', () => {
    const result = validateJobId('invalid');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid job ID format');
  });

  it('should reject empty job IDs', () => {
    const result = validateJobId('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });
});
