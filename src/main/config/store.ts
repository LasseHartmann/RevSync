import fs from 'fs';
import path from 'path';
import os from 'os';
import { app, safeStorage } from 'electron';
import { createDefaultConfig } from '@shared/defaults';
import type { AppConfig, GlobalSettings, ProfileScope, StateRule } from '@shared/types';

export interface StoredSpotifyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  scope: string;
}

export function getDefaultRlLogPath(): string {
  return path.join(os.homedir(), 'Documents', 'My Games', 'Rocket League', 'TAGame', 'Logs', 'Launch.log');
}

export class ConfigStore {
  private configPath: string;
  private tokenPath: string;
  private config: AppConfig;

  constructor(baseDir?: string) {
    const dir = baseDir ?? app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    this.configPath = path.join(dir, 'revsync-config.json');
    this.tokenPath = path.join(dir, 'revsync-spotify.dat');
    this.config = this.loadConfig();
  }

  private loadConfig(): AppConfig {
    const defaults = createDefaultConfig(getDefaultRlLogPath());
    try {
      if (!fs.existsSync(this.configPath)) {
        this.writeConfigFile(defaults);
        return defaults;
      }
      const raw = fs.readFileSync(this.configPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppConfig>;

      const merged: AppConfig = {
        version: defaults.version,
        settings: {
          ...defaults.settings,
          ...(parsed.settings ?? {}),
          hotkeys: {
            ...defaults.settings.hotkeys,
            ...(parsed.settings?.hotkeys ?? {})
          }
        },
        profiles: {
          global_racing: parsed.profiles?.global_racing ?? defaults.profiles.global_racing,
          fh5: parsed.profiles?.fh5 ?? defaults.profiles.fh5,
          fh6: parsed.profiles?.fh6 ?? defaults.profiles.fh6,
          acc: parsed.profiles?.acc ?? defaults.profiles.acc,
          rl: parsed.profiles?.rl ?? defaults.profiles.rl
        }
      };

      if (!merged.settings.rlLogPath) {
        merged.settings.rlLogPath = getDefaultRlLogPath();
      }
      return merged;
    } catch {
      this.writeConfigFile(defaults);
      return defaults;
    }
  }

  private writeConfigFile(cfg: AppConfig): void {
    fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), 'utf-8');
  }

  public getConfig(): AppConfig {
    return structuredClone(this.config);
  }

  public updateSettings(patch: Partial<GlobalSettings>): AppConfig {
    this.config = {
      ...this.config,
      settings: {
        ...this.config.settings,
        ...patch,
        hotkeys: {
          ...this.config.settings.hotkeys,
          ...(patch.hotkeys ?? {})
        }
      }
    };
    this.writeConfigFile(this.config);
    return this.getConfig();
  }

  public updateProfile(scope: ProfileScope, useGlobalRacing: boolean, rules: StateRule[]): AppConfig {
    this.config = {
      ...this.config,
      profiles: {
        ...this.config.profiles,
        [scope]: {
          useGlobalRacing: scope === 'global_racing' || scope === 'rl' ? false : useGlobalRacing,
          rules
        }
      }
    };
    this.writeConfigFile(this.config);
    return this.getConfig();
  }

  public resetToDefaults(): AppConfig {
    const existingClientId = this.config.settings.spotifyClientId;
    const defaults = createDefaultConfig(getDefaultRlLogPath());
    defaults.settings.spotifyClientId = existingClientId;
    this.config = defaults;
    this.writeConfigFile(this.config);
    return this.getConfig();
  }

  public saveSpotifyTokens(tokens: StoredSpotifyTokens): void {
    const json = JSON.stringify(tokens);
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const encrypted = safeStorage.encryptString(json);
        fs.writeFileSync(this.tokenPath, encrypted);
        return;
      }
    } catch {
      // Fallback below
    }
    fs.writeFileSync(this.tokenPath, Buffer.from(json, 'utf-8'));
  }

  public loadSpotifyTokens(): StoredSpotifyTokens | null {
    try {
      if (!fs.existsSync(this.tokenPath)) return null;
      const raw = fs.readFileSync(this.tokenPath);
      let jsonStr: string;
      if (safeStorage.isEncryptionAvailable()) {
        try {
          jsonStr = safeStorage.decryptString(raw);
        } catch {
          jsonStr = raw.toString('utf-8');
        }
      } else {
        jsonStr = raw.toString('utf-8');
      }
      const parsed = JSON.parse(jsonStr) as StoredSpotifyTokens;
      if (!parsed.accessToken || !parsed.refreshToken) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  public clearSpotifyTokens(): void {
    try {
      if (fs.existsSync(this.tokenPath)) {
        fs.unlinkSync(this.tokenPath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}
