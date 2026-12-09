import React from 'react';
import {
  AlertTriangle,
  Disc3,
  Link2,
  RefreshCw,
  Speaker,
  Volume2
} from 'lucide-react';
import type { SpotifyPlaybackState } from '@shared/types';

interface NowPlayingCardProps {
  spotify: SpotifyPlaybackState;
  preferredDeviceId: string | null;
  onSelectDevice: (deviceId: string | null) => void;
  onRefresh: () => void;
  onGoToSpotify: () => void;
}

export const NowPlayingCard: React.FC<NowPlayingCardProps> = ({
  spotify,
  preferredDeviceId,
  onSelectDevice,
  onRefresh,
  onGoToSpotify
}) => {
  if (!spotify.connected) {
    return (
      <div className="cockpit-card rounded-2xl p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="micro-label">Spotify Output</div>
            <h2 className="font-display text-lg font-bold text-slate-100 mt-0.5">
              Connect Your Account
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-asphalt-750 border border-asphalt-600 text-slate-400">
            Not Linked
          </span>
        </div>

        <div className="cockpit-well rounded-xl p-5 flex flex-col items-center text-center gap-3">
          <div className="h-12 w-12 rounded-full bg-signal-500/15 border border-signal-500/35 flex items-center justify-center text-signal-400">
            <Disc3 className="h-6 w-6" />
          </div>
          <p className="text-xs text-slate-400 max-w-[270px] leading-relaxed">
            Link your Spotify Premium account to automatically switch playlists and adapt volume as
            you drive or queue up.
          </p>
          <button
            onClick={onGoToSpotify}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-signal-500 hover:bg-signal-400 text-asphalt-950 font-bold text-xs transition shadow-glowGreen"
          >
            <Link2 className="h-3.5 w-3.5" />
            Link Spotify Account
          </button>
        </div>
      </div>
    );
  }

  const vol = spotify.volumePercent ?? 0;

  return (
    <div className="cockpit-card rounded-2xl p-5 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="micro-label flex items-center gap-2">
            Spotify Live Output
            {spotify.isPlaying && (
              <span className="inline-flex items-end gap-[2px] h-3">
                <span className="w-[2.5px] h-full bg-signal-500 rounded-sm eq-bar" />
                <span className="w-[2.5px] h-full bg-signal-500 rounded-sm eq-bar eq-bar-2" />
                <span className="w-[2.5px] h-full bg-signal-500 rounded-sm eq-bar eq-bar-3" />
                <span className="w-[2.5px] h-full bg-signal-500 rounded-sm eq-bar eq-bar-4" />
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {spotify.userDisplayName ?? 'Spotify Connected'}
          </div>
        </div>
        <button
          onClick={onRefresh}
          title="Refresh Spotify playback & devices"
          className="p-2 rounded-lg bg-asphalt-800 border border-asphalt-700 text-slate-400 hover:text-white hover:border-asphalt-600 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Track Info */}
      <div className="cockpit-well rounded-xl p-3.5 flex items-center gap-3.5">
        {spotify.albumArtUrl ? (
          <img
            src={spotify.albumArtUrl}
            alt="Album art"
            className="h-14 w-14 rounded-lg object-cover border border-asphalt-700 shrink-0"
          />
        ) : (
          <div className="h-14 w-14 rounded-lg bg-asphalt-800 border border-asphalt-700 flex items-center justify-center text-slate-500 shrink-0">
            <Disc3 className="h-6 w-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold text-sm text-white truncate">
            {spotify.trackName ?? 'Nothing playing yet'}
          </div>
          <div className="text-xs text-slate-400 truncate mt-0.5">
            {spotify.artistName ?? 'Open Spotify on your PC to start playback'}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Volume2 className="h-3.5 w-3.5 text-signal-400 shrink-0" />
            <div className="h-1.5 flex-1 rounded-full bg-asphalt-750 overflow-hidden">
              <div
                className="h-full rounded-full bg-signal-500 transition-all duration-300"
                style={{ width: `${vol}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-300 w-8 text-right">
              {spotify.volumePercent !== null ? `${vol}%` : '--'}
            </span>
          </div>
        </div>
      </div>

      {/* Active Playback Device Selector */}
      <div className="flex items-center gap-2">
        <Speaker className="h-4 w-4 text-slate-400 shrink-0" />
        <select
          value={preferredDeviceId ?? ''}
          onChange={(e) => onSelectDevice(e.target.value || null)}
          className="flex-1 bg-asphalt-900 border border-asphalt-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-signal-500/70"
        >
          <option value="">
            Auto ({spotify.activeDevice?.name ?? 'Active Spotify Device'})
          </option>
          {spotify.devices.map((dev) => (
            <option key={dev.id} value={dev.id}>
              {dev.name} ({dev.type}){dev.isActive ? ' · Active' : ''}
            </option>
          ))}
        </select>
      </div>

      {spotify.lastError && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-snug">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>{spotify.lastError}</span>
        </div>
      )}
    </div>
  );
};
