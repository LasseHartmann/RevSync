export type GameId = 'none' | 'fh5' | 'fh6' | 'acc' | 'rl';

export type ProfileScope = 'global_racing' | 'fh5' | 'fh6' | 'acc' | 'rl';

export type SpeedUnit = 'kmh' | 'mph';

export type DrivingStateId =
  | 'idle'
  | 'menu'
  | 'pit'
  | 'weather_rain'
  | 'drifting'
  | 'race_session'
  | 'high_speed'
  | 'cruising'
  | 'rl_menu'
  | 'rl_freeplay'
  | 'rl_match'
  | 'rl_replay'
  | 'rl_overtime';

export type SessionType =
  | 'unknown'
  | 'freeroam'
  | 'practice'
  | 'qualifying'
  | 'race'
  | 'hotlap'
  | 'rl_menu'
  | 'rl_freeplay'
  | 'rl_match'
  | 'rl_replay';

export type WeatherCondition = 'unknown' | 'dry' | 'light_rain' | 'heavy_rain';

export type PlaylistPlayMode = 'random' | 'resume' | 'start';

export type VolumeTransitionMode = 'smooth' | 'instant';

export interface NormalizedTelemetryFrame {
  game: GameId;
  timestampMs: number;
  isTelemetryActive: boolean;
  sourceLabel: string;
  inMenuOrPaused: boolean;
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number; // -1 = R, 0 = N, 1..10 = forward
  throttle: number; // 0..1
  brake: number; // 0..1
  isDrifting: boolean;
  driftScore: number; // 0..1 normalized intensity
  slipAngleDeg: number;
  sessionType: SessionType;
  inPitLane: boolean;
  inPitBox: boolean;
  weather: WeatherCondition;
  rainLevel: number; // 0..5 (ACC enum or Forza puddle estimate)
  carName?: string;
  trackName?: string;
  manualOverrideState?: DrivingStateId | null;
}

export interface RuleConditions {
  minSpeedKmh?: number;
  minDriftScore?: number;
  minDriftSpeedKmh?: number;
  minRainLevel?: number; // 1 = drizzle/light, 3 = heavy
  sessionTypes?: SessionType[];
}

export interface StateRule {
  id: DrivingStateId;
  label: string;
  description: string;
  enabled: boolean;
  priority: number; // Higher wins
  accentColor: string;
  applicableGames: GameId[];
  conditions: RuleConditions;
  /** null = keep current playlist (volume-only mode) */
  playlistUri: string | null;
  playlistName: string | null;
  playlistImage?: string | null;
  /** null = leave volume unchanged */
  volumePercent: number | null;
  playMode: PlaylistPlayMode;
  sustainSeconds: number;
  /** If true and playlistUri is null, volume adjusts without waiting on playlist cooldown */
  bypassCooldownForVolumeOnly: boolean;
}

export interface GameRuleProfile {
  useGlobalRacing: boolean;
  rules: StateRule[];
}

export interface GlobalSettings {
  speedUnit: SpeedUnit;
  playlistCooldownSeconds: number;
  speedHysteresisKmh: number;
  defaultSustainSeconds: number;
  volumeTransition: VolumeTransitionMode;
  closeToTray: boolean; // default false => Quit on close
  autoAdaptEnabled: boolean;
  forzaUdpPort: number;
  rlLogPath: string;
  spotifyClientId: string;
  spotifyRedirectPort: number;
  preferredDeviceId: string | null;
  hotkeys: {
    toggleAutoAdapt: string;
    rlOvertimeTrigger: string;
    clearOverride: string;
  };
}

export interface AppConfig {
  version: number;
  settings: GlobalSettings;
  profiles: Record<ProfileScope, GameRuleProfile>;
}

export interface PendingTransition {
  targetState: DrivingStateId;
  targetLabel: string;
  elapsedMs: number;
  requiredMs: number;
  reason: 'sustain' | 'cooldown';
}

export interface EngineSnapshot {
  activeGame: GameId;
  activeState: DrivingStateId;
  activeStateLabel: string;
  activeAccentColor: string;
  activeRuleId: DrivingStateId | null;
  autoAdaptEnabled: boolean;
  manualOverrideState: DrivingStateId | null;
  cooldownRemainingMs: number;
  cooldownTotalMs: number;
  pending: PendingTransition | null;
  lastSwitchAtMs: number | null;
  lastActionSummary: string;
}

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  volumePercent: number | null;
  supportsVolume: boolean;
}

export interface SpotifyPlaylistSummary {
  id: string;
  uri: string;
  name: string;
  ownerName: string;
  trackCount: number;
  imageUrl: string | null;
}

export interface SpotifyPlaybackState {
  connected: boolean;
  userDisplayName: string | null;
  userProduct: string | null; // 'premium' | 'free' | null
  isPlaying: boolean;
  trackName: string | null;
  artistName: string | null;
  albumArtUrl: string | null;
  contextUri: string | null;
  volumePercent: number | null;
  activeDevice: SpotifyDevice | null;
  devices: SpotifyDevice[];
  lastError: string | null;
}

export interface DiagnosticsSnapshot {
  detectedProcess: string | null;
  forzaPacketsReceived: number;
  forzaLastPacketMs: number | null;
  accSharedMemoryConnected: boolean;
  accPacketId: number;
  rlLogFileFound: boolean;
  rlLogPathResolved: string;
  rlRecentLines: string[];
  simulatorActive: boolean;
}

export interface SimulatorInput {
  enabled: boolean;
  game: GameId;
  inMenuOrPaused: boolean;
  speedKmh: number;
  rpm: number;
  gear: number;
  driftScore: number;
  sessionType: SessionType;
  inPitLane: boolean;
  rainLevel: number;
}

export interface LiveAppSnapshot {
  telemetry: NormalizedTelemetryFrame;
  engine: EngineSnapshot;
  spotify: SpotifyPlaybackState;
  diagnostics: DiagnosticsSnapshot;
}

export const GAME_LABELS: Record<GameId, string> = {
  none: 'Waiting for Game',
  fh5: 'Forza Horizon 5',
  fh6: 'Forza Horizon 6',
  acc: 'Assetto Corsa Competizione',
  rl: 'Rocket League'
};

export const GAME_SHORT_LABELS: Record<GameId, string> = {
  none: 'IDLE',
  fh5: 'FH5',
  fh6: 'FH6',
  acc: 'ACC',
  rl: 'RL'
};
