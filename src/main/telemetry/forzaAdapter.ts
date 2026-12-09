import dgram from 'dgram';
import { createEmptyTelemetryFrame } from '@shared/helpers';
import type { GameId, NormalizedTelemetryFrame } from '@shared/types';
import { buildForzaTelemetryFrame, parseForzaPacket } from './forzaParser';

export class ForzaUdpAdapter {
  private socket: dgram.Socket | null = null;
  private activeGame: Extract<GameId, 'fh5' | 'fh6'> | null = null;
  private port: number;
  private latestFrame: NormalizedTelemetryFrame = createEmptyTelemetryFrame('none');
  private smoothedDrift = 0;
  private packetsReceived = 0;
  private lastPacketMs: number | null = null;
  private bindError: string | null = null;

  constructor(port = 20055) {
    this.port = port;
  }

  public start(game: Extract<GameId, 'fh5' | 'fh6'>, port?: number): void {
    const nextPort = port ?? this.port;
    if (this.socket && this.activeGame === game && this.port === nextPort) {
      return;
    }

    this.stop();
    this.activeGame = game;
    this.port = nextPort;
    this.bindError = null;
    this.smoothedDrift = 0;
    this.latestFrame = createEmptyTelemetryFrame(game);
    this.latestFrame.sourceLabel = `UDP :${this.port} (waiting)`;

    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('error', (err) => {
      this.bindError = err.message;
      this.latestFrame.sourceLabel = `UDP Error (${err.message})`;
    });

    sock.on('message', (msg) => {
      const parsed = parseForzaPacket(msg);
      if (!parsed || !this.activeGame) return;

      this.packetsReceived++;
      const now = Date.now();
      this.lastPacketMs = now;

      // Smooth drift score (EMA) so brief curb hops don't spike
      this.smoothedDrift = this.smoothedDrift * 0.72 + parsed.driftScore * 0.28;
      parsed.driftScore = this.smoothedDrift;
      parsed.isDrifting = this.smoothedDrift >= 0.45 && parsed.speedKmh >= 35;

      this.latestFrame = buildForzaTelemetryFrame(this.activeGame, parsed, now);
      this.latestFrame.sourceLabel = `UDP :${this.port}`;
    });

    sock.bind(this.port, '0.0.0.0');
    this.socket = sock;
  }

  public stop(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore close race
      }
      this.socket = null;
    }
    this.activeGame = null;
  }

  public updatePort(port: number): void {
    this.port = port;
    if (this.activeGame) {
      const game = this.activeGame;
      this.start(game, port);
    }
  }

  public getFrame(nowMs = Date.now()): NormalizedTelemetryFrame {
    if (!this.activeGame) {
      return createEmptyTelemetryFrame('none');
    }

    // If packets stop arriving for >1.5s while game runs, mark telemetry paused/waiting
    if (this.lastPacketMs !== null && nowMs - this.lastPacketMs > 1500) {
      return {
        ...this.latestFrame,
        timestampMs: nowMs,
        isTelemetryActive: false,
        inMenuOrPaused: true,
        speedKmh: 0,
        driftScore: 0,
        isDrifting: false,
        sourceLabel: `UDP :${this.port} (paused/idle)`
      };
    }

    return {
      ...this.latestFrame,
      timestampMs: nowMs
    };
  }

  public getDiagnostics() {
    return {
      packetsReceived: this.packetsReceived,
      lastPacketMs: this.lastPacketMs,
      bindError: this.bindError
    };
  }
}
