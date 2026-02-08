/**
 * Database tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JobDatabase } from './index.js';
import { unlinkSync } from 'node:fs';

describe('JobDatabase', () => {
  let db: JobDatabase;
  const testDbPath = ':memory:'; // Use in-memory database for tests

  beforeEach(() => {
    db = new JobDatabase(testDbPath);
  });

  afterEach(() => {
    db.close();
  });

  describe('createJob', () => {
    it('should create a job with all fields', () => {
      const job = db.createJob({
        name: 'Test Job',
        cron: '0 9 * * *',
        message: 'Test message',
        channel: 'whatsapp',
        agent: 'main',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      expect(job.id).toBeDefined();
      expect(job.name).toBe('Test Job');
      expect(job.cron).toBe('0 9 * * *');
      expect(job.message).toBe('Test message');
      expect(job.channel).toBe('whatsapp');
      expect(job.agent).toBe('main');
      expect(job.enabled).toBe(true);
      expect(job.runCount).toBe(0);
      expect(job.failCount).toBe(0);
    });

    it('should create a job with minimal fields', () => {
      const job = db.createJob({
        name: 'Minimal Job',
        cron: '* * * * *',
        message: 'Minimal',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      expect(job.id).toBeDefined();
      expect(job.channel).toBeUndefined();
      expect(job.agent).toBeUndefined();
    });
  });

  describe('getJob', () => {
    it('should retrieve an existing job', () => {
      const created = db.createJob({
        name: 'Test',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const retrieved = db.getJob(created.id);
      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.name).toBe(created.name);
    });

    it('should return undefined for non-existent job', () => {
      const result = db.getJob('non-existent-id');
      expect(result).toBeUndefined();
    });
  });

  describe('getAllJobs', () => {
    it('should return empty array when no jobs exist', () => {
      const jobs = db.getAllJobs();
      expect(jobs).toEqual([]);
    });

    it('should return all jobs', () => {
      db.createJob({
        name: 'Job 1',
        cron: '* * * * *',
        message: 'Test 1',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      db.createJob({
        name: 'Job 2',
        cron: '0 9 * * *',
        message: 'Test 2',
        gatewayUrl: 'ws://localhost:18789',
        enabled: false,
      });

      const jobs = db.getAllJobs();
      expect(jobs).toHaveLength(2);
    });
  });

  describe('getEnabledJobs', () => {
    it('should return only enabled jobs', () => {
      db.createJob({
        name: 'Enabled',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      db.createJob({
        name: 'Disabled',
        cron: '0 9 * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: false,
      });

      const jobs = db.getEnabledJobs();
      expect(jobs).toHaveLength(1);
      expect(jobs[0].name).toBe('Enabled');
    });
  });

  describe('updateJob', () => {
    it('should update job fields', () => {
      const job = db.createJob({
        name: 'Original',
        cron: '* * * * *',
        message: 'Original message',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const updated = db.updateJob(job.id, {
        name: 'Updated',
        message: 'Updated message',
      });

      expect(updated).toBe(true);

      const retrieved = db.getJob(job.id);
      expect(retrieved?.name).toBe('Updated');
      expect(retrieved?.message).toBe('Updated message');
      expect(retrieved?.cron).toBe('* * * * *'); // Unchanged
    });

    it('should return false for non-existent job', () => {
      const updated = db.updateJob('non-existent', { name: 'Test' });
      expect(updated).toBe(false);
    });
  });

  describe('deleteJob', () => {
    it('should delete an existing job', () => {
      const job = db.createJob({
        name: 'To Delete',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const deleted = db.deleteJob(job.id);
      expect(deleted).toBe(true);

      const retrieved = db.getJob(job.id);
      expect(retrieved).toBeUndefined();
    });

    it('should return false for non-existent job', () => {
      const deleted = db.deleteJob('non-existent');
      expect(deleted).toBe(false);
    });
  });

  describe('createJobRun', () => {
    it('should create a job run', () => {
      const job = db.createJob({
        name: 'Test',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const run = db.createJobRun({
        jobId: job.id,
        startedAt: Date.now(),
        status: 'running',
      });

      expect(run.id).toBeDefined();
      expect(run.jobId).toBe(job.id);
      expect(run.status).toBe('running');
    });
  });

  describe('getJobRuns', () => {
    it('should return job runs in descending order', () => {
      const job = db.createJob({
        name: 'Test',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      const run1 = db.createJobRun({
        jobId: job.id,
        startedAt: Date.now() - 1000,
        status: 'success',
      });

      const run2 = db.createJobRun({
        jobId: job.id,
        startedAt: Date.now(),
        status: 'success',
      });

      const runs = db.getJobRuns(job.id, 10);
      expect(runs).toHaveLength(2);
      expect(runs[0].id).toBe(run2.id); // Most recent first
      expect(runs[1].id).toBe(run1.id);
    });

    it('should respect limit parameter', () => {
      const job = db.createJob({
        name: 'Test',
        cron: '* * * * *',
        message: 'Test',
        gatewayUrl: 'ws://localhost:18789',
        enabled: true,
      });

      // Create 5 runs
      for (let i = 0; i < 5; i++) {
        db.createJobRun({
          jobId: job.id,
          startedAt: Date.now() + i,
          status: 'success',
        });
      }

      const runs = db.getJobRuns(job.id, 3);
      expect(runs).toHaveLength(3);
    });
  });
});
