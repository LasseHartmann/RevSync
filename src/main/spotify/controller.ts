import type {
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyPlaylistSummary,
  StateRule,
  VolumeTransitionMode
} from '@shared/types';
import type { SpotifyApiClient } from './client';

interface SavedPlaylistPosition {
  trackUri: string;
  positionMs: number;
}

function extractPlaylistId(uri: string): string | null {
  const m = /^spotify:playlist:([a-zA-Z0-9]+)$/.exec(uri);
  return m ? m[1] : null;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class SpotifyController {
  private api: SpotifyApiClient;
  private isConnectedFn: () => boolean;
  private sleepFn: (ms: number) => Promise<void>;
  private randomFn: () => number;

  private state: SpotifyPlaybackState = {
    connected: false,
    userDisplayName: null,
    userProduct: null,
    isPlaying: false,
    trackName: null,
    artistName: null,
    albumArtUrl: null,
    contextUri: null,
    volumePercent: null,
    activeDevice: null,
    devices: [],
    lastError: null
  };

  private playlistsCache = new Map<string, SpotifyPlaylistSummary>();
  private resumeMemory = new Map<string, SavedPlaylistPosition>();
  private lastRandomOffset = new Map<string, number>();

  private queue: Promise<void> = Promise.resolve();
  private rampToken = 0;
  private pollTimer: NodeJS.Timeout | null = null;
  private preferredDeviceId: string | null = null;
  private volumeTransition: VolumeTransitionMode = 'smooth';

  constructor(
    api: SpotifyApiClient,
    isConnectedFn: () => boolean,
    opts?: {
      sleepFn?: (ms: number) => Promise<void>;
      randomFn?: () => number;
    }
  ) {
    this.api = api;
    this.isConnectedFn = isConnectedFn;
    this.sleepFn = opts?.sleepFn ?? defaultSleep;
    this.randomFn = opts?.randomFn ?? Math.random;
  }

  public setPreferences(preferredDeviceId: string | null, volumeTransition: VolumeTransitionMode): void {
    this.preferredDeviceId = preferredDeviceId;
    this.volumeTransition = volumeTransition;
  }

  public startPolling(intervalMs = 4500): void {
    if (this.pollTimer) return;
    void this.refreshState();
    this.pollTimer = setInterval(() => {
      if (this.isConnectedFn()) {
        void this.refreshState();
      }
    }, intervalMs);
  }

  public stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public getState(): SpotifyPlaybackState {
    return {
      ...this.state,
      connected: this.isConnectedFn(),
      devices: [...this.state.devices]
    };
  }

  public clearStateOnDisconnect(): void {
    this.rampToken++;
    this.state = {
      connected: false,
      userDisplayName: null,
      userProduct: null,
      isPlaying: false,
      trackName: null,
      artistName: null,
      albumArtUrl: null,
      contextUri: null,
      volumePercent: null,
      activeDevice: null,
      devices: [],
      lastError: null
    };
    this.playlistsCache.clear();
  }

  public async refreshState(): Promise<SpotifyPlaybackState> {
    if (!this.isConnectedFn()) {
      this.state.connected = false;
      return this.getState();
    }

    this.state.connected = true;
    try {
      if (!this.state.userDisplayName) {
        const user = await this.api.getCurrentUser();
        this.state.userDisplayName = user.displayName;
        this.state.userProduct = user.product;
      }

      const [playback, devices] = await Promise.all([
        this.api.getPlaybackState(),
        this.api.getDevices()
      ]);

      this.state.devices = devices;
      if (playback) {
        this.state.isPlaying = playback.isPlaying;
        this.state.trackName = playback.trackName;
        this.state.artistName = playback.artistName;
        this.state.albumArtUrl = playback.albumArtUrl;
        this.state.contextUri = playback.contextUri;
        this.state.activeDevice = playback.device;
        this.state.volumePercent = playback.device?.volumePercent ?? this.state.volumePercent;

        if (playback.contextUri && playback.trackUri) {
          this.resumeMemory.set(playback.contextUri, {
            trackUri: playback.trackUri,
            positionMs: playback.progressMs
          });
        }
      } else {
        this.state.isPlaying = false;
        this.state.activeDevice = devices.find((d) => d.isActive) ?? null;
      }

      this.state.lastError = null;
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : String(err);
    }
    return this.getState();
  }

  public async loadPlaylists(): Promise<SpotifyPlaylistSummary[]> {
    const list = await this.api.getUserPlaylists();
    this.playlistsCache.clear();
    for (const p of list) {
      this.playlistsCache.set(p.uri, p);
    }
    return list;
  }

  private resolveTargetDevice(): SpotifyDevice | null {
    if (this.preferredDeviceId) {
      const preferred = this.state.devices.find((d) => d.id === this.preferredDeviceId);
      if (preferred) return preferred;
    }
    if (this.state.activeDevice) return this.state.activeDevice;
    return this.state.devices.find((d) => d.isActive) ?? this.state.devices[0] ?? null;
  }

  public applyRule(rule: StateRule): Promise<void> {
    if (!this.isConnectedFn()) {
      return Promise.resolve();
    }

    const myRampToken = ++this.rampToken;
    this.queue = this.queue.then(() => this.executeRule(rule, myRampToken)).catch((err) => {
      this.state.lastError = err instanceof Error ? err.message : String(err);
    });
    return this.queue;
  }

  private async executeRule(rule: StateRule, token: number): Promise<void> {
    if (token !== this.rampToken) return;

    // Ensure we know available devices
    if (this.state.devices.length === 0 && !this.state.activeDevice) {
      try {
        this.state.devices = await this.api.getDevices();
      } catch {
        // Proceed and let play surface error if needed
      }
    }

    const targetDevice = this.resolveTargetDevice();
    if (!targetDevice) {
      this.state.lastError =
        'No active Spotify device found. Open Spotify on your PC and play/pause any track once.';
      return;
    }

    const deviceId = targetDevice.id;
    const samePlaylist =
      rule.playlistUri !== null &&
      this.state.contextUri !== null &&
      rule.playlistUri === this.state.contextUri;

    // 1. Switch playlist ONLY if a playlist is assigned and it differs from what is currently playing
    if (rule.playlistUri && !samePlaylist) {
      let offsetPosition: number | undefined;
      let offsetUri: string | undefined;
      let positionMs: number | undefined;

      if (rule.playMode === 'resume') {
        const saved = this.resumeMemory.get(rule.playlistUri);
        if (saved) {
          offsetUri = saved.trackUri;
          positionMs = saved.positionMs;
        }
      } else if (rule.playMode === 'random') {
        let totalTracks = this.playlistsCache.get(rule.playlistUri)?.trackCount ?? 0;
        if (totalTracks <= 0) {
          const playlistId = extractPlaylistId(rule.playlistUri);
          if (playlistId) {
            totalTracks = (await this.api.getPlaylistTrackCount(playlistId)) ?? 0;
          }
        }
        if (totalTracks > 1) {
          const prev = this.lastRandomOffset.get(rule.playlistUri);
          let nextIdx = Math.floor(this.randomFn() * totalTracks);
          if (prev !== undefined && nextIdx === prev) {
            nextIdx = (nextIdx + 1) % totalTracks;
          }
          offsetPosition = nextIdx;
          this.lastRandomOffset.set(rule.playlistUri, nextIdx);
        }
      }

      await this.api.startPlayback({
        deviceId,
        contextUri: rule.playlistUri,
        offsetPosition,
        offsetUri,
        positionMs
      });

      this.state.contextUri = rule.playlistUri;
      this.state.isPlaying = true;

      // Enable shuffle after starting playback when in random mode
      if (rule.playMode === 'random') {
        try {
          await this.api.setShuffle(true, deviceId);
        } catch {
          // Non-fatal if device ignores shuffle toggle
        }
      }
    }

    // 2. Apply volume adjustment (serialized AFTER /play to respect Spotify command order)
    if (rule.volumePercent !== null && targetDevice.supportsVolume) {
      await this.applyVolume(rule.volumePercent, deviceId, token);
    }

    this.state.lastError = null;
  }

  private async applyVolume(target: number, deviceId: string, token: number): Promise<void> {
    const clampedTarget = Math.max(0, Math.min(100, Math.round(target)));
    const start = this.state.volumePercent;

    if (
      this.volumeTransition === 'instant' ||
      start === null ||
      Math.abs(clampedTarget - start) < 12
    ) {
      if (start === clampedTarget) return;
      await this.api.setVolume(clampedTarget, deviceId);
      this.state.volumePercent = clampedTarget;
      return;
    }

    // Smooth 3-step ramp (~650ms total) to avoid jarring audio jumps without hitting rate limits
    const steps = [
      Math.round(start + (clampedTarget - start) * 0.35),
      Math.round(start + (clampedTarget - start) * 0.7),
      clampedTarget
    ];

    for (let i = 0; i < steps.length; i++) {
      if (token !== this.rampToken) return;
      await this.api.setVolume(steps[i], deviceId);
      this.state.volumePercent = steps[i];
      if (i < steps.length - 1) {
        await this.sleepFn(260);
      }
    }
  }
}
