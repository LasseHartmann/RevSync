import { createEmptyTelemetryFrame } from '@shared/helpers';
import type {
  DiagnosticsSnapshot,
  GameId,
  NormalizedTelemetryFrame,
  SimulatorInput,
  WeatherCondition
} from '@shared/types';
import { ProcessWatcher, type DetectedGameProcess } from './processWatcher';
import { ForzaUdpAdapter } from './forzaAdapter';
import { AccSharedMemoryAdapter } from './accAdapter';
import { RocketLeagueAdapter } from './rlAdapter';

export class TelemetryManager {
  private processWatcher: ProcessWatcher;
  private forzaAdapter: ForzaUdpAdapter;
  private accAdapter: AccSharedMemoryAdapter;
  private rlAdapter: RocketLeagueAdapter;
  private activeProcess: DetectedGameProcess = { game: 'none', processName: null };
  private simulator: SimulatorInput = {
    enabled: false,
    game: 'fh6',
    inMenuOrPaused: false,
    speedKmh: 120,
    rpm: 4600,
    gear: 4,
    driftScore: 0,
    sessionType: 'freeroam',
    inPitLane: false,
    rainLevel: 0
  };

  constructor(forzaUdpPort: number, rlLogPath: string) {
    this.forzaAdapter = new ForzaUdpAdapter(forzaUdpPort);
    this.accAdapter = new AccSharedMemoryAdapter();
    this.rlAdapter = new RocketLeagueAdapter(rlLogPath);
    this.processWatcher = new ProcessWatcher((detected) => this.handleProcessChange(detected), 2000);
  }

  public start(): void {
    this.processWatcher.start();
  }

  public stop(): void {
    this.processWatcher.stop();
    this.forzaAdapter.stop();
    this.accAdapter.stop();
    this.rlAdapter.stop();
  }

  public updateSettings(forzaUdpPort: number, rlLogPath: string): void {
    this.forzaAdapter.updatePort(forzaUdpPort);
    this.rlAdapter.updateLogPath(rlLogPath);
  }

  public setSimulator(input: SimulatorInput): void {
    this.simulator = { ...input };
  }

  public getSimulator(): SimulatorInput {
    return { ...this.simulator };
  }

  private handleProcessChange(detected: DetectedGameProcess): void {
    this.activeProcess = detected;

    if (detected.game === 'fh5' || detected.game === 'fh6') {
      this.accAdapter.stop();
      this.rlAdapter.stop();
      this.forzaAdapter.start(detected.game);
    } else if (detected.game === 'acc') {
      this.forzaAdapter.stop();
      this.rlAdapter.stop();
      this.accAdapter.start();
    } else if (detected.game === 'rl') {
      this.forzaAdapter.stop();
      this.accAdapter.stop();
      this.rlAdapter.start();
    } else {
      this.forzaAdapter.stop();
      this.accAdapter.stop();
      this.rlAdapter.stop();
    }
  }

  public getActiveFrame(nowMs = Date.now()): NormalizedTelemetryFrame {
    if (this.simulator.enabled) {
      const weather: WeatherCondition =
        this.simulator.rainLevel <= 0
          ? 'dry'
          : this.simulator.rainLevel <= 2
            ? 'light_rain'
            : 'heavy_rain';
      const isRl = this.simulator.game === 'rl';
      return {
        game: this.simulator.game,
        timestampMs: nowMs,
        isTelemetryActive: true,
        sourceLabel: 'Live Simulator',
        inMenuOrPaused: isRl
          ? this.simulator.sessionType === 'rl_menu'
          : this.simulator.inMenuOrPaused,
        speedKmh: isRl ? 0 : this.simulator.speedKmh,
        rpm: isRl ? 0 : this.simulator.rpm,
        maxRpm: 9000,
        gear: isRl ? 0 : this.simulator.gear,
        throttle: isRl ? 0 : this.simulator.speedKmh > 0 ? 0.72 : 0,
        brake: 0,
        isDrifting: !isRl && this.simulator.driftScore >= 0.45 && this.simulator.speedKmh >= 35,
        driftScore: isRl ? 0 : this.simulator.driftScore,
        slipAngleDeg: isRl ? 0 : this.simulator.driftScore * 34,
        sessionType: this.simulator.sessionType,
        inPitLane: !isRl && this.simulator.inPitLane,
        inPitBox: false,
        weather: isRl ? 'unknown' : weather,
        rainLevel: isRl ? 0 : this.simulator.rainLevel,
        carName:
          this.simulator.game === 'acc'
            ? 'Porsche 992 GT3 R'
            : this.simulator.game === 'fh6'
              ? 'GR GT3 Concept'
              : undefined,
        trackName: this.simulator.game === 'acc' ? 'Spa-Francorchamps' : undefined
      };
    }

    const game: GameId = this.activeProcess.game;
    if (game === 'fh5' || game === 'fh6') {
      return this.forzaAdapter.getFrame(nowMs);
    }
    if (game === 'acc') {
      return this.accAdapter.getFrame(nowMs);
    }
    if (game === 'rl') {
      return this.rlAdapter.getFrame(nowMs);
    }
    return createEmptyTelemetryFrame('none');
  }

  public getDiagnostics(): DiagnosticsSnapshot {
    const forzaDiag = this.forzaAdapter.getDiagnostics();
    const accDiag = this.accAdapter.getDiagnostics();
    const rlDiag = this.rlAdapter.getDiagnostics();

    return {
      detectedProcess: this.activeProcess.processName,
      forzaPacketsReceived: forzaDiag.packetsReceived,
      forzaLastPacketMs: forzaDiag.lastPacketMs,
      accSharedMemoryConnected: accDiag.connected,
      accPacketId: accDiag.packetId,
      rlLogFileFound: rlDiag.logFileFound,
      rlLogPathResolved: rlDiag.logPathResolved,
      rlRecentLines: rlDiag.recentLines,
      simulatorActive: this.simulator.enabled
    };
  }
}
