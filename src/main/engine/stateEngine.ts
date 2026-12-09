import { STATE_COLORS } from '@shared/defaults';
import type {
  AppConfig,
  DrivingStateId,
  EngineSnapshot,
  GameId,
  NormalizedTelemetryFrame,
  PendingTransition,
  StateRule
} from '@shared/types';

export interface StateChangeIntent {
  game: GameId;
  rule: StateRule;
  isPlaylistChange: boolean;
  reason: string;
}

export interface EngineTickResult {
  snapshot: EngineSnapshot;
  intent: StateChangeIntent | null;
}

export class AdaptiveStateEngine {
  private activeGame: GameId = 'none';
  private activeState: DrivingStateId = 'idle';
  private activeStateLabel = 'Standby';
  private activeAccentColor = STATE_COLORS.idle;
  private activeRuleId: DrivingStateId | null = null;
  private activePlaylistUri: string | null = null;

  private manualOverrideState: DrivingStateId | null = null;

  private pendingRule: StateRule | null = null;
  private pendingStartedAtMs = 0;
  private pendingLastSeenAtMs = 0;

  private lastPlaylistSwitchAtMs: number | null = null;
  private lastSwitchAtMs: number | null = null;
  private lastActionSummary = 'Waiting for a supported game...';

  public reset(): void {
    this.activeGame = 'none';
    this.activeState = 'idle';
    this.activeStateLabel = 'Standby';
    this.activeAccentColor = STATE_COLORS.idle;
    this.activeRuleId = null;
    this.activePlaylistUri = null;
    this.manualOverrideState = null;
    this.clearPending();
    this.lastPlaylistSwitchAtMs = null;
    this.lastSwitchAtMs = null;
    this.lastActionSummary = 'Waiting for a supported game...';
  }

  public setManualOverride(state: DrivingStateId | null): void {
    this.manualOverrideState = state;
    if (state) {
      this.clearPending();
    }
  }

  public getManualOverride(): DrivingStateId | null {
    return this.manualOverrideState;
  }

  public syncExternalPlaylistUri(uri: string | null): void {
    if (uri) {
      this.activePlaylistUri = uri;
    }
  }

  private clearPending(): void {
    this.pendingRule = null;
    this.pendingStartedAtMs = 0;
    this.pendingLastSeenAtMs = 0;
  }

  public resolveRulesForGame(game: GameId, config: AppConfig): StateRule[] {
    if (game === 'none') return [];
    if (game === 'rl') {
      return [...config.profiles.rl.rules]
        .filter((r) => r.enabled && r.applicableGames.includes('rl'))
        .sort((a, b) => b.priority - a.priority);
    }

    const gameProfile = config.profiles[game];
    const sourceRules = gameProfile.useGlobalRacing
      ? config.profiles.global_racing.rules
      : gameProfile.rules;

    return [...sourceRules]
      .filter((r) => r.enabled && r.applicableGames.includes(game))
      .sort((a, b) => b.priority - a.priority);
  }

  private matchesRule(rule: StateRule, frame: NormalizedTelemetryFrame, config: AppConfig): boolean {
    const isCurrentlyActive = this.activeRuleId === rule.id;

    switch (rule.id) {
      case 'menu':
        return frame.inMenuOrPaused;

      case 'pit':
        return frame.inPitLane || frame.inPitBox;

      case 'weather_rain': {
        const minRain = rule.conditions.minRainLevel ?? 2;
        return !frame.inMenuOrPaused && frame.rainLevel >= minRain;
      }

      case 'drifting': {
        const minSpeed = rule.conditions.minDriftSpeedKmh ?? 40;
        const minDrift = rule.conditions.minDriftScore ?? 0.48;
        const driftThreshold = isCurrentlyActive ? Math.max(0.22, minDrift - 0.12) : minDrift;
        return (
          !frame.inMenuOrPaused &&
          frame.speedKmh >= minSpeed &&
          frame.driftScore >= driftThreshold
        );
      }

      case 'race_session': {
        const allowed = rule.conditions.sessionTypes ?? ['race', 'qualifying'];
        return !frame.inMenuOrPaused && allowed.includes(frame.sessionType);
      }

      case 'high_speed': {
        if (frame.inMenuOrPaused) return false;
        const enterKmh = rule.conditions.minSpeedKmh ?? 200;
        const hystKmh = Math.max(0, config.settings.speedHysteresisKmh);
        const exitKmh = Math.max(0, enterKmh - hystKmh);
        return isCurrentlyActive ? frame.speedKmh >= exitKmh : frame.speedKmh >= enterKmh;
      }

      case 'cruising':
        return !frame.inMenuOrPaused;

      case 'rl_menu':
        return frame.sessionType === 'rl_menu';
      case 'rl_freeplay':
        return frame.sessionType === 'rl_freeplay';
      case 'rl_match':
        return frame.sessionType === 'rl_match';
      case 'rl_replay':
        return frame.sessionType === 'rl_replay';
      case 'rl_overtime':
        return this.manualOverrideState === 'rl_overtime';

      default:
        return false;
    }
  }

  public tick(frame: NormalizedTelemetryFrame, config: AppConfig, nowMs = Date.now()): EngineTickResult {
    const cooldownTotalMs = Math.max(0, config.settings.playlistCooldownSeconds * 1000);

    // Handle game exit / idle
    if (frame.game === 'none') {
      if (this.activeGame !== 'none') {
        this.activeGame = 'none';
        this.activeState = 'idle';
        this.activeStateLabel = 'Standby';
        this.activeAccentColor = STATE_COLORS.idle;
        this.activeRuleId = null;
        this.manualOverrideState = null;
        this.clearPending();
        this.lastActionSummary = 'Game closed — returned to standby';
      }
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
        intent: null
      };
    }

    // If switched to a different game, clear previous pending state & game-specific override
    if (frame.game !== this.activeGame) {
      this.activeGame = frame.game;
      this.activeState = 'idle';
      this.activeStateLabel = 'Syncing...';
      this.activeAccentColor = STATE_COLORS.idle;
      this.activeRuleId = null;
      this.manualOverrideState = null;
      this.clearPending();
      this.lastPlaylistSwitchAtMs = null;
    }

    const rules = this.resolveRulesForGame(frame.game, config);

    // If auto-adapt is paused and no manual override, keep observing without committing changes
    if (!config.settings.autoAdaptEnabled && !this.manualOverrideState) {
      this.clearPending();
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
        intent: null
      };
    }

    // Check manual override first (instant commit, bypasses sustain & cooldown)
    if (this.manualOverrideState) {
      const overrideRule = rules.find((r) => r.id === this.manualOverrideState);
      if (overrideRule) {
        if (this.activeRuleId !== overrideRule.id) {
          const intent = this.commitRule(overrideRule, frame.game, nowMs, 'Manual hotkey override');
          return {
            snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
            intent
          };
        }
        return {
          snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
          intent: null
        };
      }
    }

    // Find highest-priority matching rule
    const candidate = rules.find((r) => this.matchesRule(r, frame, config)) ?? null;
    if (!candidate) {
      this.clearPending();
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
        intent: null
      };
    }

    // Already in this exact state
    if (candidate.id === this.activeRuleId) {
      // Allow a 450ms grace window if a pending transition briefly flickered back
      if (this.pendingRule && nowMs - this.pendingLastSeenAtMs > 450) {
        this.clearPending();
      }
      const pending = this.buildPendingSnapshot(nowMs, cooldownTotalMs);
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, pending),
        intent: null
      };
    }

    // New or continuing pending candidate
    if (!this.pendingRule) {
      this.pendingRule = candidate;
      this.pendingStartedAtMs = nowMs;
      this.pendingLastSeenAtMs = nowMs;
    } else if (this.pendingRule.id === candidate.id) {
      this.pendingRule = candidate; // Refresh latest rule values (e.g. edited thresholds)
      this.pendingLastSeenAtMs = nowMs;
    } else {
      // Higher priority candidate immediately replaces pending; otherwise use 450ms grace
      if (candidate.priority > this.pendingRule.priority || nowMs - this.pendingLastSeenAtMs > 450) {
        this.pendingRule = candidate;
        this.pendingStartedAtMs = nowMs;
        this.pendingLastSeenAtMs = nowMs;
      }
    }

    const activePending = this.pendingRule;
    const isInitialState = this.activeRuleId === null;
    const requiredSustainMs = isInitialState
      ? Math.min(500, activePending.sustainSeconds * 1000)
      : Math.max(0, activePending.sustainSeconds * 1000);
    const elapsedMs = Math.max(0, nowMs - this.pendingStartedAtMs);

    // 1. Check sustain delay
    if (elapsedMs < requiredSustainMs) {
      const pending: PendingTransition = {
        targetState: activePending.id,
        targetLabel: activePending.label,
        elapsedMs,
        requiredMs: requiredSustainMs,
        reason: 'sustain'
      };
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, pending),
        intent: null
      };
    }

    // 2. Check playlist switch cooldown
    const wantsNewPlaylist =
      activePending.playlistUri !== null && activePending.playlistUri !== this.activePlaylistUri;

    const canBypassCooldown =
      isInitialState || (!wantsNewPlaylist && activePending.bypassCooldownForVolumeOnly);

    const cooldownRemainingMs = this.getCooldownRemainingMs(nowMs, cooldownTotalMs);

    if (!canBypassCooldown && cooldownRemainingMs > 0) {
      const pending: PendingTransition = {
        targetState: activePending.id,
        targetLabel: activePending.label,
        elapsedMs: cooldownTotalMs - cooldownRemainingMs,
        requiredMs: cooldownTotalMs,
        reason: 'cooldown'
      };
      return {
        snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, pending),
        intent: null
      };
    }

    // 3. Commit state transition
    const intent = this.commitRule(activePending, frame.game, nowMs, 'Telemetry state change');
    return {
      snapshot: this.buildSnapshot(config, nowMs, cooldownTotalMs, null),
      intent
    };
  }

  private commitRule(
    rule: StateRule,
    game: GameId,
    nowMs: number,
    reason: string
  ): StateChangeIntent {
    const isPlaylistChange =
      rule.playlistUri !== null && rule.playlistUri !== this.activePlaylistUri;

    this.activeState = rule.id;
    this.activeStateLabel = rule.label;
    this.activeAccentColor = rule.accentColor || STATE_COLORS[rule.id];
    this.activeRuleId = rule.id;
    this.lastSwitchAtMs = nowMs;
    this.clearPending();

    if (isPlaylistChange && rule.playlistUri) {
      this.activePlaylistUri = rule.playlistUri;
      this.lastPlaylistSwitchAtMs = nowMs;
    }

    const parts: string[] = [rule.label];
    if (isPlaylistChange && rule.playlistName) {
      parts.push(`Playlist: ${rule.playlistName}`);
    } else if (rule.playlistUri === null) {
      parts.push('Volume only');
    }
    if (rule.volumePercent !== null) {
      parts.push(`Vol ${rule.volumePercent}%`);
    }
    this.lastActionSummary = parts.join(' · ');

    return {
      game,
      rule,
      isPlaylistChange,
      reason
    };
  }

  private getCooldownRemainingMs(nowMs: number, cooldownTotalMs: number): number {
    if (this.lastPlaylistSwitchAtMs === null || cooldownTotalMs <= 0) return 0;
    return Math.max(0, cooldownTotalMs - (nowMs - this.lastPlaylistSwitchAtMs));
  }

  private buildPendingSnapshot(nowMs: number, cooldownTotalMs: number): PendingTransition | null {
    if (!this.pendingRule) return null;
    const requiredMs = Math.max(0, this.pendingRule.sustainSeconds * 1000);
    const elapsedMs = Math.min(requiredMs, Math.max(0, nowMs - this.pendingStartedAtMs));
    if (elapsedMs < requiredMs) {
      return {
        targetState: this.pendingRule.id,
        targetLabel: this.pendingRule.label,
        elapsedMs,
        requiredMs,
        reason: 'sustain'
      };
    }
    const cd = this.getCooldownRemainingMs(nowMs, cooldownTotalMs);
    if (cd > 0) {
      return {
        targetState: this.pendingRule.id,
        targetLabel: this.pendingRule.label,
        elapsedMs: cooldownTotalMs - cd,
        requiredMs: cooldownTotalMs,
        reason: 'cooldown'
      };
    }
    return null;
  }

  private buildSnapshot(
    config: AppConfig,
    nowMs: number,
    cooldownTotalMs: number,
    pending: PendingTransition | null
  ): EngineSnapshot {
    return {
      activeGame: this.activeGame,
      activeState: this.activeState,
      activeStateLabel: this.activeStateLabel,
      activeAccentColor: this.activeAccentColor,
      activeRuleId: this.activeRuleId,
      autoAdaptEnabled: config.settings.autoAdaptEnabled,
      manualOverrideState: this.manualOverrideState,
      cooldownRemainingMs: this.getCooldownRemainingMs(nowMs, cooldownTotalMs),
      cooldownTotalMs,
      pending,
      lastSwitchAtMs: this.lastSwitchAtMs,
      lastActionSummary: this.lastActionSummary
    };
  }
}
