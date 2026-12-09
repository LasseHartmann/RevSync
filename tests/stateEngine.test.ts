import { describe, expect, it } from 'vitest';
import { createDefaultConfig } from '../src/shared/defaults';
import { createEmptyTelemetryFrame } from '../src/shared/helpers';
import { AdaptiveStateEngine } from '../src/main/engine/stateEngine';
import { matchSupportedGame } from '../src/main/telemetry/processWatcher';
import type { AppConfig, NormalizedTelemetryFrame } from '../src/shared/types';

function makeRacingConfig(): AppConfig {
  const cfg = createDefaultConfig();
  cfg.settings.playlistCooldownSeconds = 20;
  cfg.settings.speedHysteresisKmh = 20;

  const rules = cfg.profiles.global_racing.rules;
  for (const r of rules) {
    if (r.id === 'cruising') {
      r.playlistUri = 'spotify:playlist:cruise';
      r.playlistName = 'Chill Cruise';
      r.volumePercent = 65;
      r.sustainSeconds = 2;
    }
    if (r.id === 'high_speed') {
      r.playlistUri = 'spotify:playlist:fast';
      r.playlistName = 'Apex Speed';
      r.volumePercent = 90;
      r.conditions.minSpeedKmh = 200;
      r.sustainSeconds = 3;
    }
    if (r.id === 'drifting') {
      r.playlistUri = 'spotify:playlist:drift';
      r.playlistName = 'Phonk Drift';
      r.volumePercent = 88;
      r.sustainSeconds = 2;
    }
    if (r.id === 'menu') {
      r.playlistUri = null; // Volume-only
      r.volumePercent = 25;
      r.sustainSeconds = 1;
      r.bypassCooldownForVolumeOnly = true;
    }
  }
  return cfg;
}

function makeFrame(patch: Partial<NormalizedTelemetryFrame>): NormalizedTelemetryFrame {
  return {
    ...createEmptyTelemetryFrame('fh6'),
    isTelemetryActive: true,
    sessionType: 'freeroam',
    speedKmh: 100,
    ...patch
  };
}

describe('AdaptiveStateEngine anti-flapping & priority', () => {
  it('prevents flapping when speed oscillates around the high-speed threshold using hysteresis', () => {
    const engine = new AdaptiveStateEngine();
    const cfg = makeRacingConfig();

    // Start cruising (initial commit after 500ms warm-up)
    engine.tick(makeFrame({ speedKmh: 110 }), cfg, 0);
    const initial = engine.tick(makeFrame({ speedKmh: 110 }), cfg, 600);
    expect(initial.intent?.rule.id).toBe('cruising');

    // Wait past 20s cooldown, accelerate to 210 km/h and hold for 3s sustain
    engine.tick(makeFrame({ speedKmh: 210 }), cfg, 25_000);
    const midSustain = engine.tick(makeFrame({ speedKmh: 210 }), cfg, 26_500);
    expect(midSustain.intent).toBeNull();
    expect(midSustain.snapshot.pending?.reason).toBe('sustain');

    const fastCommit = engine.tick(makeFrame({ speedKmh: 210 }), cfg, 28_100);
    expect(fastCommit.intent?.rule.id).toBe('high_speed');

    // Speed fluctuates between 190 and 205 km/h (above 200 - 20 = 180 exit band) -> MUST stay high_speed
    const dip1 = engine.tick(makeFrame({ speedKmh: 192 }), cfg, 50_000);
    const dip2 = engine.tick(makeFrame({ speedKmh: 185 }), cfg, 55_000);
    expect(dip1.intent).toBeNull();
    expect(dip2.intent).toBeNull();
    expect(dip2.snapshot.activeState).toBe('high_speed');

    // Drop cleanly below 180 km/h hysteresis exit and sustain for 2s -> switches back to cruising
    engine.tick(makeFrame({ speedKmh: 165 }), cfg, 56_000);
    const backToCruise = engine.tick(makeFrame({ speedKmh: 165 }), cfg, 58_100);
    expect(backToCruise.intent?.rule.id).toBe('cruising');
  });

  it('enforces playlist cooldown while allowing volume-only menu ducking to bypass cooldown', () => {
    const engine = new AdaptiveStateEngine();
    const cfg = makeRacingConfig();

    // Commit initial cruising playlist at t=600
    engine.tick(makeFrame({ speedKmh: 100 }), cfg, 0);
    const c1 = engine.tick(makeFrame({ speedKmh: 100 }), cfg, 600);
    expect(c1.intent?.rule.id).toBe('cruising');

    // Try switching to drifting playlist 5s later (inside 20s cooldown)
    engine.tick(makeFrame({ speedKmh: 90, driftScore: 0.8 }), cfg, 5_000);
    const blockedByCooldown = engine.tick(makeFrame({ speedKmh: 90, driftScore: 0.8 }), cfg, 7_500);
    expect(blockedByCooldown.intent).toBeNull();
    expect(blockedByCooldown.snapshot.pending?.reason).toBe('cooldown');

    // Pause game into Menus (volume-only, bypassCooldownForVolumeOnly = true) -> commits after 1s sustain!
    engine.tick(makeFrame({ inMenuOrPaused: true, speedKmh: 0 }), cfg, 8_000);
    const menuDuck = engine.tick(makeFrame({ inMenuOrPaused: true, speedKmh: 0 }), cfg, 9_200);
    expect(menuDuck.intent?.rule.id).toBe('menu');
    expect(menuDuck.intent?.isPlaylistChange).toBe(false);
    expect(menuDuck.intent?.rule.volumePercent).toBe(25);
  });

  it('supports instant manual override for Rocket League Overtime hotkey', () => {
    const engine = new AdaptiveStateEngine();
    const cfg = createDefaultConfig();

    const rlFrame = createEmptyTelemetryFrame('rl');
    rlFrame.isTelemetryActive = true;
    rlFrame.sessionType = 'rl_match';

    engine.tick(rlFrame, cfg, 0);
    engine.tick(rlFrame, cfg, 600);
    expect(engine.tick(rlFrame, cfg, 700).snapshot.activeState).toBe('rl_match');

    engine.setManualOverride('rl_overtime');
    const overtime = engine.tick(rlFrame, cfg, 800);
    expect(overtime.intent?.rule.id).toBe('rl_overtime');
    expect(overtime.snapshot.activeState).toBe('rl_overtime');
  });

  it('matches supported game executable names case-insensitively', () => {
    expect(matchSupportedGame(['explorer.exe', 'ForzaHorizon6.exe']).game).toBe('fh6');
    expect(matchSupportedGame(['AC2-Win64-Shipping.exe']).game).toBe('acc');
    expect(matchSupportedGame(['RocketLeague.exe']).game).toBe('rl');
    expect(matchSupportedGame(['notepad.exe']).game).toBe('none');
  });
});
