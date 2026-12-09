import type { GameId, NormalizedTelemetryFrame, SessionType, WeatherCondition } from '@shared/types';

export const FORZA_HORIZON_PACKET_SIZE = 324;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface ForzaRawMetrics {
  isRaceOn: boolean;
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  throttle: number;
  brake: number;
  handbrake: number;
  slipAngleDeg: number;
  driftScore: number;
  isDrifting: boolean;
  sessionType: SessionType;
  weather: WeatherCondition;
  rainLevel: number;
}

/**
 * Pure Little-Endian binary parser for Forza Horizon 5 & Forza Horizon 6
 * 324-byte "Car Dash" Data Out UDP packets.
 */
export function parseForzaPacket(buffer: Buffer): ForzaRawMetrics | null {
  if (buffer.length < 323) {
    return null;
  }

  const isRaceOn = buffer.readInt32LE(0) === 1;
  const maxRpm = Math.max(0, buffer.readFloatLE(8));
  const rpm = Math.max(0, buffer.readFloatLE(16));

  const velX = buffer.readFloatLE(32); // Local lateral m/s
  const velZ = buffer.readFloatLE(40); // Local longitudinal m/s
  const angularVelY = buffer.readFloatLE(48); // Yaw rate rad/s

  const slipRatioRL = Math.abs(buffer.readFloatLE(92));
  const slipRatioRR = Math.abs(buffer.readFloatLE(96));

  const puddleFL = buffer.readFloatLE(132);
  const puddleFR = buffer.readFloatLE(136);
  const puddleRL = buffer.readFloatLE(140);
  const puddleRR = buffer.readFloatLE(144);

  const slipAngleRL = Math.abs(buffer.readFloatLE(172));
  const slipAngleRR = Math.abs(buffer.readFloatLE(176));

  const speedMs = Math.max(0, buffer.readFloatLE(256));
  const speedKmh = speedMs * 3.6;

  const currentRaceTime = buffer.readFloatLE(308);
  const lapNumber = buffer.readUInt16LE(312);
  const racePosition = buffer.readUInt8(314);
  const accelByte = buffer.readUInt8(315);
  const brakeByte = buffer.readUInt8(316);
  const handbrakeByte = buffer.readUInt8(318);
  const gearByte = buffer.readUInt8(319);

  const throttle = clamp(accelByte / 255, 0, 1);
  const brake = clamp(brakeByte / 255, 0, 1);
  const handbrake = clamp(handbrakeByte / 255, 0, 1);

  // Forza Gear byte: 0 = Reverse, 1..10 = Forward gears, 11 = Neutral
  let gear = 0;
  if (gearByte === 0) gear = -1;
  else if (gearByte >= 1 && gearByte <= 10) gear = gearByte;
  else gear = 0;

  // Drift heuristic combining vehicle velocity slip angle, rear tire slip, and yaw rate
  let slipAngleDeg = 0;
  if (speedKmh >= 18) {
    slipAngleDeg = (Math.atan2(Math.abs(velX), Math.max(Math.abs(velZ), 0.75)) * 180) / Math.PI;
  }

  const avgRearSlipRatio = (slipRatioRL + slipRatioRR) * 0.5;
  const avgRearSlipAngle = (slipAngleRL + slipAngleRR) * 0.5;

  const angleFactor = clamp((slipAngleDeg - 10) / 26, 0, 1);
  const tireFactor = clamp((Math.max(avgRearSlipRatio, avgRearSlipAngle) - 0.65) / 1.15, 0, 1);
  const yawFactor = clamp((Math.abs(angularVelY) - 0.3) / 1.2, 0, 1);
  const engagement = throttle > 0.12 || handbrake > 0.2 ? 1.0 : 0.65;

  const driftScore =
    isRaceOn && speedKmh >= 25
      ? clamp((angleFactor * 0.52 + tireFactor * 0.33 + yawFactor * 0.15) * engagement, 0, 1)
      : 0;

  const isDrifting = driftScore >= 0.45 && speedKmh >= 35;

  // Event vs Free Roam heuristic
  let sessionType: SessionType = 'freeroam';
  if (!isRaceOn) {
    sessionType = 'unknown';
  } else if (racePosition > 0 || currentRaceTime > 0 || lapNumber > 0) {
    sessionType = 'race';
  }

  // Wet surface estimate from wheel puddle depth (Forza has no explicit weather enum)
  const avgPuddle = (puddleFL + puddleFR + puddleRL + puddleRR) / 4;
  let weather: WeatherCondition = 'dry';
  let rainLevel = 0;
  if (avgPuddle > 0.35) {
    weather = 'heavy_rain';
    rainLevel = 3;
  } else if (avgPuddle > 0.08) {
    weather = 'light_rain';
    rainLevel = 2;
  }

  return {
    isRaceOn,
    speedKmh,
    rpm,
    maxRpm: maxRpm > 0 ? maxRpm : 8500,
    gear,
    throttle,
    brake,
    handbrake,
    slipAngleDeg,
    driftScore,
    isDrifting,
    sessionType,
    weather,
    rainLevel
  };
}

export function buildForzaTelemetryFrame(
  game: Extract<GameId, 'fh5' | 'fh6'>,
  metrics: ForzaRawMetrics,
  timestampMs = Date.now()
): NormalizedTelemetryFrame {
  return {
    game,
    timestampMs,
    isTelemetryActive: true,
    sourceLabel: 'UDP Data Out',
    inMenuOrPaused: !metrics.isRaceOn,
    speedKmh: metrics.speedKmh,
    rpm: metrics.rpm,
    maxRpm: metrics.maxRpm,
    gear: metrics.gear,
    throttle: metrics.throttle,
    brake: metrics.brake,
    isDrifting: metrics.isDrifting,
    driftScore: metrics.driftScore,
    slipAngleDeg: metrics.slipAngleDeg,
    sessionType: metrics.sessionType,
    inPitLane: false,
    inPitBox: false,
    weather: metrics.weather,
    rainLevel: metrics.rainLevel
  };
}
