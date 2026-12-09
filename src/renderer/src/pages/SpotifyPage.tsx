import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Speaker
} from 'lucide-react';
import type { AppConfig, GlobalSettings, SpotifyPlaybackState } from '@shared/types';

interface SpotifyPageProps {
  config: AppConfig;
  spotify: SpotifyPlaybackState;
  playlistCount: number;
  onUpdateSettings: (patch: Partial<GlobalSettings>) => void;
  onConnect: () => Promise<{ ok: boolean; error?: string }>;
  onDisconnect: () => Promise<void>;
  onRefreshState: () => void;
  onRefreshPlaylists: () => void;
  onSelectDevice: (deviceId: string | null) => void;
}

export const SpotifyPage: React.FC<SpotifyPageProps> = ({
  config,
  spotify,
  playlistCount,
  onUpdateSettings,
  onConnect,
  onDisconnect,
  onRefreshState,
  onRefreshPlaylists,
  onSelectDevice
}) => {
  const [clientId, setClientId] = useState(config.settings.spotifyClientId);
  const [connecting, setConnecting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const redirectUri = `http://127.0.0.1:${config.settings.spotifyRedirectPort}/callback`;

  const handleCopyUri = async () => {
    await navigator.clipboard.writeText(redirectUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleConnect = async () => {
    setStatusError(null);
    const trimmed = clientId.trim();
    if (!trimmed) {
      setStatusError('Paste your Spotify Client ID before connecting.');
      return;
    }
    onUpdateSettings({ spotifyClientId: trimmed });
    setConnecting(true);
    try {
      const res = await onConnect();
      if (!res.ok) {
        setStatusError(res.error ?? 'Failed to connect to Spotify.');
      } else {
        onRefreshPlaylists();
      }
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <div className="micro-label">Audio Connection</div>
        <h1 className="font-display text-2xl font-extrabold text-white mt-0.5">
          Spotify Premium Link
        </h1>
      </div>

      {/* Connected Profile Card */}
      {spotify.connected && (
        <div className="cockpit-card rounded-2xl p-5 border-signal-500/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-signal-500/15 border border-signal-500/40 flex items-center justify-center text-signal-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-bold text-white">
                    {spotify.userDisplayName ?? 'Spotify Connected'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-signal-500/20 text-signal-400 border border-signal-500/40">
                    {spotify.userProduct === 'premium' ? 'Premium Verified' : 'Connected'}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {playlistCount > 0
                    ? `${playlistCount} playlists loaded and ready for rules.`
                    : 'Click Refresh Library to load your playlists.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onRefreshState();
                  onRefreshPlaylists();
                }}
                className="px-3 py-2 rounded-xl bg-asphalt-800 border border-asphalt-700 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                onClick={() => void onDisconnect()}
                className="px-3 py-2 rounded-xl bg-asphalt-800 border border-asphalt-700 hover:border-ember-500/50 text-xs font-semibold text-slate-300 hover:text-ember-400 flex items-center gap-1.5 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          </div>

          <div className="cockpit-well rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Speaker className="h-4 w-4 text-signal-400" />
              <span>Preferred Playback Device:</span>
            </div>
            <select
              value={config.settings.preferredDeviceId ?? ''}
              onChange={(e) => onSelectDevice(e.target.value || null)}
              className="bg-asphalt-900 border border-asphalt-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 min-w-[240px]"
            >
              <option value="">Auto-detect Active Device</option>
              {spotify.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.type}){d.isActive ? ' · Active' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Guided 3-Step Setup Card */}
      <div className="cockpit-card rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="micro-label">PKCE Secure OAuth Setup</div>
            <h2 className="font-display text-base font-bold text-white mt-0.5">
              Connect with Your Personal Spotify App
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-asphalt-800 border border-asphalt-700 text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-signal-400" />
            Tokens Encrypted (Windows DPAPI)
          </span>
        </div>

        <ol className="space-y-4 text-xs text-slate-300">
          <li className="cockpit-well rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white">1. Open Spotify Developer Dashboard</div>
              <p className="text-slate-400 mt-0.5">
                Click <strong>Create app</strong>, name it <span className="font-mono">RevSync</span>,
                and check <strong>Web API</strong>.
              </p>
            </div>
            <button
              onClick={() => void window.revsync.openExternal('https://developer.spotify.com/dashboard')}
              className="px-3 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-600 hover:border-signal-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition"
            >
              Open Dashboard
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </li>

          <li className="cockpit-well rounded-xl p-4 space-y-2">
            <div className="font-bold text-white">2. Add This Exact Redirect URI</div>
            <p className="text-slate-400">
              Spotify requires the numeric loopback IP <span className="font-mono text-slate-200">127.0.0.1</span>{' '}
              (do not use <span className="font-mono">localhost</span>).
            </p>
            <div className="flex items-center gap-2 pt-1">
              <code className="flex-1 px-3 py-2 rounded-lg bg-asphalt-950 border border-asphalt-700 font-mono text-xs text-signal-400 select-all">
                {redirectUri}
              </code>
              <button
                onClick={() => void handleCopyUri()}
                className="px-3 py-2 rounded-lg bg-asphalt-800 border border-asphalt-600 hover:text-white text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </li>

          <li className="cockpit-well rounded-xl p-4 space-y-3">
            <div className="font-bold text-white">3. Paste Your Client ID &amp; Authorize</div>
            <p className="text-slate-400">
              RevSync uses OAuth PKCE — your Client Secret is never needed.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Paste Spotify Client ID (32-character hex string)"
                className="flex-1 min-w-[240px] px-3 py-2 rounded-xl bg-asphalt-950 border border-asphalt-700 font-mono text-xs text-white placeholder-slate-500 focus:outline-none focus:border-signal-500"
              />
              <button
                disabled={connecting}
                onClick={() => void handleConnect()}
                className="px-4 py-2 rounded-xl bg-signal-500 hover:bg-signal-400 disabled:opacity-50 text-asphalt-950 font-bold text-xs inline-flex items-center gap-2 transition shadow-glowGreen"
              >
                <Link2 className="h-4 w-4" />
                {connecting
                  ? 'Waiting for Browser Login...'
                  : spotify.connected
                    ? 'Reconnect Spotify'
                    : 'Connect Spotify'}
              </button>
            </div>
            {statusError && (
              <div className="text-xs text-ember-400 bg-ember-500/10 border border-ember-500/30 rounded-lg px-3 py-2">
                {statusError}
              </div>
            )}
          </li>
        </ol>
      </div>
    </div>
  );
};
