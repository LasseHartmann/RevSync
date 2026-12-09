import { describe, expect, it } from 'vitest';
import {
  FORZA_HORIZON_PACKET_SIZE,
  buildForzaTelemetryFrame,
  parseForzaPacket
} from '../src/main/telemetry/forzaParser';

function makeForzaBuffer(overrides: {
  isRaceOn?: number;
  maxRpm?: number;
  rpm?: number;
  velX?: number;
  velZ?: number;
  yawRate?: number;
  slipRatioRear?: number;
  slipAngleRear?: number;
  puddle?: number;
  speedMs?: number;
  raceTime?: number;
  racePos?: number;
  accel?: number;
  handbrake?: number;
  gear?: number;
}): Buffer {
  const buf = Buffer.alloc(FORZA_HORIZON_PACKET_SIZE, 0);
  buf.writeInt32LE(overrides.isRaceOn ?? 1, 0);
  buf.writeFloatLE(overrides.maxRpm ?? 8500, 8);
  buf.writeFloatLE(overrides.rpm ?? 5200, 16);
  buf.writeFloatLE(overrides.velX ?? 0, 32);
  buf.writeFloatLE(overrides.velZ ?? 30, 40);
  buf.writeFloatLE(overrides.yawRate ?? 0, 48);
  buf.writeFloatLE(overrides.slipRatioRear ?? 0.1, 92);
  buf.writeFloatLE(overrides.slipRatioRear ?? 0.1, 96);
  buf.writeFloatLE(overrides.puddle ?? 0, 132);
  buf.writeFloatLE(overrides.puddle ?? 0, 136);
  buf.writeFloatLE(overrides.puddle ?? 0, 140);
  buf.writeFloatLE(overrides.puddle ?? 0, 144);
  buf.writeFloatLE(overrides.slipAngleRear ?? 0.05, 172);
  buf.writeFloatLE(overrides.slipAngleRear ?? 0.05, 176);
  buf.writeFloatLE(overrides.speedMs ?? 30, 256);
  buf.writeFloatLE(overrides.raceTime ?? 0, 308);
  buf.writeUInt8(overrides.racePos ?? 0, 314);
  buf.writeUInt8(overrides.accel ?? 200, 315);
  buf.writeUInt8(overrides.handbrake ?? 0, 318);
  buf.writeUInt8(overrides.gear ?? 4, 319);
  return buf;
}

describe('forzaParser (FH5 & FH6 324-byte Car Dash)', () => {
  it('rejects packets shorter than 323 bytes', () => {
    expect(parseForzaPacket(Buffer.alloc(232))).toBeNull();
  });

  it('decodes speed (m/s -> km/h), RPM, gear, and free roam correctly', () => {
    const buf = makeForzaBuffer({
      isRaceOn: 1,
      speedMs: 60, // 216 km/h
      rpm: 7100,
      maxRpm: 9000,
      gear: 5
    });
    const parsed = parseForzaPacket(buf);
    expect(parsed).not.toBeNull();
    expect(parsed!.speedKmh).toBeCloseTo(216, 1);
    expect(parsed!.rpm).toBeCloseTo(7100, 1);
    expect(parsed!.gear).toBe(5);
    expect(parsed!.sessionType).toBe('freeroam');
    expect(parsed!.isDrifting).toBe(false);
  });

  it('detects paused/menu state when IsRaceOn is 0', () => {
    const buf = makeForzaBuffer({ isRaceOn: 0, speedMs: 0 });
    const parsed = parseForzaPacket(buf)!;
    const frame = buildForzaTelemetryFrame('fh6', parsed, 1000);
    expect(frame.inMenuOrPaused).toBe(true);
    expect(frame.game).toBe('fh6');
  });

  it('detects drifting from high lateral slip angle + rear wheel slip + yaw rate', () => {
    const buf = makeForzaBuffer({
      isRaceOn: 1,
      speedMs: 25, // 90 km/h
      velX: 16,
      velZ: 19,
      yawRate: 1.4,
      slipRatioRear: 1.8,
      slipAngleRear: 0.9,
      accel: 240
    });
    const parsed = parseForzaPacket(buf)!;
    expect(parsed.slipAngleDeg).toBeGreaterThan(30);
    expect(parsed.driftScore).toBeGreaterThan(0.6);
    expect(parsed.isDrifting).toBe(true);
  });

  it('distinguishes active race events from free roam', () => {
    const buf = makeForzaBuffer({
      isRaceOn: 1,
      racePos: 3,
      raceTime: 42.5
    });
    const parsed = parseForzaPacket(buf)!;
    expect(parsed.sessionType).toBe('race');
  });

  it('estimates wet surface from puddle depth', () => {
    const buf = makeForzaBuffer({ puddle: 0.5 });
    const parsed = parseForzaPacket(buf)!;
    expect(parsed.weather).toBe('heavy_rain');
    expect(parsed.rainLevel).toBe(3);
  });
});
