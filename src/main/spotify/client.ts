import type { SpotifyDevice, SpotifyPlaylistSummary } from '@shared/types';

export interface SpotifyRawPlayback {
  isPlaying: boolean;
  trackName: string | null;
  trackUri: string | null;
  artistName: string | null;
  albumArtUrl: string | null;
  contextUri: string | null;
  progressMs: number;
  device: SpotifyDevice | null;
}

export interface SpotifyUserProfile {
  displayName: string;
  product: string;
}

export interface SpotifyApiClient {
  getCurrentUser: () => Promise<SpotifyUserProfile>;
  getDevices: () => Promise<SpotifyDevice[]>;
  getPlaybackState: () => Promise<SpotifyRawPlayback | null>;
  getUserPlaylists: () => Promise<SpotifyPlaylistSummary[]>;
  getPlaylistTrackCount: (playlistId: string) => Promise<number | null>;
  startPlayback: (opts: {
    deviceId?: string | null;
    contextUri: string;
    offsetPosition?: number;
    offsetUri?: string;
    positionMs?: number;
  }) => Promise<void>;
  setShuffle: (state: boolean, deviceId?: string | null) => Promise<void>;
  setVolume: (volumePercent: number, deviceId?: string | null) => Promise<void>;
}

const API_BASE = 'https://api.spotify.com/v1';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class HttpSpotifyApiClient implements SpotifyApiClient {
  private getToken: (forceRefresh?: boolean) => Promise<string | null>;

  constructor(getToken: (forceRefresh?: boolean) => Promise<string | null>) {
    this.getToken = getToken;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    attempt = 0
  ): Promise<{ status: number; data: T | null }> {
    const token = await this.getToken(attempt === 1);
    if (!token) {
      throw new Error('Spotify is not connected.');
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    if (res.status === 401 && attempt === 0) {
      return this.request<T>(method, path, body, 1);
    }

    if (res.status === 429 && attempt < 2) {
      const retrySec = Number(res.headers.get('Retry-After') ?? '2');
      await sleep(Math.min(10_000, Math.max(1000, retrySec * 1000)));
      return this.request<T>(method, path, body, attempt + 1);
    }

    if (res.status === 204) {
      return { status: 204, data: null };
    }

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { error?: { message?: string; reason?: string } };
        if (errJson.error?.message) {
          detail = `${errJson.error.message}${errJson.error.reason ? ` (${errJson.error.reason})` : ''}`;
        }
      } catch {
        // ignore parse error
      }
      throw new Error(`Spotify API error: ${detail}`);
    }

    const text = await res.text();
    if (!text) {
      return { status: res.status, data: null };
    }
    return { status: res.status, data: JSON.parse(text) as T };
  }

  public async getCurrentUser(): Promise<SpotifyUserProfile> {
    const { data } = await this.request<{ display_name?: string; id?: string; product?: string }>(
      'GET',
      '/me'
    );
    return {
      displayName: data?.display_name || data?.id || 'Spotify User',
      product: data?.product || 'unknown'
    };
  }

  public async getDevices(): Promise<SpotifyDevice[]> {
    const { data } = await this.request<{
      devices?: Array<{
        id: string | null;
        name: string;
        type: string;
        is_active: boolean;
        volume_percent: number | null;
        supports_volume?: boolean;
      }>;
    }>('GET', '/me/player/devices');

    return (data?.devices ?? [])
      .filter((d): d is typeof d & { id: string } => Boolean(d.id))
      .map((d) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        isActive: d.is_active,
        volumePercent: d.volume_percent,
        supportsVolume: d.supports_volume !== false
      }));
  }

  public async getPlaybackState(): Promise<SpotifyRawPlayback | null> {
    const { status, data } = await this.request<{
      is_playing?: boolean;
      progress_ms?: number;
      context?: { uri?: string } | null;
      item?: {
        name?: string;
        uri?: string;
        artists?: Array<{ name: string }>;
        album?: { images?: Array<{ url: string }> };
      } | null;
      device?: {
        id: string | null;
        name: string;
        type: string;
        is_active: boolean;
        volume_percent: number | null;
        supports_volume?: boolean;
      } | null;
    }>('GET', '/me/player');

    if (status === 204 || !data) return null;

    const dev = data.device?.id
      ? {
          id: data.device.id,
          name: data.device.name,
          type: data.device.type,
          isActive: data.device.is_active,
          volumePercent: data.device.volume_percent,
          supportsVolume: data.device.supports_volume !== false
        }
      : null;

    return {
      isPlaying: Boolean(data.is_playing),
      trackName: data.item?.name ?? null,
      trackUri: data.item?.uri ?? null,
      artistName: data.item?.artists?.map((a) => a.name).join(', ') ?? null,
      albumArtUrl: data.item?.album?.images?.[0]?.url ?? null,
      contextUri: data.context?.uri ?? null,
      progressMs: data.progress_ms ?? 0,
      device: dev
    };
  }

  public async getUserPlaylists(): Promise<SpotifyPlaylistSummary[]> {
    const collected: SpotifyPlaylistSummary[] = [];
    let offset = 0;
    const limit = 50;

    while (offset < 150) {
      const { data } = await this.request<{
        items?: Array<{
          id: string;
          uri: string;
          name: string;
          owner?: { display_name?: string };
          tracks?: { total?: number };
          images?: Array<{ url: string }> | null;
        } | null>;
        next?: string | null;
      }>('GET', `/me/playlists?limit=${limit}&offset=${offset}`);

      const items = (data?.items ?? []).filter((x): x is NonNullable<typeof x> => Boolean(x?.id));
      for (const item of items) {
        collected.push({
          id: item.id,
          uri: item.uri,
          name: item.name,
          ownerName: item.owner?.display_name ?? 'Spotify',
          trackCount: item.tracks?.total ?? 0,
          imageUrl: item.images?.[0]?.url ?? null
        });
      }
      if (!data?.next || items.length < limit) break;
      offset += limit;
    }

    return collected;
  }

  public async getPlaylistTrackCount(playlistId: string): Promise<number | null> {
    try {
      const { data } = await this.request<{ tracks?: { total?: number } }>(
        'GET',
        `/playlists/${encodeURIComponent(playlistId)}?fields=tracks.total`
      );
      return typeof data?.tracks?.total === 'number' ? data.tracks.total : null;
    } catch {
      return null;
    }
  }

  public async startPlayback(opts: {
    deviceId?: string | null;
    contextUri: string;
    offsetPosition?: number;
    offsetUri?: string;
    positionMs?: number;
  }): Promise<void> {
    const q = opts.deviceId ? `?device_id=${encodeURIComponent(opts.deviceId)}` : '';
    const body: Record<string, unknown> = {
      context_uri: opts.contextUri
    };
    if (opts.offsetUri) {
      body.offset = { uri: opts.offsetUri };
    } else if (typeof opts.offsetPosition === 'number') {
      body.offset = { position: opts.offsetPosition };
    }
    if (typeof opts.positionMs === 'number' && opts.positionMs > 0) {
      body.position_ms = Math.floor(opts.positionMs);
    }
    await this.request('PUT', `/me/player/play${q}`, body);
  }

  public async setShuffle(state: boolean, deviceId?: string | null): Promise<void> {
    const params = new URLSearchParams({ state: state ? 'true' : 'false' });
    if (deviceId) params.set('device_id', deviceId);
    await this.request('PUT', `/me/player/shuffle?${params.toString()}`);
  }

  public async setVolume(volumePercent: number, deviceId?: string | null): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(volumePercent)));
    const params = new URLSearchParams({ volume_percent: String(clamped) });
    if (deviceId) params.set('device_id', deviceId);
    await this.request('PUT', `/me/player/volume?${params.toString()}`);
  }
}
