import crypto from 'crypto';
import http from 'http';
import { URL } from 'url';
import { shell } from 'electron';
import type { ConfigStore, StoredSpotifyTokens } from '../config/store';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';

export const SPOTIFY_SCOPES = [
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'playlist-read-private',
  'playlist-read-collaborative'
].join(' ');

function base64UrlEncode(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = base64UrlEncode(crypto.randomBytes(64));
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

function buildCallbackHtml(title: string, message: string, success: boolean): string {
  const accent = success ? '#1DB954' : '#FF3B30';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title} — RevSync</title>
<style>
  body { margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center;
    background: #090B10; color: #E2E8F0; font-family: 'Segoe UI', system-ui, sans-serif; }
  .card { max-width: 420px; padding: 32px; border-radius: 16px; background: #11151E;
    border: 1px solid #1F2636; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.65); }
  .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 11px;
    font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;
    background: ${accent}22; color: ${accent}; border: 1px solid ${accent}55; margin-bottom: 14px; }
  h1 { margin: 0 0 10px; font-size: 22px; color: #F8FAFC; }
  p { margin: 0; font-size: 14px; line-height: 1.5; color: #94A3B8; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">${success ? 'CONNECTED' : 'AUTH ERROR'}</div>
    <h1>${title}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}

export class SpotifyAuthManager {
  private store: ConfigStore;
  private tokens: StoredSpotifyTokens | null = null;
  private refreshPromise: Promise<string | null> | null = null;
  private activeServer: http.Server | null = null;

  constructor(store: ConfigStore) {
    this.store = store;
    this.tokens = store.loadSpotifyTokens();
  }

  public isConnected(): boolean {
    return Boolean(this.tokens?.refreshToken);
  }

  public disconnect(): void {
    this.tokens = null;
    this.store.clearSpotifyTokens();
    this.stopPendingServer();
  }

  private stopPendingServer(): void {
    if (this.activeServer) {
      try {
        this.activeServer.close();
      } catch {
        // ignore
      }
      this.activeServer = null;
    }
  }

  public getRedirectUri(port: number): string {
    // Spotify 2025/2026 policy strictly requires loopback IP literal 127.0.0.1 (not localhost)
    return `http://127.0.0.1:${port}/callback`;
  }

  public async connectInteractive(clientId: string, redirectPort: number): Promise<void> {
    const trimmedClientId = clientId.trim();
    if (!trimmedClientId) {
      throw new Error('Please enter your Spotify Client ID first.');
    }

    this.stopPendingServer();
    const { verifier, challenge } = generatePkcePair();
    const expectedState = base64UrlEncode(crypto.randomBytes(24));
    const redirectUri = this.getRedirectUri(redirectPort);

    const authCode = await new Promise<string>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        if (!req.url) return;
        const parsed = new URL(req.url, `http://127.0.0.1:${redirectPort}`);
        if (parsed.pathname !== '/callback') {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }

        const error = parsed.searchParams.get('error');
        const state = parsed.searchParams.get('state');
        const code = parsed.searchParams.get('code');

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(buildCallbackHtml('Authorization Cancelled', `Spotify returned: ${error}`, false));
          cleanup();
          reject(new Error(`Spotify authorization denied: ${error}`));
          return;
        }

        if (!code || state !== expectedState) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            buildCallbackHtml(
              'Verification Failed',
              'State mismatch or missing authorization code. Please retry from RevSync.',
              false
            )
          );
          cleanup();
          reject(new Error('OAuth state verification failed.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          buildCallbackHtml(
            'Spotify Linked to RevSync',
            'You are connected! You can close this browser tab and return to RevSync.',
            true
          )
        );
        cleanup();
        resolve(code);
      });

      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('Spotify login timed out after 3 minutes. Please try again.'));
      }, 180_000);

      const cleanup = () => {
        clearTimeout(timeout);
        this.stopPendingServer();
      };

      server.on('error', (err) => {
        cleanup();
        reject(
          new Error(
            `Could not bind callback server on 127.0.0.1:${redirectPort} (${err.message}).`
          )
        );
      });

      server.listen(redirectPort, '127.0.0.1', () => {
        this.activeServer = server;
        const authUrl = new URL(SPOTIFY_AUTHORIZE_URL);
        authUrl.searchParams.set('client_id', trimmedClientId);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('scope', SPOTIFY_SCOPES);
        authUrl.searchParams.set('state', expectedState);
        authUrl.searchParams.set('code_challenge_method', 'S256');
        authUrl.searchParams.set('code_challenge', challenge);
        void shell.openExternal(authUrl.toString());
      });
    });

    const tokenRes = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: trimmedClientId,
        grant_type: 'authorization_code',
        code: authCode,
        redirect_uri: redirectUri,
        code_verifier: verifier
      })
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`Spotify token exchange failed (${tokenRes.status}): ${errText}`);
    }

    const data = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      scope?: string;
    };

    this.tokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAtMs: Date.now() + data.expires_in * 1000,
      scope: data.scope ?? SPOTIFY_SCOPES
    };
    this.store.saveSpotifyTokens(this.tokens);
  }

  public async getValidAccessToken(clientId: string, forceRefresh = false): Promise<string | null> {
    if (!this.tokens) return null;
    const marginMs = 5 * 60 * 1000;
    if (!forceRefresh && Date.now() < this.tokens.expiresAtMs - marginMs) {
      return this.tokens.accessToken;
    }

    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.performRefresh(clientId).finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async performRefresh(clientId: string): Promise<string | null> {
    if (!this.tokens?.refreshToken || !clientId.trim()) return null;

    const res = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId.trim(),
        grant_type: 'refresh_token',
        refresh_token: this.tokens.refreshToken
      })
    });

    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        this.disconnect();
      }
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };

    this.tokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? this.tokens.refreshToken,
      expiresAtMs: Date.now() + data.expires_in * 1000,
      scope: data.scope ?? this.tokens.scope
    };
    this.store.saveSpotifyTokens(this.tokens);
    return this.tokens.accessToken;
  }
}
