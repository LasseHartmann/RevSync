import type { GameId, NormalizedTelemetryFrame } from './types';

export function createEmptyTelemetryFrame(game: GameId = 'none'): NormalizedTelemetryFrame {
  return {
    game,
    timestampMs: Date.now(),
    isTelemetryActive: false,
    sourceLabel: 'Waiting for signal',
    inMenuOrPaused: false,
    speedKmh: 0,
    rpm: 0,
    maxRpm: 8500,
    gear: 0,
    throttle: 0,
    brake: 0,
    isDrifting: false,
    driftScore: 0,
    slipAngleDeg: 0,
    sessionType: 'unknown',
    inPitLane: false,
    inPitBox: false,
    weather: 'unknown',
    rainLevel: 0,
    manualOverrideState: null
  };
}

export function formatSpeed(speedKmh: number, unit: 'kmh' | 'mph'): number {
  if (unit === 'mph') {
    return Math.round(speedKmh * 0.621371);
  }
  return Math.round(speedKmh);
}

export function formatGear(gear: number): string {
  if (gear < 0) return 'R';
  if (gear === 0) return 'N';
  return String(gear);
}

export function parseSpotifyPlaylistInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct URI: spotify:playlist:37i9dQZF1DXcBWIGoYBM5M
  const uriMatch = /^spotify:playlist:([a-zA-Z0-9]+)$/.exec(trimmed);
  if (uriMatch) {
    return `spotify:playlist:${uriMatch[1]}`;
  }

  // URL: https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=...
  const urlMatch = /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([a-zA-Z0-9]+)/i.exec(trimmed);
  if (urlMatch) {
    return `spotify:playlist:${urlMatch[1]}`;
  }

  return null;
}
