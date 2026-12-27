import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Request, Response } from 'express';

const TIKTOK_AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TIKTOK_TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const TIKTOK_REVOKE_URL = 'https://open.tiktokapis.com/v2/oauth/revoke/';
const TIKTOK_USER_INFO_URL = 'https://open.tiktokapis.com/v2/user/info/';
const TIKTOK_VIDEO_LIST_URL = 'https://open.tiktokapis.com/v2/video/list/';
const TIKTOK_CREATOR_INFO_URL = 'https://open.tiktokapis.com/v2/post/publish/creator_info/query/';
const TIKTOK_DIRECT_POST_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/video/init/';
const TIKTOK_INBOX_UPLOAD_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
const TIKTOK_PUBLISH_STATUS_URL = 'https://open.tiktokapis.com/v2/post/publish/status/fetch/';
const TIKTOK_OEMBED_URL = 'https://www.tiktok.com/oembed';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;
const DEFAULT_SCOPES = 'user.info.basic,user.info.profile,user.info.stats,video.list';
const UPLOAD_SCOPES = ['video.publish', 'video.upload'];
const SINGLE_CHUNK_MAX_BYTES = 64 * 1024 * 1024;
const MULTIPART_CHUNK_BYTES = 10 * 1024 * 1024;

export const TIKTOK_STATE_COOKIE_NAME = 'oauth_state_nonce';
export const TIKTOK_SESSION_COOKIE_NAME = 'oauth_session';

const ALLOWED_TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
]);

interface PendingTikTokState {
  nonceHash: string;
  codeVerifier: string;
  appUserId: string;
  expiresAt: number;
}

export interface TikTokTokenRecord {
  accessToken: string;
  refreshToken?: string;
  openId?: string;
  scope?: string;
  expiresAt: number;
  refreshExpiresAt?: number;
  appUserId: string;
  savedAt: number;
}

export interface TikTokProfileInfo {
  openId: string;
  displayName: string;
  avatarUrl: string | null;
  bioDescription: string;
  profileDeepLink: string | null;
  isVerified: boolean;
  followerCount: number | null;
  followingCount: number | null;
  likesCount: number | null;
  videoCount: number | null;
}

export interface TikTokVideoItem {
  id: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  shareUrl: string;
  embedUrl: string | null;
  playerUrl: string | null;
  embedLink: string | null;
  duration: number;
  createTime: number;
  likeCount: number | null;
  commentCount: number | null;
  shareCount: number | null;
  viewCount: number | null;
}

export interface TikTokVideoListResult {
  videos: TikTokVideoItem[];
  cursor: number | null;
  hasMore: boolean;
  scopeMissing?: boolean;
}

export interface TikTokOEmbedResult {
  title: string;
  authorName: string;
  authorUrl: string | null;
  thumbnailUrl: string | null;
  embedUrl: string | null;
  playerUrl: string | null;
  videoId: string | null;
  canonicalUrl: string;
}

export function buildOfficialTikTokPlayerUrl(videoId: string): string {
  const params = new URLSearchParams({
    controls: '1',
    progress_bar: '1',
    play_button: '1',
    volume_control: '1',
    music_info: '1',
    description: '1',
    rel: '0',
    loop: '0',
  });
  return `https://www.tiktok.com/player/v1/${videoId}?${params.toString()}`;
}

const globalStore = globalThis as typeof globalThis & {
  __mwTikTokPendingStates?: Map<string, PendingTikTokState>;
  __mwTikTokSessionsBySid?: Map<string, TikTokTokenRecord>;
  __mwTikTokSessionsByUser?: Map<string, TikTokTokenRecord>;
};

const pendingStates = (globalStore.__mwTikTokPendingStates ??= new Map());
const sessionsBySid = (globalStore.__mwTikTokSessionsBySid ??= new Map());
const sessionsByUser = (globalStore.__mwTikTokSessionsByUser ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function base64UrlEncode(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedOAuthOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return originHeader === getExpectedOrigin();
  } catch {
    return false;
  }
}

export function getTikTokRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function getTikTokClientConfig(): {
  configured: boolean;
  clientKey: string;
  clientSecret: string;
  scopes: string;
  redirectUri: string;
} {
  const clientKey = (process.env['TIKTOK_CLIENT_KEY'] || '').trim();
  const clientSecret = (process.env['TIKTOK_CLIENT_SECRET'] || '').trim();
  const scopesRaw = (process.env['TIKTOK_SCOPES'] || DEFAULT_SCOPES).trim();
  const scopes = scopesRaw || DEFAULT_SCOPES;
  return {
    configured: Boolean(clientKey && clientSecret),
    clientKey,
    clientSecret,
    scopes,
    redirectUri: getTikTokRedirectUri(),
  };
}

export function parseTikTokScopes(scopeStr: string | undefined): string[] {
  if (!scopeStr) return [];
  return Array.from(
    new Set(
      scopeStr
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

export function hasTikTokScope(scopeStr: string | undefined, required: string): boolean {
  return parseTikTokScopes(scopeStr).includes(required);
}

export function buildTikTokAuthorizeUrl(
  appUserId: string,
  options?: { includeUpload?: boolean },
): {
  url: string;
  state: string;
  nonce: string;
} | null {
  const cfg = getTikTokClientConfig();
  if (!cfg.configured) return null;

  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = base64UrlEncode(crypto.randomBytes(48));
  const codeChallenge = base64UrlEncode(crypto.createHash('sha256').update(codeVerifier).digest());

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    appUserId,
    expiresAt: now + STATE_TTL_MS,
  });

  const scopeSet = new Set(parseTikTokScopes(cfg.scopes));
  if (options?.includeUpload) {
    for (const s of UPLOAD_SCOPES) scopeSet.add(s);
  }
  const finalScope = Array.from(scopeSet).join(',');

  const params = new URLSearchParams({
    client_key: cfg.clientKey,
    response_type: 'code',
    scope: finalScope,
    redirect_uri: cfg.redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return {
    url: `${TIKTOK_AUTHORIZE_URL}?${params.toString()}`,
    state,
    nonce,
  };
}

export function consumeTikTokOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { codeVerifier: string; appUserId: string } | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }
  return { codeVerifier: entry.codeVerifier, appUserId: entry.appUserId };
}

function pruneSessionMap(map: Map<string, TikTokTokenRecord>): void {
  const now = Date.now();
  for (const [k, rec] of map.entries()) {
    const hardExpiry = Math.max(rec.expiresAt, rec.refreshExpiresAt || 0, rec.savedAt + SESSION_TTL_MS);
    if (hardExpiry <= now) map.delete(k);
  }
  while (map.size >= MAX_SESSIONS) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
}

export function saveTikTokSession(
  sessionId: string,
  record: TikTokTokenRecord,
): void {
  pruneSessionMap(sessionsBySid);
  pruneSessionMap(sessionsByUser);
  sessionsBySid.set(sessionId, record);
  if (record.appUserId) {
    sessionsByUser.set(record.appUserId, record);
  }
}

export function getTikTokSession(
  appUserId: string | undefined,
  cookieSessionId: string | undefined,
): TikTokTokenRecord | null {
  const now = Date.now();
  const pick = (rec: TikTokTokenRecord | undefined): TikTokTokenRecord | null => {
    if (!rec) return null;
    if (rec.expiresAt <= now && (!rec.refreshToken || (rec.refreshExpiresAt && rec.refreshExpiresAt <= now))) {
      return null;
    }
    return rec;
  };
  if (appUserId) {
    const byUser = pick(sessionsByUser.get(appUserId));
    if (byUser) return byUser;
  }
  if (cookieSessionId) {
    const bySid = pick(sessionsBySid.get(cookieSessionId));
    if (bySid && (!appUserId || !bySid.appUserId || bySid.appUserId === appUserId)) {
      return bySid;
    }
  }
  return null;
}

export function deleteTikTokSession(
  appUserId: string | undefined,
  cookieSessionId: string | undefined,
): TikTokTokenRecord | null {
  const existing = getTikTokSession(appUserId, cookieSessionId);
  if (appUserId) sessionsByUser.delete(appUserId);
  if (cookieSessionId) sessionsBySid.delete(cookieSessionId);
  return existing;
}

export async function exchangeTikTokCode(
  code: string,
  codeVerifier: string,
): Promise<{
  accessToken: string;
  refreshToken?: string;
  openId?: string;
  scope?: string;
  expiresIn: number;
  refreshExpiresIn?: number;
}> {
  const cfg = getTikTokClientConfig();
  if (!cfg.configured) {
    throw new Error('TIKTOK_CLIENT_KEY or TIKTOK_CLIENT_SECRET is not configured.');
  }

  const resp = await fetch(TIKTOK_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cache-Control': 'no-cache',
    },
    body: new URLSearchParams({
      client_key: cfg.clientKey,
      client_secret: cfg.clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: cfg.redirectUri,
      code_verifier: codeVerifier,
    }),
    signal: AbortSignal.timeout(12_000),
  });

  const data = (await resp.json()) as {
    access_token?: string;
    refresh_token?: string;
    open_id?: string;
    scope?: string;
    expires_in?: number;
    refresh_expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'TikTok token exchange failed.');
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    openId: data.open_id,
    scope: data.scope,
    expiresIn: typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 86400,
    refreshExpiresIn:
      typeof data.refresh_expires_in === 'number' && data.refresh_expires_in > 0
        ? data.refresh_expires_in
        : undefined,
  };
}

export async function ensureFreshTikTokAccessToken(
  record: TikTokTokenRecord,
  cookieSessionId: string | undefined,
): Promise<string> {
  if (record.expiresAt > Date.now() + 60_000) {
    return record.accessToken;
  }
  const cfg = getTikTokClientConfig();
  if (!cfg.configured || !record.refreshToken) {
    return record.accessToken;
  }
  const resp = await fetch(TIKTOK_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: cfg.clientKey,
      client_secret: cfg.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: record.refreshToken,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await resp.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    refresh_expires_in?: number;
  };
  if (!resp.ok || !data.access_token) {
    return record.accessToken;
  }
  const updated: TikTokTokenRecord = {
    ...record,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || record.refreshToken,
    expiresAt: Date.now() + (data.expires_in || 86400) * 1000,
    refreshExpiresAt: data.refresh_expires_in
      ? Date.now() + data.refresh_expires_in * 1000
      : record.refreshExpiresAt,
    savedAt: Date.now(),
  };
  if (record.appUserId) sessionsByUser.set(record.appUserId, updated);
  if (cookieSessionId) sessionsBySid.set(cookieSessionId, updated);
  return updated.accessToken;
}

export async function revokeTikTokToken(accessToken: string): Promise<void> {
  const cfg = getTikTokClientConfig();
  if (!cfg.configured || !accessToken) return;
  try {
    await fetch(TIKTOK_REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: cfg.clientKey,
        client_secret: cfg.clientSecret,
        token: accessToken,
      }),
      signal: AbortSignal.timeout(6_000),
    });
  } catch {
    // Best-effort revocation
  }
}

export async function fetchTikTokUserInfo(accessToken: string): Promise<TikTokProfileInfo | null> {
  const fieldSets = [
    'open_id,avatar_url,display_name,bio_description,profile_deep_link,is_verified,follower_count,following_count,likes_count,video_count',
    'open_id,avatar_url,display_name',
  ];

  for (const fields of fieldSets) {
    try {
      const resp = await fetch(`${TIKTOK_USER_INFO_URL}?fields=${encodeURIComponent(fields)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await resp.json()) as {
        data?: {
          user?: Record<string, unknown>;
        };
        error?: { code?: string; message?: string };
      };
      const u = json?.data?.user;
      if (resp.ok && u) {
        return {
          openId: typeof u.open_id === 'string' ? u.open_id : '',
          displayName: typeof u.display_name === 'string' ? u.display_name : 'TikTok User',
          avatarUrl: typeof u.avatar_url === 'string' && u.avatar_url.startsWith('https://') ? u.avatar_url : null,
          bioDescription: typeof u.bio_description === 'string' ? u.bio_description : '',
          profileDeepLink:
            typeof u.profile_deep_link === 'string' && u.profile_deep_link.startsWith('https://')
              ? u.profile_deep_link
              : null,
          isVerified: Boolean(u.is_verified),
          followerCount: typeof u.follower_count === 'number' ? u.follower_count : null,
          followingCount: typeof u.following_count === 'number' ? u.following_count : null,
          likesCount: typeof u.likes_count === 'number' ? u.likes_count : null,
          videoCount: typeof u.video_count === 'number' ? u.video_count : null,
        };
      }
    } catch {
      // Try reduced basic fields fallback next
    }
  }
  return null;
}

export async function fetchTikTokUserVideos(
  accessToken: string,
  maxCount = 20,
  cursor?: number | null,
): Promise<TikTokVideoListResult> {
  const safeMax = Math.max(1, Math.min(20, maxCount));
  const fieldSets = [
    'id,title,cover_image_url,share_url,embed_link,video_description,duration,create_time,like_count,comment_count,share_count,view_count',
    'id,title,cover_image_url,share_url,video_description,duration,create_time,like_count,comment_count,share_count,view_count',
  ];

  const payload: { max_count: number; cursor?: number } = { max_count: safeMax };
  if (typeof cursor === 'number' && Number.isFinite(cursor) && cursor > 0) {
    payload.cursor = Math.floor(cursor);
  }

  for (let attempt = 0; attempt < fieldSets.length; attempt += 1) {
    const fields = fieldSets[attempt];
    try {
      const resp = await fetch(`${TIKTOK_VIDEO_LIST_URL}?fields=${encodeURIComponent(fields)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12_000),
      });
      const json = (await resp.json()) as {
        data?: {
          videos?: Array<Record<string, unknown>>;
          cursor?: number;
          has_more?: boolean;
        };
        error?: { code?: string; message?: string };
      };

      if (!resp.ok || (json.error?.code && json.error.code !== 'ok')) {
        const msg = String(json.error?.code || json.error?.message || '').toLowerCase();
        // If embed_link field isn't enabled for this app, retry without embed_link
        if (attempt === 0 && (msg.includes('field') || msg.includes('invalid_param'))) {
          continue;
        }
        if (msg.includes('scope') || resp.status === 401 || resp.status === 403) {
          return { videos: [], cursor: null, hasMore: false, scopeMissing: true };
        }
        return { videos: [], cursor: null, hasMore: false };
      }

      const list = Array.isArray(json.data?.videos) ? json.data!.videos! : [];
      const videos: TikTokVideoItem[] = list.map((v) => {
        const id = typeof v.id === 'string' && /^\d{6,25}$/.test(v.id) ? v.id : String(v.id || '');
        const validId = /^\d{6,25}$/.test(id) ? id : '';
        const rawEmbedLink =
          typeof v.embed_link === 'string' ? validateTikTokUrl(v.embed_link)?.toString() || null : null;
        return {
          id: validId || id,
          title: typeof v.title === 'string' ? v.title : '',
          description: typeof v.video_description === 'string' ? v.video_description : '',
          coverImageUrl:
            typeof v.cover_image_url === 'string' && v.cover_image_url.startsWith('https://')
              ? v.cover_image_url
              : null,
          shareUrl:
            typeof v.share_url === 'string' && v.share_url.startsWith('https://')
              ? v.share_url
              : 'https://www.tiktok.com',
          embedUrl: validId ? `https://www.tiktok.com/embed/v2/${validId}` : null,
          playerUrl: validId ? buildOfficialTikTokPlayerUrl(validId) : null,
          embedLink: rawEmbedLink,
          duration: typeof v.duration === 'number' ? v.duration : 0,
          createTime: typeof v.create_time === 'number' ? v.create_time * 1000 : Date.now(),
          likeCount: typeof v.like_count === 'number' ? v.like_count : null,
          commentCount: typeof v.comment_count === 'number' ? v.comment_count : null,
          shareCount: typeof v.share_count === 'number' ? v.share_count : null,
          viewCount: typeof v.view_count === 'number' ? v.view_count : null,
        };
      });
      const nextCursor =
        typeof json.data?.cursor === 'number' && Number.isFinite(json.data.cursor) && json.data.cursor > 0
          ? Math.floor(json.data.cursor)
          : null;
      return {
        videos,
        cursor: nextCursor,
        hasMore: Boolean(json.data?.has_more && nextCursor),
      };
    } catch {
      if (attempt === 0) continue;
      return { videos: [], cursor: null, hasMore: false };
    }
  }
  return { videos: [], cursor: null, hasMore: false };
}

export function validateTikTokUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.port && parsed.port !== '443') return null;
    if (!ALLOWED_TIKTOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractVideoIdFromTikTokText(text: string): string | null {
  const m = text.match(/\/video\/(\d{6,25})/) || text.match(/data-video-id="(\d{6,25})"/);
  return m ? m[1] : null;
}

export async function fetchTikTokOEmbed(rawUrl: string): Promise<TikTokOEmbedResult> {
  const parsed = validateTikTokUrl(rawUrl);
  if (!parsed) {
    throw new Error('Only valid https://tiktok.com URLs are allowed.');
  }

  const resp = await fetch(`${TIKTOK_OEMBED_URL}?url=${encodeURIComponent(parsed.toString())}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    throw new Error('Could not load TikTok preview. Make sure the link is a public TikTok video.');
  }

  const data = (await resp.json()) as {
    title?: string;
    author_name?: string;
    author_url?: string;
    thumbnail_url?: string;
    html?: string;
    embed_product_id?: string;
  };

  const rawId =
    (typeof data.embed_product_id === 'string' && /^\d{6,25}$/.test(data.embed_product_id)
      ? data.embed_product_id
      : null) ||
    extractVideoIdFromTikTokText(parsed.toString()) ||
    (typeof data.html === 'string' ? extractVideoIdFromTikTokText(data.html) : null);

  return {
    title: typeof data.title === 'string' ? data.title : 'TikTok Video',
    authorName: typeof data.author_name === 'string' ? data.author_name : '',
    authorUrl:
      typeof data.author_url === 'string' && data.author_url.startsWith('https://')
        ? data.author_url
        : null,
    thumbnailUrl:
      typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')
        ? data.thumbnail_url
        : null,
    embedUrl: rawId ? `https://www.tiktok.com/embed/v2/${rawId}` : null,
    playerUrl: rawId ? buildOfficialTikTokPlayerUrl(rawId) : null,
    videoId: rawId,
    canonicalUrl: parsed.toString(),
  };
}

export function validateTikTokUploadUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.port && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'open-upload.tiktokapis.com' || host.endsWith('.tiktokapis.com')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export interface TikTokCreatorInfo {
  creatorAvatarUrl: string | null;
  creatorUsername: string;
  creatorNickname: string;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
}

export async function fetchTikTokCreatorInfo(accessToken: string): Promise<{
  ok: boolean;
  creatorInfo?: TikTokCreatorInfo;
  error?: string;
  scopeMissing?: boolean;
}> {
  try {
    const resp = await fetch(TIKTOK_CREATOR_INFO_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(12_000),
    });
    const json = (await resp.json()) as {
      data?: Record<string, unknown>;
      error?: { code?: string; message?: string };
    };
    if (!resp.ok || (json.error?.code && json.error.code !== 'ok')) {
      const code = String(json.error?.code || '').toLowerCase();
      const msg = String(json.error?.message || json.error?.code || 'Could not load creator info.');
      if (code.includes('scope') || resp.status === 401 || resp.status === 403) {
        return { ok: false, scopeMissing: true, error: msg };
      }
      return { ok: false, error: msg };
    }
    const d = json.data || {};
    const privacyOptions = Array.isArray(d.privacy_level_options)
      ? d.privacy_level_options.map((p) => String(p)).filter(Boolean)
      : ['SELF_ONLY'];
    return {
      ok: true,
      creatorInfo: {
        creatorAvatarUrl:
          typeof d.creator_avatar_url === 'string' && d.creator_avatar_url.startsWith('https://')
            ? d.creator_avatar_url
            : null,
        creatorUsername: typeof d.creator_username === 'string' ? d.creator_username : '',
        creatorNickname: typeof d.creator_nickname === 'string' ? d.creator_nickname : '',
        privacyLevelOptions: privacyOptions.length > 0 ? privacyOptions : ['SELF_ONLY'],
        commentDisabled: Boolean(d.comment_disabled),
        duetDisabled: Boolean(d.duet_disabled),
        stitchDisabled: Boolean(d.stitch_disabled),
        maxVideoPostDurationSec:
          typeof d.max_video_post_duration_sec === 'number' && d.max_video_post_duration_sec > 0
            ? d.max_video_post_duration_sec
            : 600,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to query TikTok creator info.',
    };
  }
}

export async function initAndUploadTikTokVideo(params: {
  accessToken: string;
  mode: 'direct' | 'inbox';
  filePath: string;
  fileSize: number;
  mimeType: string;
  title?: string;
  privacyLevel?: string;
  disableComment?: boolean;
  disableDuet?: boolean;
  disableStitch?: boolean;
}): Promise<{
  ok: boolean;
  publishId?: string;
  mode: 'direct' | 'inbox';
  error?: string;
  scopeMissing?: boolean;
}> {
  const { fileSize } = params;
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { ok: false, mode: params.mode, error: 'Video file is empty.' };
  }

  const chunkSize =
    fileSize <= SINGLE_CHUNK_MAX_BYTES ? fileSize : Math.min(MULTIPART_CHUNK_BYTES, fileSize);
  const totalChunkCount =
    fileSize <= SINGLE_CHUNK_MAX_BYTES ? 1 : Math.floor(fileSize / chunkSize);

  const initUrl = params.mode === 'direct' ? TIKTOK_DIRECT_POST_INIT_URL : TIKTOK_INBOX_UPLOAD_INIT_URL;
  const initBody =
    params.mode === 'direct'
      ? {
          post_info: {
            title: (params.title || '').trim().slice(0, 2200),
            privacy_level: params.privacyLevel || 'SELF_ONLY',
            disable_comment: Boolean(params.disableComment),
            disable_duet: Boolean(params.disableDuet),
            disable_stitch: Boolean(params.disableStitch),
          },
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: fileSize,
            chunk_size: chunkSize,
            total_chunk_count: totalChunkCount,
          },
        }
      : {
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: fileSize,
            chunk_size: chunkSize,
            total_chunk_count: totalChunkCount,
          },
        };

  try {
    const initResp = await fetch(initUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(initBody),
      signal: AbortSignal.timeout(15_000),
    });
    const initJson = (await initResp.json()) as {
      data?: { publish_id?: string; upload_url?: string };
      error?: { code?: string; message?: string };
    };
    if (!initResp.ok || (initJson.error?.code && initJson.error.code !== 'ok')) {
      const code = String(initJson.error?.code || '').toLowerCase();
      const msg = String(
        initJson.error?.message || initJson.error?.code || 'TikTok upload initialization failed.',
      );
      if (code.includes('scope') || initResp.status === 401 || initResp.status === 403) {
        return { ok: false, mode: params.mode, scopeMissing: true, error: msg };
      }
      return { ok: false, mode: params.mode, error: msg };
    }

    const publishId = typeof initJson.data?.publish_id === 'string' ? initJson.data.publish_id : '';
    const uploadUrlRaw = typeof initJson.data?.upload_url === 'string' ? initJson.data.upload_url : '';
    const uploadUrl = validateTikTokUploadUrl(uploadUrlRaw);
    if (!publishId || !uploadUrl) {
      return { ok: false, mode: params.mode, error: 'TikTok returned an invalid upload target.' };
    }

    const fd = await fs.promises.open(params.filePath, 'r');
    try {
      for (let i = 0; i < totalChunkCount; i += 1) {
        const start = i * chunkSize;
        const isLast = i === totalChunkCount - 1;
        const end = isLast ? fileSize - 1 : start + chunkSize - 1;
        const length = end - start + 1;
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await fd.read(buffer, 0, length, start);
        const chunk = bytesRead === length ? buffer : buffer.subarray(0, bytesRead);

        const putResp = await fetch(uploadUrl.toString(), {
          method: 'PUT',
          headers: {
            'Content-Type': params.mimeType || 'video/mp4',
            'Content-Length': String(chunk.byteLength),
            'Content-Range': `bytes ${start}-${start + chunk.byteLength - 1}/${fileSize}`,
          },
          body: chunk,
          signal: AbortSignal.timeout(120_000),
        });
        if (!putResp.ok && putResp.status !== 201 && putResp.status !== 206) {
          return {
            ok: false,
            mode: params.mode,
            publishId,
            error: `TikTok rejected video chunk ${i + 1}/${totalChunkCount} (HTTP ${putResp.status}).`,
          };
        }
      }
    } finally {
      await fd.close();
    }

    return { ok: true, publishId, mode: params.mode };
  } catch (err) {
    return {
      ok: false,
      mode: params.mode,
      error: err instanceof Error ? err.message : 'Failed to upload video to TikTok.',
    };
  }
}

export async function fetchTikTokPublishStatus(
  accessToken: string,
  publishId: string,
): Promise<{
  ok: boolean;
  status?: string;
  failReason?: string;
  publicPostId?: string[];
  error?: string;
}> {
  try {
    const resp = await fetch(TIKTOK_PUBLISH_STATUS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({ publish_id: publishId }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await resp.json()) as {
      data?: {
        status?: string;
        fail_reason?: string;
        publicaly_available_post_id?: Array<string | number>;
      };
      error?: { code?: string; message?: string };
    };
    if (!resp.ok || (json.error?.code && json.error.code !== 'ok')) {
      return {
        ok: false,
        error: json.error?.message || json.error?.code || 'Could not fetch publish status.',
      };
    }
    return {
      ok: true,
      status: typeof json.data?.status === 'string' ? json.data.status : 'PROCESSING_UPLOAD',
      failReason: typeof json.data?.fail_reason === 'string' ? json.data.fail_reason : undefined,
      publicPostId: Array.isArray(json.data?.publicaly_available_post_id)
        ? json.data!.publicaly_available_post_id!.map((id) => String(id))
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to check publish status.',
    };
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'tiktok' }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'tiktok',
        error: errorMessage || 'TikTok authentication failed.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'TikTok connected successfully. This window will close automatically.'
    : 'TikTok connection failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>TikTok OAuth Callback</title></head>
  <body style="font-family:system-ui,sans-serif;background:#07051A;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

export function setOAuthCookie(
  res: Response,
  name: string,
  value: string,
  opts: { path: string; maxAgeSeconds: number },
): void {
  const encoded = encodeURIComponent(value);
  const existing = res.getHeader('Set-Cookie');
  const nextCookie = `${name}=${encoded}; Path=${opts.path}; Max-Age=${opts.maxAgeSeconds}; HttpOnly; Secure; SameSite=None`;
  if (!existing) {
    res.setHeader('Set-Cookie', [nextCookie]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, nextCookie]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), nextCookie]);
  }
}

export function clearOAuthCookie(res: Response, name: string, path: string): void {
  setOAuthCookie(res, name, '', { path, maxAgeSeconds: 0 });
}

export function extractCookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}
