import { describe, expect, it } from 'vitest';
import {
  ACC_GRAPHICS_SIZE,
  ACC_PHYSICS_SIZE,
  ACC_STATIC_SIZE,
  buildAccTelemetryFrame,
  parseAccGraphics,
  parseAccPhysics,
  parseAccStatic
} from '../src/main/telemetry/accParser';

function writeUtf16(buf: Buffer, offset: number, text: string): void {
  buf.write(text, offset, 'utf16le');
}

describe('accParser (ACC Shared Memory)', () => {
  it('parses physics, graphics, and static buffers accurately', () => {
    const phys = Buffer.alloc(ACC_PHYSICS_SIZE, 0);
    phys.writeInt32LE(42, 0); // packetId
    phys.writeFloatLE(0.9, 4); // gas
    phys.writeFloatLE(0.0, 8); // brake
    phys.writeInt32LE(5, 16); // ACC gear 5 => 4th gear
    phys.writeInt32LE(7650, 20); // rpms
    phys.writeFloatLE(242.5, 28); // speedKmh
    phys.writeFloatLE(0.2, 64); // rear left slip
    phys.writeFloatLE(0.2, 68); // rear right slip
    phys.writeInt32LE(0, 248); // pitLimiterOn

    const gfx = Buffer.alloc(ACC_GRAPHICS_SIZE, 0);
    gfx.writeInt32LE(42, 0); // packetId
    gfx.writeInt32LE(2, 4); // AC_LIVE
    gfx.writeInt32LE(2, 8); // AC_RACE
    gfx.writeInt32LE(0, 160); // isInPit
    gfx.writeInt32LE(0, 1236); // isInPitLane
    gfx.writeInt32LE(0, 1256); // isSetupMenuVisible
    gfx.writeInt32LE(4, 1556); // trackGripStatus
    gfx.writeInt32LE(4, 1560); // rainIntensity = HEAVY

    const stat = Buffer.alloc(ACC_STATIC_SIZE, 0);
    writeUtf16(stat, 68, 'porsche_992_gt3_r');
    writeUtf16(stat, 134, 'spa');
    stat.writeInt32LE(9250, 412); // maxRpm

    const p = parseAccPhysics(phys)!;
    const g = parseAccGraphics(gfx)!;
    const s = parseAccStatic(stat)!;
    const frame = buildAccTelemetryFrame(p, g, s, 5000);

    expect(frame.game).toBe('acc');
    expect(frame.inMenuOrPaused).toBe(false);
    expect(frame.speedKmh).toBeCloseTo(242.5, 1);
    expect(frame.gear).toBe(4);
    expect(frame.rpm).toBe(7650);
    expect(frame.maxRpm).toBe(9250);
    expect(frame.sessionType).toBe('race');
    expect(frame.weather).toBe('heavy_rain');
    expect(frame.rainLevel).toBe(4);
    expect(frame.carName).toBe('porsche_992_gt3_r');
    expect(frame.trackName).toBe('spa');
    expect(frame.inPitLane).toBe(false);
  });

  it('detects pit lane and pause/setup menu states', () => {
    const phys = Buffer.alloc(ACC_PHYSICS_SIZE, 0);
    phys.writeInt32LE(1, 248); // pitLimiterOn

    const gfx = Buffer.alloc(ACC_GRAPHICS_SIZE, 0);
    gfx.writeInt32LE(3, 4); // AC_PAUSE
    gfx.writeInt32LE(1, 1236); // isInPitLane

    const frame = buildAccTelemetryFrame(parseAccPhysics(phys)!, parseAccGraphics(gfx)!, null);
    expect(frame.inMenuOrPaused).toBe(true);
    expect(frame.inPitLane).toBe(true);
  });
});
