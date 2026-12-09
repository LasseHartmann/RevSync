import React, { useMemo, useState } from 'react';
import { Disc3, Link2, RefreshCw, Search, Volume2, X } from 'lucide-react';
import { parseSpotifyPlaylistInput } from '@shared/helpers';
import type { SpotifyPlaylistSummary } from '@shared/types';

interface PlaylistPickerModalProps {
  open: boolean;
  ruleLabel: string;
  currentUri: string | null;
  playlists: SpotifyPlaylistSummary[];
  loading: boolean;
  onRefresh: () => void;
  onSelect: (uri: string | null, name: string | null, imageUrl?: string | null) => void;
  onClose: () => void;
}

export const PlaylistPickerModal: React.FC<PlaylistPickerModalProps> = ({
  open,
  ruleLabel,
  currentUri,
  playlists,
  loading,
  onRefresh,
  onSelect,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) => p.name.toLowerCase().includes(q) || p.ownerName.toLowerCase().includes(q)
    );
  }, [playlists, query]);

  if (!open) return null;

  const handleApplyManual = () => {
    const uri = parseSpotifyPlaylistInput(manualInput);
    if (!uri) {
      setManualError('Paste a valid Spotify playlist link (https://open.spotify.com/playlist/...) or URI.');
      return;
    }
    setManualError(null);
    onSelect(uri, 'Custom Spotify Playlist', null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="cockpit-card rounded-2xl w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-asphalt-700 flex items-center justify-between">
          <div>
            <div className="micro-label">Assign Spotify Playlist</div>
            <h3 className="font-display text-base font-bold text-white mt-0.5">{ruleLabel}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-asphalt-750 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 border-b border-asphalt-700/70">
          {/* Volume-only option */}
          <button
            onClick={() => {
              onSelect(null, null, null);
              onClose();
            }}
            className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition ${
              currentUri === null
                ? 'bg-signal-500/15 border-signal-500/50 text-white'
                : 'bg-asphalt-900/70 border-asphalt-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <div className="h-10 w-10 rounded-lg bg-asphalt-800 border border-asphalt-700 flex items-center justify-center text-signal-400 shrink-0">
              <Volume2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold">Keep Current Playlist (Volume Adjustment Only)</div>
              <div className="text-[11px] text-slate-400">
                Changes volume smoothly without interrupting the song currently playing.
              </div>
            </div>
          </button>

          {/* Search + Refresh */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your Spotify playlists..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-asphalt-900 border border-asphalt-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-ember-500/60"
              />
            </div>
            <button
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-asphalt-800 border border-asphalt-700 text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Playlist List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[200px]">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {loading
                ? 'Loading your Spotify library...'
                : 'No playlists found. Link Spotify first or paste a playlist link below.'}
            </div>
          ) : (
            filtered.map((pl) => {
              const selected = currentUri === pl.uri;
              return (
                <button
                  key={pl.id}
                  onClick={() => {
                    onSelect(pl.uri, pl.name, pl.imageUrl);
                    onClose();
                  }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition ${
                    selected
                      ? 'bg-ember-500/15 border-ember-500/50 text-white'
                      : 'bg-asphalt-900/50 border-transparent hover:border-asphalt-700 hover:bg-asphalt-800/80 text-slate-200'
                  }`}
                >
                  {pl.imageUrl ? (
                    <img
                      src={pl.imageUrl}
                      alt=""
                      className="h-10 w-10 rounded-lg object-cover border border-asphalt-700 shrink-0"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-lg bg-asphalt-800 border border-asphalt-700 flex items-center justify-center text-slate-500 shrink-0">
                      <Disc3 className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{pl.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {pl.ownerName} · {pl.trackCount} tracks
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Manual URI/URL paste fallback */}
        <div className="p-4 border-t border-asphalt-700/80 bg-asphalt-950/60 space-y-2">
          <div className="micro-label flex items-center gap-1.5">
            <Link2 className="h-3 w-3" />
            Or Paste Any Spotify Playlist Link / URI
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => {
                setManualInput(e.target.value);
                setManualError(null);
              }}
              placeholder="https://open.spotify.com/playlist/... or spotify:playlist:..."
              className="flex-1 px-3 py-2 rounded-xl bg-asphalt-900 border border-asphalt-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-signal-500/60"
            />
            <button
              onClick={handleApplyManual}
              className="px-3.5 py-2 rounded-xl bg-signal-500 hover:bg-signal-400 text-asphalt-950 font-bold text-xs transition"
            >
              Use Link
            </button>
          </div>
          {manualError && <div className="text-[11px] text-ember-400">{manualError}</div>}
        </div>
      </div>
    </div>
  );
};
