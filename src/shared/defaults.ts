import type { AppConfig, DrivingStateId, StateRule } from './types';

export const STATE_COLORS: Record<DrivingStateId, string> = {
  idle: '#64748B',
  menu: '#94A3B8',
  pit: '#EAB308',
  weather_rain: '#6366F1',
  drifting: '#F97316',
  race_session: '#A855F7',
  high_speed: '#FF3B30',
  cruising: '#38BDF8',
  rl_menu: '#94A3B8',
  rl_freeplay: '#38BDF8',
  rl_match: '#A855F7',
  rl_replay: '#EAB308',
  rl_overtime: '#F43F5E'
};

export function createDefaultRacingRules(): StateRule[] {
  return [
    {
      id: 'menu',
      label: 'Menus & Paused',
      description: 'Active whenever you pause, open the map, browse the garage, or sit in menus.',
      enabled: true,
      priority: 100,
      accentColor: STATE_COLORS.menu,
      applicableGames: ['fh5', 'fh6', 'acc'],
      conditions: {},
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 30,
      playMode: 'random',
      sustainSeconds: 2.5,
      bypassCooldownForVolumeOnly: true
    },
    {
      id: 'pit',
      label: 'Pit Lane & Pit Stop',
      description: 'Triggered when entering pit lane or stopping in your pit box (ACC).',
      enabled: true,
      priority: 90,
      accentColor: STATE_COLORS.pit,
      applicableGames: ['acc'],
      conditions: {},
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 40,
      playMode: 'random',
      sustainSeconds: 1.5,
      bypassCooldownForVolumeOnly: true
    },
    {
      id: 'weather_rain',
      label: 'Rain & Wet Track',
      description: 'Switches vibe when rainfall starts on track (ACC native weather; optional puddles in Forza).',
      enabled: true,
      priority: 80,
      accentColor: STATE_COLORS.weather_rain,
      applicableGames: ['acc', 'fh5', 'fh6'],
      conditions: {
        minRainLevel: 2
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 72,
      playMode: 'random',
      sustainSeconds: 5,
      bypassCooldownForVolumeOnly: false
    },
    {
      id: 'drifting',
      label: 'Drifting',
      description: 'Detected via sustained rear wheel slip and body slip angle above minimum speed.',
      enabled: true,
      priority: 70,
      accentColor: STATE_COLORS.drifting,
      applicableGames: ['fh5', 'fh6', 'acc'],
      conditions: {
        minDriftScore: 0.48,
        minDriftSpeedKmh: 40
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 88,
      playMode: 'random',
      sustainSeconds: 2.0,
      bypassCooldownForVolumeOnly: false
    },
    {
      id: 'race_session',
      label: 'Race & Qualifying',
      description: 'Triggers during official Race/Qualifying sessions (ACC) or active race events (FH5/FH6).',
      enabled: true,
      priority: 60,
      accentColor: STATE_COLORS.race_session,
      applicableGames: ['fh5', 'fh6', 'acc'],
      conditions: {
        sessionTypes: ['race', 'qualifying']
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 85,
      playMode: 'random',
      sustainSeconds: 3.5,
      bypassCooldownForVolumeOnly: false
    },
    {
      id: 'high_speed',
      label: 'High-Speed Driving',
      description: 'Activates above your configured km/h threshold with hysteresis protection.',
      enabled: true,
      priority: 50,
      accentColor: STATE_COLORS.high_speed,
      applicableGames: ['fh5', 'fh6', 'acc'],
      conditions: {
        minSpeedKmh: 200
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 90,
      playMode: 'random',
      sustainSeconds: 3.5,
      bypassCooldownForVolumeOnly: false
    },
    {
      id: 'cruising',
      label: 'Cruising',
      description: 'Default driving soundtrack when rolling below high-speed thresholds.',
      enabled: true,
      priority: 10,
      accentColor: STATE_COLORS.cruising,
      applicableGames: ['fh5', 'fh6', 'acc'],
      conditions: {},
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 68,
      playMode: 'random',
      sustainSeconds: 3.0,
      bypassCooldownForVolumeOnly: false
    }
  ];
}

export function createDefaultRocketLeagueRules(): StateRule[] {
  return [
    {
      id: 'rl_overtime',
      label: 'Overtime / Clutch Hype',
      description: 'Triggered instantly via your global hotkey (Ctrl+Alt+O) during intense matches.',
      enabled: true,
      priority: 100,
      accentColor: STATE_COLORS.rl_overtime,
      applicableGames: ['rl'],
      conditions: {},
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 95,
      playMode: 'random',
      sustainSeconds: 0.5,
      bypassCooldownForVolumeOnly: true
    },
    {
      id: 'rl_menu',
      label: 'Main Menu & Lobby',
      description: 'Detected automatically from Launch.log when returning to the main menu or lobby.',
      enabled: true,
      priority: 80,
      accentColor: STATE_COLORS.rl_menu,
      applicableGames: ['rl'],
      conditions: {
        sessionTypes: ['rl_menu']
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 45,
      playMode: 'random',
      sustainSeconds: 2.0,
      bypassCooldownForVolumeOnly: true
    },
    {
      id: 'rl_replay',
      label: 'Replay Viewer',
      description: 'Detected when reviewing saved match replays in Rocket League.',
      enabled: true,
      priority: 70,
      accentColor: STATE_COLORS.rl_replay,
      applicableGames: ['rl'],
      conditions: {
        sessionTypes: ['rl_replay']
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 40,
      playMode: 'random',
      sustainSeconds: 2.0,
      bypassCooldownForVolumeOnly: true
    },
    {
      id: 'rl_match',
      label: 'Online Match',
      description: 'Detected via EAC-safe Launch.log parsing when loading into an online or private match.',
      enabled: true,
      priority: 60,
      accentColor: STATE_COLORS.rl_match,
      applicableGames: ['rl'],
      conditions: {
        sessionTypes: ['rl_match']
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 85,
      playMode: 'random',
      sustainSeconds: 2.0,
      bypassCooldownForVolumeOnly: false
    },
    {
      id: 'rl_freeplay',
      label: 'Free Play & Training',
      description: 'Chill focus playlist while grinding mechanics in Free Play or Custom Training.',
      enabled: true,
      priority: 40,
      accentColor: STATE_COLORS.rl_freeplay,
      applicableGames: ['rl'],
      conditions: {
        sessionTypes: ['rl_freeplay']
      },
      playlistUri: null,
      playlistName: null,
      playlistImage: null,
      volumePercent: 72,
      playMode: 'random',
      sustainSeconds: 2.0,
      bypassCooldownForVolumeOnly: false
    }
  ];
}

export function createDefaultConfig(defaultRlLogPath = ''): AppConfig {
  return {
    version: 1,
    settings: {
      speedUnit: 'kmh',
      playlistCooldownSeconds: 25,
      speedHysteresisKmh: 20,
      defaultSustainSeconds: 3,
      volumeTransition: 'smooth',
      closeToTray: false,
      autoAdaptEnabled: true,
      forzaUdpPort: 20055,
      rlLogPath: defaultRlLogPath,
      spotifyClientId: '',
      spotifyRedirectPort: 43821,
      preferredDeviceId: null,
      hotkeys: {
        toggleAutoAdapt: 'CommandOrControl+Alt+P',
        rlOvertimeTrigger: 'CommandOrControl+Alt+O',
        clearOverride: 'CommandOrControl+Alt+R'
      }
    },
    profiles: {
      global_racing: {
        useGlobalRacing: false,
        rules: createDefaultRacingRules()
      },
      fh5: {
        useGlobalRacing: true,
        rules: createDefaultRacingRules()
      },
      fh6: {
        useGlobalRacing: true,
        rules: createDefaultRacingRules()
      },
      acc: {
        useGlobalRacing: true,
        rules: createDefaultRacingRules()
      },
      rl: {
        useGlobalRacing: false,
        rules: createDefaultRocketLeagueRules()
      }
    }
  };
}
