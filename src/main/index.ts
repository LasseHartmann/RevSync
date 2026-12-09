import path from 'path';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import type {
  AppConfig,
  DrivingStateId,
  GlobalSettings,
  LiveAppSnapshot,
  ProfileScope,
  SimulatorInput,
  StateRule
} from '@shared/types';
import { ConfigStore } from './config/store';
import { TelemetryManager } from './telemetry/manager';
import { AdaptiveStateEngine } from './engine/stateEngine';
import { SpotifyAuthManager } from './spotify/auth';
import { HttpSpotifyApiClient } from './spotify/client';
import { SpotifyController } from './spotify/controller';

// Custom minimal SVG app icon encoded as Data URL for Tray & Window
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#090B10"/>
  <rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#1F2636" stroke-width="2"/>
  <path d="M14 42 A20 20 0 1 1 50 42" fill="none" stroke="#1F2636" stroke-width="6" stroke-linecap="round"/>
  <path d="M14 42 A20 20 0 0 1 44 16" fill="none" stroke="#FF3B30" stroke-width="6" stroke-linecap="round"/>
  <line x1="32" y1="36" x2="46" y2="21" stroke="#F8FAFC" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="32" cy="36" r="4.5" fill="#FF3B30"/>
  <circle cx="49" cy="46" r="5" fill="#1DB954"/>
</svg>`;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let loopTimer: NodeJS.Timeout | null = null;

let store: ConfigStore;
let telemetry: TelemetryManager;
let engine: AdaptiveStateEngine;
let spotifyAuth: SpotifyAuthManager;
let spotifyCtrl: SpotifyController;
let latestSnapshot: LiveAppSnapshot | null = null;

function createAppIcon() {
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(ICON_SVG).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl);
}

function registerHotkeys(cfg: AppConfig): void {
  globalShortcut.unregisterAll();

  const tryRegister = (accelerator: string, handler: () => void) => {
    if (!accelerator.trim()) return;
    try {
      globalShortcut.register(accelerator, handler);
    } catch {
      // Ignore invalid or occupied shortcut
    }
  };

  tryRegister(cfg.settings.hotkeys.toggleAutoAdapt, () => {
    const current = store.getConfig();
    store.updateSettings({ autoAdaptEnabled: !current.settings.autoAdaptEnabled });
  });

  tryRegister(cfg.settings.hotkeys.rlOvertimeTrigger, () => {
    const cur = engine.getManualOverride();
    engine.setManualOverride(cur === 'rl_overtime' ? null : 'rl_overtime');
  });

  tryRegister(cfg.settings.hotkeys.clearOverride, () => {
    engine.setManualOverride(null);
  });
}

function syncTray(cfg: AppConfig): void {
  if (!cfg.settings.closeToTray) {
    if (tray) {
      tray.destroy();
      tray = null;
    }
    return;
  }
  if (tray) return;

  tray = new Tray(createAppIcon().resize({ width: 16, height: 16 }));
  tray.setToolTip('RevSync — Adaptive Game Audio');
  const rebuildMenu = () => {
    const current = store.getConfig();
    const menu = Menu.buildFromTemplate([
      {
        label: 'Open RevSync',
        click: () => {
          mainWindow?.show();
          mainWindow?.focus();
        }
      },
      {
        label: current.settings.autoAdaptEnabled ? 'Pause Auto-Adapt' : 'Resume Auto-Adapt',
        click: () => {
          store.updateSettings({ autoAdaptEnabled: !current.settings.autoAdaptEnabled });
          rebuildMenu();
        }
      },
      { type: 'separator' },
      {
        label: 'Quit RevSync',
        click: () => {
          isQuitting = true;
          app.quit();
        }
      }
    ]);
    tray?.setContextMenu(menu);
  };
  rebuildMenu();
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 960,
    minHeight: 650,
    show: false,
    backgroundColor: '#090B10',
    icon: createAppIcon(),
    title: 'RevSync',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#090B10',
      symbolColor: '#94A3B8',
      height: 40
    },
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', (event) => {
    const cfg = store.getConfig();
    // Default behavior (closeToTray === false): quit completely so app stops running
    if (cfg.settings.closeToTray && !isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

function runTick(): void {
  const now = Date.now();
  const cfg = store.getConfig();
  const frame = telemetry.getActiveFrame(now);
  const spotifyState = spotifyCtrl.getState();

  // Keep state engine aware of currently playing external playlist context
  engine.syncExternalPlaylistUri(spotifyState.contextUri);

  const { snapshot: engineSnap, intent } = engine.tick(frame, cfg, now);
  if (intent && spotifyState.connected) {
    void spotifyCtrl.applyRule(intent.rule);
  }

  latestSnapshot = {
    telemetry: frame,
    engine: engineSnap,
    spotify: spotifyState,
    diagnostics: telemetry.getDiagnostics()
  };

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('live:snapshot', latestSnapshot);
  }
}

function setupIpc(): void {
  ipcMain.handle('config:get', () => store.getConfig());

  ipcMain.handle('config:updateSettings', (_e, patch: Partial<GlobalSettings>) => {
    const updated = store.updateSettings(patch);
    telemetry.updateSettings(updated.settings.forzaUdpPort, updated.settings.rlLogPath);
    spotifyCtrl.setPreferences(
      updated.settings.preferredDeviceId,
      updated.settings.volumeTransition
    );
    registerHotkeys(updated);
    syncTray(updated);
    return updated;
  });

  ipcMain.handle(
    'config:updateProfile',
    (_e, scope: ProfileScope, useGlobalRacing: boolean, rules: StateRule[]) => {
      return store.updateProfile(scope, useGlobalRacing, rules);
    }
  );

  ipcMain.handle('config:reset', () => {
    const reset = store.resetToDefaults();
    telemetry.updateSettings(reset.settings.forzaUdpPort, reset.settings.rlLogPath);
    spotifyCtrl.setPreferences(reset.settings.preferredDeviceId, reset.settings.volumeTransition);
    registerHotkeys(reset);
    syncTray(reset);
    return reset;
  });

  ipcMain.handle('live:getSnapshot', () => {
    if (!latestSnapshot) runTick();
    return latestSnapshot;
  });

  ipcMain.handle('simulator:set', (_e, input: SimulatorInput) => {
    telemetry.setSimulator(input);
    if (!input.enabled) {
      engine.setManualOverride(null);
    }
    runTick();
  });

  ipcMain.handle('engine:setOverride', (_e, state: DrivingStateId | null) => {
    engine.setManualOverride(state);
    runTick();
  });

  ipcMain.handle('engine:toggleAutoAdapt', (_e, enabled: boolean) => {
    const updated = store.updateSettings({ autoAdaptEnabled: enabled });
    runTick();
    return updated;
  });

  ipcMain.handle('spotify:connect', async () => {
    const cfg = store.getConfig();
    try {
      await spotifyAuth.connectInteractive(
        cfg.settings.spotifyClientId,
        cfg.settings.spotifyRedirectPort
      );
      await spotifyCtrl.refreshState();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('spotify:disconnect', async () => {
    spotifyAuth.disconnect();
    spotifyCtrl.clearStateOnDisconnect();
    runTick();
  });

  ipcMain.handle('spotify:getPlaylists', async () => {
    try {
      const playlists = await spotifyCtrl.loadPlaylists();
      return { ok: true, playlists };
    } catch (err) {
      return {
        ok: false,
        playlists: [],
        error: err instanceof Error ? err.message : String(err)
      };
    }
  });

  ipcMain.handle('spotify:refreshState', async () => {
    await spotifyCtrl.refreshState();
    runTick();
  });

  ipcMain.handle('spotify:setDevice', (_e, deviceId: string | null) => {
    const updated = store.updateSettings({ preferredDeviceId: deviceId });
    spotifyCtrl.setPreferences(deviceId, updated.settings.volumeTransition);
    return updated;
  });

  ipcMain.handle('spotify:testRule', async (_e, rule: StateRule) => {
    try {
      await spotifyCtrl.applyRule(rule);
      await spotifyCtrl.refreshState();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    store = new ConfigStore();
    const cfg = store.getConfig();

    telemetry = new TelemetryManager(cfg.settings.forzaUdpPort, cfg.settings.rlLogPath);
    engine = new AdaptiveStateEngine();
    spotifyAuth = new SpotifyAuthManager(store);

    const spotifyApi = new HttpSpotifyApiClient((forceRefresh) =>
      spotifyAuth.getValidAccessToken(store.getConfig().settings.spotifyClientId, forceRefresh)
    );
    spotifyCtrl = new SpotifyController(spotifyApi, () => spotifyAuth.isConnected());
    spotifyCtrl.setPreferences(cfg.settings.preferredDeviceId, cfg.settings.volumeTransition);

    setupIpc();
    registerHotkeys(cfg);
    syncTray(cfg);
    createWindow();

    telemetry.start();
    spotifyCtrl.startPolling(4500);
    loopTimer = setInterval(runTick, 100); // 10 Hz live engine & UI push
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (loopTimer) clearInterval(loopTimer);
    telemetry?.stop();
    spotifyCtrl?.stopPolling();
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    const cfg = store?.getConfig();
    if (!cfg?.settings.closeToTray || isQuitting) {
      app.quit();
    }
  });
}
