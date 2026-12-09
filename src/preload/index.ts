import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppConfig,
  DrivingStateId,
  GlobalSettings,
  LiveAppSnapshot,
  ProfileScope,
  SimulatorInput,
  SpotifyPlaylistSummary,
  StateRule
} from '@shared/types';

export interface RevSyncApi {
  getConfig: () => Promise<AppConfig>;
  updateSettings: (patch: Partial<GlobalSettings>) => Promise<AppConfig>;
  updateProfile: (scope: ProfileScope, useGlobalRacing: boolean, rules: StateRule[]) => Promise<AppConfig>;
  resetConfig: () => Promise<AppConfig>;
  getLiveSnapshot: () => Promise<LiveAppSnapshot>;
  onLiveSnapshot: (callback: (snapshot: LiveAppSnapshot) => void) => () => void;
  setSimulator: (input: SimulatorInput) => Promise<void>;
  setManualOverride: (state: DrivingStateId | null) => Promise<void>;
  toggleAutoAdapt: (enabled: boolean) => Promise<AppConfig>;
  spotifyConnect: () => Promise<{ ok: boolean; error?: string }>;
  spotifyDisconnect: () => Promise<void>;
  spotifyGetPlaylists: () => Promise<{ ok: boolean; playlists: SpotifyPlaylistSummary[]; error?: string }>;
  spotifyRefreshState: () => Promise<void>;
  spotifySetDevice: (deviceId: string | null) => Promise<AppConfig>;
  spotifyTestRule: (rule: StateRule) => Promise<{ ok: boolean; error?: string }>;
  openExternal: (url: string) => Promise<void>;
}

const api: RevSyncApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateSettings: (patch) => ipcRenderer.invoke('config:updateSettings', patch),
  updateProfile: (scope, useGlobalRacing, rules) =>
    ipcRenderer.invoke('config:updateProfile', scope, useGlobalRacing, rules),
  resetConfig: () => ipcRenderer.invoke('config:reset'),
  getLiveSnapshot: () => ipcRenderer.invoke('live:getSnapshot'),
  onLiveSnapshot: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: LiveAppSnapshot) => callback(snapshot);
    ipcRenderer.on('live:snapshot', listener);
    return () => ipcRenderer.removeListener('live:snapshot', listener);
  },
  setSimulator: (input) => ipcRenderer.invoke('simulator:set', input),
  setManualOverride: (state) => ipcRenderer.invoke('engine:setOverride', state),
  toggleAutoAdapt: (enabled) => ipcRenderer.invoke('engine:toggleAutoAdapt', enabled),
  spotifyConnect: () => ipcRenderer.invoke('spotify:connect'),
  spotifyDisconnect: () => ipcRenderer.invoke('spotify:disconnect'),
  spotifyGetPlaylists: () => ipcRenderer.invoke('spotify:getPlaylists'),
  spotifyRefreshState: () => ipcRenderer.invoke('spotify:refreshState'),
  spotifySetDevice: (deviceId) => ipcRenderer.invoke('spotify:setDevice', deviceId),
  spotifyTestRule: (rule) => ipcRenderer.invoke('spotify:testRule', rule),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url)
};

contextBridge.exposeInMainWorld('revsync', api);
