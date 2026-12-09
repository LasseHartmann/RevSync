import type { NormalizedTelemetryFrame, SessionType, WeatherCondition } from '@shared/types';

export const ACC_PHYSICS_SIZE = 280;
export const ACC_GRAPHICS_SIZE = 1588;
export const ACC_STATIC_SIZE = 420;

export interface AccPhysicsData {
  packetId: number;
  gas: number;
  brake: number;
  gear: number; // Normalized: -1 = R, 0 = N, 1..6+ = forward
  rpms: number;
  speedKmh: number;
  velX: number;
  velZ: number;
  avgRearWheelSlip: number;
  pitLimiterOn: boolean;
}

export interface AccGraphicsData {
  packetId: number;
  status: number; // 0=OFF, 1=REPLAY, 2=LIVE, 3=PAUSE
  session: number; // -1=UNK, 0=PRACTICE, 1=QUALIFY, 2=RACE, 3=HOTLAP, 4=TIME_ATTACK, 5=DRIFT, 6=DRAG
  isInPit: boolean;
  isInPitLane: boolean;
  isSetupMenuVisible: boolean;
  trackGripStatus: number;
  rainIntensity: number; // 0=NO_RAIN, 1=DRIZZLE, 2=LIGHT, 3=MEDIUM, 4=HEAVY, 5=THUNDERSTORM
}

export interface AccStaticData {
  carModel: string;
  track: string;
  maxRpm: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function readUtf16String(buf: Buffer, offset: number, charCount: number): string {
  const byteLen = charCount * 2;
  if (offset + byteLen > buf.length) return '';
  const slice = buf.subarray(offset, offset + byteLen);
  const str = slice.toString('utf16le');
  const nullIdx = str.indexOf('\0');
  return (nullIdx >= 0 ? str.slice(0, nullIdx) : str).trim();
}

export function parseAccPhysics(buf: Buffer): AccPhysicsData | null {
  if (buf.length < 256) return null;

  const packetId = buf.readInt32LE(0);
  const gas = clamp(buf.readFloatLE(4), 0, 1);
  const brake = clamp(buf.readFloatLE(8), 0, 1);
  const rawGear = buf.readInt32LE(16); // ACC: 0=R, 1=N, 2=1st...
  const rpms = Math.max(0, buf.readInt32LE(20));
  const speedKmh = Math.max(0, buf.readFloatLE(28));
  const velX = buf.readFloatLE(32);
  const velZ = buf.readFloatLE(40);
  const slipRL = Math.abs(buf.readFloatLE(64));
  const slipRR = Math.abs(buf.readFloatLE(68));
  const pitLimiterOn = buf.readInt32LE(248) !== 0;

  return {
    packetId,
    gas,
    brake,
    gear: rawGear - 1,
    rpms,
    speedKmh,
    velX,
    velZ,
    avgRearWheelSlip: (slipRL + slipRR) * 0.5,
    pitLimiterOn
  };
}

export function parseAccGraphics(buf: Buffer): AccGraphicsData | null {
  if (buf.length < 1564) return null;

  const packetId = buf.readInt32LE(0);
  const status = buf.readInt32LE(4);
  const session = buf.readInt32LE(8);
  const isInPit = buf.readInt32LE(160) !== 0;
  const isInPitLane = buf.readInt32LE(1236) !== 0;
  const isSetupMenuVisible = buf.readInt32LE(1256) !== 0;
  const trackGripStatus = buf.readInt32LE(1556);
  const rainIntensity = clamp(buf.readInt32LE(1560), 0, 5);

  return {
    packetId,
    status,
    session,
    isInPit,
    isInPitLane,
    isSetupMenuVisible,
    trackGripStatus,
    rainIntensity
  };
}

export function parseAccStatic(buf: Buffer): AccStaticData | null {
  if (buf.length < 416) return null;

  const carModel = readUtf16String(buf, 68, 33);
  const track = readUtf16String(buf, 134, 33);
  const maxRpm = Math.max(0, buf.readInt32LE(412));

  return {
    carModel,
    track,
    maxRpm: maxRpm > 0 ? maxRpm : 8500
  };
}

export function mapAccSession(sessionEnum: number): SessionType {
  switch (sessionEnum) {
    case 0:
      return 'practice';
    case 1:
      return 'qualifying';
    case 2:
      return 'race';
    case 3:
    case 4:
      return 'hotlap';
    default:
      return 'unknown';
  }
}

export function mapAccWeather(rainIntensity: number): WeatherCondition {
  if (rainIntensity <= 0) return 'dry';
  if (rainIntensity <= 2) return 'light_rain';
  return 'heavy_rain';
}

export function buildAccTelemetryFrame(
  physics: AccPhysicsData,
  graphics: AccGraphicsData,
  staticData: AccStaticData | null,
  timestampMs = Date.now()
): NormalizedTelemetryFrame {
  // AC_LIVE = 2; OFF(0), REPLAY(1), PAUSE(3), or setup menu visible => menu/paused
  const inMenuOrPaused = graphics.status !== 2 || graphics.isSetupMenuVisible;

  const inPitLane = graphics.isInPitLane || physics.pitLimiterOn;
  const inPitBox = graphics.isInPit;

  // Drift estimation from rear wheel slip in ACC
  const driftScore =
    !inMenuOrPaused && !inPitLane && physics.speedKmh >= 35
      ? clamp((physics.avgRearWheelSlip - 0.85) / 2.2, 0, 1)
      : 0;

  return {
    game: 'acc',
    timestampMs,
    isTelemetryActive: true,
    sourceLabel: 'Shared Memory (acpmf)',
    inMenuOrPaused,
    speedKmh: physics.speedKmh,
    rpm: physics.rpms,
    maxRpm: staticData?.maxRpm ?? 8500,
    gear: physics.gear,
    throttle: physics.gas,
    brake: physics.brake,
    isDrifting: driftScore >= 0.45 && physics.speedKmh >= 40,
    driftScore,
    slipAngleDeg: driftScore * 30,
    sessionType: mapAccSession(graphics.session),
    inPitLane,
    inPitBox,
    weather: mapAccWeather(graphics.rainIntensity),
    rainLevel: graphics.rainIntensity,
    carName: staticData?.carModel || undefined,
    trackName: staticData?.track || undefined
  };
}
