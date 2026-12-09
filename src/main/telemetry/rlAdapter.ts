import fs from 'fs';
import { createEmptyTelemetryFrame } from '@shared/helpers';
import type { NormalizedTelemetryFrame } from '@shared/types';
import { RlLogStateMachine } from './rlLogParser';

/**
 * Passive, read-only Launch.log tailer for Rocket League (Epic Games Store).
 * Completely mod-free & Easy Anti-Cheat safe.
 */
export class RocketLeagueAdapter {
  private logPath: string;
  private active = false;
  private timer: NodeJS.Timeout | null = null;
  private lastOffset = 0;
  private logFound = false;
  private parser = new RlLogStateMachine();

  constructor(logPath: string) {
    this.logPath = logPath;
  }

  public updateLogPath(logPath: string): void {
    if (this.logPath === logPath) return;
    this.logPath = logPath;
    if (this.active) {
      this.stop();
      this.start();
    }
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.parser.reset();
    this.lastOffset = 0;
    this.initialScan();
    this.timer = setInterval(() => this.pollFile(), 400);
  }

  public stop(): void {
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private initialScan(): void {
    try {
      if (!this.logPath || !fs.existsSync(this.logPath)) {
        this.logFound = false;
        return;
      }
      this.logFound = true;
      const stat = fs.statSync(this.logPath);
      // Read up to the last 64KB to capture current state if RevSync started after RL
      const startPos = Math.max(0, stat.size - 65536);
      const length = stat.size - startPos;
      if (length > 0) {
        const fd = fs.openSync(this.logPath, 'r');
        try {
          const buf = Buffer.alloc(length);
          fs.readSync(fd, buf, 0, length, startPos);
          this.parser.feedChunk(buf.toString('utf-8'));
        } finally {
          fs.closeSync(fd);
        }
      }
      this.lastOffset = stat.size;
    } catch {
      this.logFound = false;
    }
  }

  private pollFile(): void {
    if (!this.active) return;
    try {
      if (!this.logPath || !fs.existsSync(this.logPath)) {
        this.logFound = false;
        return;
      }
      this.logFound = true;
      const stat = fs.statSync(this.logPath);

      // Handle log truncation / new game launch overwriting Launch.log
      if (stat.size < this.lastOffset) {
        this.lastOffset = 0;
        this.parser.reset();
      }

      if (stat.size === this.lastOffset) return;

      const delta = stat.size - this.lastOffset;
      const fd = fs.openSync(this.logPath, 'r');
      try {
        const buf = Buffer.alloc(delta);
        fs.readSync(fd, buf, 0, delta, this.lastOffset);
        this.parser.feedChunk(buf.toString('utf-8'));
      } finally {
        fs.closeSync(fd);
      }
      this.lastOffset = stat.size;
    } catch {
      // File may be transiently locked by OS flush; retry next tick
    }
  }

  public getFrame(nowMs = Date.now()): NormalizedTelemetryFrame {
    if (!this.active) {
      return createEmptyTelemetryFrame('none');
    }
    return this.parser.toTelemetryFrame(this.logFound, nowMs);
  }

  public getDiagnostics() {
    return {
      logFileFound: this.logFound,
      logPathResolved: this.logPath,
      recentLines: this.parser.getRecentMatches()
    };
  }
}
