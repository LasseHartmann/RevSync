import { describe, expect, it, vi } from 'vitest';
import { createDefaultRacingRules } from '../src/shared/defaults';
import { SpotifyController } from '../src/main/spotify/controller';
import type { SpotifyApiClient } from '../src/main/spotify/client';

function createMockApi(): SpotifyApiClient & {
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    getCurrentUser: vi.fn(async () => ({ displayName: 'Lasse', product: 'premium' })),
    getDevices: vi.fn(async () => [
      {
        id: 'pc-desktop',
        name: 'Gaming PC',
        type: 'Computer',
        isActive: true,
        volumePercent: 60,
        supportsVolume: true
      }
    ]),
    getPlaybackState: vi.fn(async () => ({
      isPlaying: true,
      trackName: 'Nightcall',
      trackUri: 'spotify:track:abc',
      artistName: 'Kavinsky',
      albumArtUrl: null,
      contextUri: 'spotify:playlist:cruise123',
      progressMs: 42000,
      device: {
        id: 'pc-desktop',
        name: 'Gaming PC',
        type: 'Computer',
        isActive: true,
        volumePercent: 60,
        supportsVolume: true
      }
    })),
    getUserPlaylists: vi.fn(async () => [
      {
        id: 'fast999',
        uri: 'spotify:playlist:fast999',
        name: 'Apex Speed',
        ownerName: 'Lasse',
        trackCount: 40,
        imageUrl: null
      }
    ]),
    getPlaylistTrackCount: vi.fn(async () => 40),
    startPlayback: vi.fn(async (opts) => {
      calls.push(`play:${opts.contextUri}:pos=${opts.offsetPosition ?? 'none'}`);
    }),
    setShuffle: vi.fn(async (s) => {
      calls.push(`shuffle:${s}`);
    }),
    setVolume: vi.fn(async (v) => {
      calls.push(`vol:${v}`);
    })
  };
}

describe('SpotifyController', () => {
  it('picks a random track offset, enables shuffle, and ramps volume smoothly after play', async () => {
    const api = createMockApi();
    const ctrl = new SpotifyController(api, () => true, {
      sleepFn: async () => {},
      randomFn: () => 0.5 // index 20 of 40
    });

    await ctrl.refreshState();
    await ctrl.loadPlaylists();

    const highSpeed = createDefaultRacingRules().find((r) => r.id === 'high_speed')!;
    highSpeed.playlistUri = 'spotify:playlist:fast999';
    highSpeed.playlistName = 'Apex Speed';
    highSpeed.volumePercent = 90;
    highSpeed.playMode = 'random';

    await ctrl.applyRule(highSpeed);

    expect(api.calls[0]).toBe('play:spotify:playlist:fast999:pos=20');
    expect(api.calls[1]).toBe('shuffle:true');
    // Smooth 3-step ramp from 60 -> 90: 71, 81, 90
    expect(api.calls.slice(2)).toEqual(['vol:71', 'vol:81', 'vol:90']);
  });

  it('never restarts playback when the target rule uses the already-playing playlist or volume-only', async () => {
    const api = createMockApi();
    const ctrl = new SpotifyController(api, () => true, {
      sleepFn: async () => {}
    });
    ctrl.setPreferences(null, 'instant');
    await ctrl.refreshState();

    const menu = createDefaultRacingRules().find((r) => r.id === 'menu')!;
    menu.playlistUri = null; // Volume-only
    menu.volumePercent = 25;

    await ctrl.applyRule(menu);
    expect(api.startPlayback).not.toHaveBeenCalled();
    expect(api.calls).toEqual(['vol:25']);

    // Same playlist URI as already playing -> still no restart
    const cruise = createDefaultRacingRules().find((r) => r.id === 'cruising')!;
    cruise.playlistUri = 'spotify:playlist:cruise123';
    cruise.volumePercent = 70;

    await ctrl.applyRule(cruise);
    expect(api.startPlayback).not.toHaveBeenCalled();
    expect(api.calls).toEqual(['vol:25', 'vol:70']);
  });
});
