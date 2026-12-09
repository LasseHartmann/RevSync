import type { NormalizedTelemetryFrame, SessionType } from '@shared/types';

export type RlDetectedMode = 'rl_menu' | 'rl_freeplay' | 'rl_match' | 'rl_replay';

export interface RlParseResult {
  mode: RlDetectedMode;
  matchedLine: string;
  detail: string;
}

const MENU_PATTERNS: RegExp[] = [
  /LoadMap:\s*[^\s]*MENU_/i,
  /DevNet:\s*Browse:\s*[^\s]*MENU_/i,
  /LoadMap:\s*[^\s]*MainMenu/i,
  /PendingNetGame.*Failed/i,
  /ClientCloseConnection|UNetConnection::Close/i,
  /ReturnToMainMenu/i
];

const REPLAY_PATTERNS: RegExp[] = [
  /GameInfo_Replay/i,
  /LoadMap:.*Replay/i,
  /Browse:.*Replay/i,
  /Loading replay/i
];

const FREEPLAY_PATTERNS: RegExp[] = [
  /GameInfo_Tutorial/i,
  /Game=TAGame\.GameInfo_Tutorial_TA/i,
  /Freeplay/i,
  /Training/i,
  /LoadMap:.*\?.*Game=TAGame\.GameInfo_Tutorial/i,
  /Browse:.*\?.*Tutorial/i
];

const ONLINE_MATCH_PATTERNS: RegExp[] = [
  // Connecting to a dedicated game server IP:port
  /DevNet:\s*Browse:\s*\d{1,3}(?:\.\d{1,3}){3}:\d+/i,
  /LoadMap:\s*\d{1,3}(?:\.\d{1,3}){3}:\d+/i,
  /GameInfo_Soccar/i,
  /GameEvent_Soccar/i,
  /OnlineGame.*Join|Matchmaking.*Join|Joining.*Server/i,
  /LoadMap:.*(?:Stadium|Park|Utopia|Wasteland|NeoTokyo|Aquadome|Farmstead|SaltyShores|ForbiddenTemple|Beckwith|Mannfield|ChampionsField|UrbanCentral|DFH|Hoops|Dropshot|SnowDay).*(?:Online|Soccar|Hoops|Match|Tournament)/i
];

/**
 * Pure, stateless single-line classifier for Rocket League's Launch.log.
 * 100% passive log parsing — zero memory access, zero injection, EAC-safe.
 */
export function classifyRlLogLine(line: string): RlParseResult | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Only inspect relevant Unreal Engine map/net/game-state log lines
  const isCandidate =
    /LoadMap|Browse|Menu|Replay|Tutorial|Freeplay|Training|Soccar|OnlineGame|Matchmaking|CloseConnection|ReturnToMainMenu/i.test(
      trimmed
    );
  if (!isCandidate) return null;

  for (const re of MENU_PATTERNS) {
    if (re.test(trimmed)) {
      return { mode: 'rl_menu', matchedLine: trimmed, detail: 'Main Menu / Lobby' };
    }
  }

  for (const re of REPLAY_PATTERNS) {
    if (re.test(trimmed)) {
      return { mode: 'rl_replay', matchedLine: trimmed, detail: 'Replay Viewer' };
    }
  }

  for (const re of FREEPLAY_PATTERNS) {
    if (re.test(trimmed)) {
      return { mode: 'rl_freeplay', matchedLine: trimmed, detail: 'Free Play / Training' };
    }
  }

  for (const re of ONLINE_MATCH_PATTERNS) {
    if (re.test(trimmed)) {
      return { mode: 'rl_match', matchedLine: trimmed, detail: 'Active Match' };
    }
  }

  return null;
}

export class RlLogStateMachine {
  private mode: RlDetectedMode = 'rl_menu';
  private recentMatches: string[] = [];

  public reset(): void {
    this.mode = 'rl_menu';
    this.recentMatches = [];
  }

  public getMode(): RlDetectedMode {
    return this.mode;
  }

  public getRecentMatches(): string[] {
    return [...this.recentMatches];
  }

  public feedChunk(chunk: string): boolean {
    const lines = chunk.split(/\r?\n/);
    let changed = false;
    for (const line of lines) {
      const result = classifyRlLogLine(line);
      if (result) {
        if (result.mode !== this.mode) {
          this.mode = result.mode;
          changed = true;
        }
        const shortLine =
          result.matchedLine.length > 140
            ? `${result.matchedLine.slice(0, 137)}...`
            : result.matchedLine;
        this.recentMatches.push(`[${result.detail}] ${shortLine}`);
        if (this.recentMatches.length > 25) {
          this.recentMatches.shift();
        }
      }
    }
    return changed;
  }

  public toTelemetryFrame(logFound: boolean, timestampMs = Date.now()): NormalizedTelemetryFrame {
    const sessionType: SessionType = this.mode;
    return {
      game: 'rl',
      timestampMs,
      isTelemetryActive: logFound,
      sourceLabel: logFound ? 'Launch.log (EAC-Safe)' : 'Launch.log not found',
      inMenuOrPaused: this.mode === 'rl_menu',
      speedKmh: 0,
      rpm: 0,
      maxRpm: 8000,
      gear: 0,
      throttle: 0,
      brake: 0,
      isDrifting: false,
      driftScore: 0,
      slipAngleDeg: 0,
      sessionType,
      inPitLane: false,
      inPitBox: false,
      weather: 'unknown',
      rainLevel: 0
    };
  }
}
