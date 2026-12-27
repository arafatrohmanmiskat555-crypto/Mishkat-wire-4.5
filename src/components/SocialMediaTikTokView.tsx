import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Hand,
  Heart,
  Info,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  MessageCircle,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatUserPref, PublicUserView } from '../types/chat';
import { apiRequest } from '../utils/api';

interface TikTokProfileInfo {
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

interface TikTokVideoItem {
  id: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  shareUrl: string;
  embedUrl: string | null;
  playerUrl: string | null;
  embedLink?: string | null;
  duration: number;
  createTime: number;
  likeCount: number | null;
  commentCount: number | null;
  shareCount: number | null;
  viewCount: number | null;
  source?: 'account' | 'saved';
  authorName?: string;
}

interface TikTokVideoListResponse {
  videos: TikTokVideoItem[];
  cursor: number | null;
  hasMore: boolean;
  scopeMissing?: boolean;
}

interface TikTokStatusResponse {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  scope?: string;
  grantedScopes?: string[];
  canPublish?: boolean;
  canUpload?: boolean;
  profile: TikTokProfileInfo | null;
}

interface TikTokCreatorInfo {
  creatorAvatarUrl: string | null;
  creatorUsername: string;
  creatorNickname: string;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
}

interface TikTokOEmbedResponse {
  title: string;
  authorName: string;
  authorUrl: string | null;
  thumbnailUrl: string | null;
  embedUrl: string | null;
  playerUrl: string | null;
  videoId: string | null;
  canonicalUrl: string;
}

interface QuickConversation {
  peer: PublicUserView;
  lastMessage: ChatMessage | null;
  unreadCount: number;
  pref?: ChatUserPref;
}

type PlayerEngine = 'v1' | 'v2' | 'embedLink';
type TikTokTab = 'feed' | 'upload' | 'account';

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Public (Everyone)',
  MUTUAL_FOLLOW_FRIENDS: 'Friends (Mutual Follow)',
  FOLLOWER_OF_CREATOR: 'Followers',
  SELF_ONLY: 'Only Me (Private)',
};

const IN_APP_SECTIONS: Array<{
  label: string;
  url: string;
  icon: 'foryou' | 'following' | 'friends' | 'search' | 'notif' | 'profile';
}> = [
  { label: 'For You', url: 'https://www.tiktok.com/foryou', icon: 'foryou' },
  { label: 'Following', url: 'https://www.tiktok.com/following', icon: 'following' },
  { label: 'Friends', url: 'https://www.tiktok.com/friends', icon: 'friends' },
  { label: 'Search', url: 'https://www.tiktok.com/search', icon: 'search' },
  { label: 'Notifications', url: 'https://www.tiktok.com/messages', icon: 'notif' },
  { label: 'Profile', url: 'https://www.tiktok.com/profile', icon: 'profile' },
];

function formatCompactCount(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(val);
}

function formatTimeShort(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function TikTokBrandIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M14.7 3c.35 2.08 1.56 3.56 3.6 3.92v2.45a6.2 6.2 0 0 1-3.52-1.08v5.58a5.45 5.45 0 1 1-4.7-5.4v2.52a2.95 2.95 0 1 0 2.15 2.84V3h2.47Z"
        fill="#25F4EE"
        transform="translate(-0.7 -0.4)"
      />
      <path
        d="M14.7 3c.35 2.08 1.56 3.56 3.6 3.92v2.45a6.2 6.2 0 0 1-3.52-1.08v5.58a5.45 5.45 0 1 1-4.7-5.4v2.52a2.95 2.95 0 1 0 2.15 2.84V3h2.47Z"
        fill="#FE2C55"
        transform="translate(0.7 0.4)"
      />
      <path
        d="M14.7 3c.35 2.08 1.56 3.56 3.6 3.92v2.45a6.2 6.2 0 0 1-3.52-1.08v5.58a5.45 5.45 0 1 1-4.7-5.4v2.52a2.95 2.95 0 1 0 2.15 2.84V3h2.47Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function TikTokCoverImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  compact = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#141030] via-[#090814] to-[#1f0e28] flex flex-col items-center justify-center gap-2 p-3 text-center">
        <div
          className={`${
            compact ? 'w-10 h-10' : 'w-14 h-14'
          } rounded-2xl bg-black/70 border border-white/15 flex items-center justify-center shadow-lg`}
        >
          <TikTokBrandIcon className={compact ? 'w-5 h-5' : 'w-8 h-8'} />
        </div>
        {!compact && (
          <span className="text-xs text-slate-300/90 line-clamp-2 max-w-[220px]">{alt}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function getSavedQueueStorageKey(userId?: string): string {
  return `mishkat_tiktok_saved_queue_v1:${userId || 'anon'}`;
}

function loadSavedQueue(userId?: string): TikTokVideoItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getSavedQueueStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TikTokVideoItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.shareUrl === 'string' &&
        item.shareUrl.startsWith('https://'),
    );
  } catch {
    return [];
  }
}

function persistSavedQueue(userId: string | undefined, items: TikTokVideoItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getSavedQueueStorageKey(userId), JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

function getEngineUrl(video: TikTokVideoItem, engine: PlayerEngine): string | null {
  const validNumericId = /^\d{6,25}$/.test(video.id) ? video.id : null;
  if (engine === 'v1') {
    if (video.playerUrl) return video.playerUrl;
    if (validNumericId) {
      return `https://www.tiktok.com/player/v1/${validNumericId}?controls=1&progress_bar=1&play_button=1&volume_control=1&music_info=1&description=1&rel=0&loop=0`;
    }
    return null;
  }
  if (engine === 'v2') {
    return video.embedUrl || (validNumericId ? `https://www.tiktok.com/embed/v2/${validNumericId}` : null);
  }
  return video.embedLink || null;
}

function getAvailableEngines(video: TikTokVideoItem): PlayerEngine[] {
  const engines: PlayerEngine[] = [];
  if (getEngineUrl(video, 'v1')) engines.push('v1');
  if (getEngineUrl(video, 'v2')) engines.push('v2');
  if (getEngineUrl(video, 'embedLink')) engines.push('embedLink');
  return engines;
}

/* -------------------------------------------------------------------------- */
/* In-Feed Floating Quick Chat Drawer                                         */
/* -------------------------------------------------------------------------- */

function InFeedQuickChatDrawer({
  open,
  onClose,
  token,
  currentUserId,
  shareVideo,
  onUnreadCountChange,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  currentUserId?: string;
  shareVideo: TikTokVideoItem | null;
  onUnreadCountChange?: (total: number) => void;
}) {
  const [conversations, setConversations] = useState<QuickConversation[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState<PublicUserView | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatErr, setChatErr] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const fetchConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ conversations: QuickConversation[] }>('/api/chats', { token });
      const list = Array.isArray(res.conversations) ? res.conversations : [];
      setConversations(list);
      onUnreadCountChange?.(list.reduce((sum, c) => sum + (c.unreadCount || 0), 0));
    } catch (err) {
      setChatErr(err instanceof Error ? err.message : 'চ্যাট লোড করা যায়নি।');
    } finally {
      setLoadingList(false);
    }
  }, [token, onUnreadCountChange]);

  const fetchPeerMessages = useCallback(
    async (peerId: string, silent = false) => {
      if (!silent) setLoadingMsgs(true);
      try {
        const res = await apiRequest<{ peer: PublicUserView; messages: ChatMessage[] }>(
          `/api/chats/${encodeURIComponent(peerId)}/messages`,
          { token },
        );
        setMessages((res.messages || []).slice(-60));
        setSelectedPeer(res.peer);
      } catch (err) {
        if (!silent) setChatErr(err instanceof Error ? err.message : 'মেসেজ লোড করা যায়নি।');
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (!open) return;
    void fetchConversations();
    if (selectedPeer) void fetchPeerMessages(selectedPeer.id, true);
    const timer = window.setInterval(() => {
      if (selectedPeer) void fetchPeerMessages(selectedPeer.id, true);
      else void fetchConversations();
    }, 4500);
    return () => window.clearInterval(timer);
  }, [open, selectedPeer, fetchConversations, fetchPeerMessages]);

  useEffect(() => {
    if (open && selectedPeer) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, selectedPeer, messages.length]);

  async function handleSendText(textToSend: string) {
    if (!selectedPeer || !textToSend.trim() || sending) return;
    setSending(true);
    setChatErr(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>('/api/messages', {
        method: 'POST',
        token,
        body: { receiverId: selectedPeer.id, text: textToSend.trim() },
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
    } catch (err) {
      setChatErr(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg mx-auto h-[66dvh] max-h-[560px] rounded-t-3xl bg-[#0b0920]/95 backdrop-blur-xl border-t border-x border-white/15 flex flex-col overflow-hidden shadow-[0_-12px_40px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 pt-2.5 pb-3 border-b border-white/10 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {selectedPeer && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPeer(null);
                    setMessages([]);
                    setChatErr(null);
                    void fetchConversations();
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Back to chats"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  {selectedPeer ? selectedPeer.savedName || selectedPeer.name : 'MISKAT WIRE Chats'}
                </h3>
                <p className="text-[0.6875rem] text-slate-400 truncate">
                  {selectedPeer
                    ? selectedPeer.canViewOnline && selectedPeer.isOnline
                      ? 'Online • ভিডিও দেখার সময়ই চ্যাট করুন'
                      : 'ভিডিও দেখার সময়ই রিপ্লাই দিন'
                    : 'ভিডিও বন্ধ না করেই চ্যাট ও শেয়ার করুন'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {chatErr && (
          <div className="mx-4 mt-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">{chatErr}</span>
            <button type="button" onClick={() => setChatErr(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!selectedPeer ? (
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {loadingList && conversations.length === 0 ? (
              <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>চ্যাট লোড হচ্ছে...</span>
              </div>
            ) : conversations.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-2">
                <MessageCircle className="w-8 h-8 text-slate-500" />
                <p className="text-xs text-slate-300 font-medium">কোনো চ্যাট পাওয়া যায়নি</p>
              </div>
            ) : (
              conversations.map((conv) => {
                const isLocked = Boolean(conv.pref?.locked);
                const label = conv.peer.savedName || conv.peer.name;
                return (
                  <button
                    key={conv.peer.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      if (isLocked) return;
                      setSelectedPeer(conv.peer);
                      setChatErr(null);
                      void fetchPeerMessages(conv.peer.id);
                    }}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border border-transparent text-left transition ${
                      isLocked
                        ? 'opacity-65 bg-white/[0.02] cursor-not-allowed'
                        : 'hover:bg-white/[0.08] cursor-pointer'
                    }`}
                  >
                    {conv.peer.avatarUrl ? (
                      <img
                        src={conv.peer.avatarUrl}
                        alt={label}
                        className="w-11 h-11 rounded-full object-cover border border-white/15 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-violet-600 to-cyan-500 flex items-center justify-center text-sm font-bold text-white shrink-0">
                        {label.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{label}</span>
                          {isLocked && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                        </span>
                        {conv.lastMessage && (
                          <span className="text-[0.625rem] text-slate-400 shrink-0">
                            {formatTimeShort(conv.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {isLocked
                          ? 'Locked chat — মূল Chats ট্যাবে আনলক করুন'
                          : conv.lastMessage?.text ||
                            (conv.lastMessage?.attachment ? 'Media attachment' : 'Tap to chat')}
                      </p>
                    </div>
                    {conv.unreadCount > 0 && !isLocked && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#25F4EE] text-black text-[0.6875rem] font-bold flex items-center justify-center shrink-0">
                        {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
              {loadingMsgs && messages.length === 0 ? (
                <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>মেসেজ লোড হচ্ছে...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  নতুন মেসেজ পাঠান
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderId === currentUserId;
                  return (
                    <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                          isMine
                            ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white rounded-br-sm'
                            : 'bg-white/10 text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        <div>{m.text || (m.attachment ? `[${m.attachment.kind}]` : '')}</div>
                        <div
                          className={`mt-1 text-[0.5625rem] flex items-center justify-end gap-1 ${
                            isMine ? 'text-white/75' : 'text-slate-400'
                          }`}
                        >
                          <span>{formatTimeShort(m.createdAt)}</span>
                          {isMine && m.status === 'seen' && (
                            <span className="text-[#53BDEB] font-bold">✓✓</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <div className="px-3 py-2.5 border-t border-white/10 space-y-2 shrink-0 bg-black/35">
              {shareVideo && (
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    const label = shareVideo.title || shareVideo.description || 'TikTok Video';
                    void handleSendText(`${label}\n${shareVideo.shareUrl}`);
                  }}
                  className="w-full py-1.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[0.6875rem] font-semibold text-cyan-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="truncate">এই TikTok ভিডিও লিংক পাঠান</span>
                </button>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendText(draft);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="মেসেজ লিখুন..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#25F4EE] via-violet-500 to-[#FE2C55] text-white flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer"
                  aria-label="Send message"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Full-Screen Vertical Scroll TikTok Feed (No sandbox + Auto-fallback + Swipe)*/
/* -------------------------------------------------------------------------- */

function FullScreenTikTokFeed({
  videos,
  initialIndex,
  profileName,
  hasMore,
  loadingMore,
  onLoadMore,
  onClose,
  onOpenInAppViewer,
  isNativeApk,
  token,
  currentUserId,
  chatOpen,
  setChatOpen,
  unreadCount,
  onUnreadCountChange,
}: {
  videos: TikTokVideoItem[];
  initialIndex: number;
  profileName?: string;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onClose: () => void;
  onOpenInAppViewer: (url: string) => void;
  isNativeApk: boolean;
  token: string;
  currentUserId?: string;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  unreadCount: number;
  onUnreadCountChange: (total: number) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeIframeRef = useRef<HTMLIFrameElement | null>(null);
  const swipeStartYRef = useRef<number | null>(null);

  const [activeIndex, setActiveIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, videos.length - 1)),
  );
  const [engine, setEngine] = useState<PlayerEngine>('v1');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [swipeOverlayMode, setSwipeOverlayMode] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const triedEnginesRef = useRef<Set<PlayerEngine>>(new Set());

  const activeVideo = videos[activeIndex] || null;
  const availableEngines = useMemo(
    () => (activeVideo ? getAvailableEngines(activeVideo) : []),
    [activeVideo],
  );

  // Scroll to initially clicked video
  useEffect(() => {
    const el = slideRefs.current[initialIndex];
    if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
  }, [initialIndex]);

  // Reset engine fallback state when changing slides
  useEffect(() => {
    const nextEngines = activeVideo ? getAvailableEngines(activeVideo) : [];
    const preferred = nextEngines[0] || 'v1';
    triedEnginesRef.current = new Set([preferred]);
    setEngine(preferred);
    setPlayerError(null);
    setIsEnded(false);
    setIframeLoaded(false);
    setIsPlaying(true);
  }, [activeIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setIframeLoaded(false);
  }, [engine, reloadNonce]);

  // Observe visible slide so only active video mounts a live iframe
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (Number.isInteger(idx) && idx >= 0) setActiveIndex(idx);
          }
        }
      },
      { root, threshold: [0.55, 0.75] },
    );
    slideRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [videos.length]);

  // Auto-load next page of authorized videos near end
  useEffect(() => {
    if (hasMore && !loadingMore && activeIndex >= videos.length - 3) {
      onLoadMore();
    }
  }, [activeIndex, videos.length, hasMore, loadingMore, onLoadMore]);

  const scrollToIndex = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(videos.length - 1, nextIdx));
      const el = slideRefs.current[clamped];
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [videos.length],
  );

  const tryFallbackEngine = useCallback(
    (reason?: string) => {
      const nextEngine = availableEngines.find((e) => !triedEnginesRef.current.has(e));
      if (nextEngine) {
        triedEnginesRef.current.add(nextEngine);
        setPlayerError(null);
        setEngine(nextEngine);
      } else {
        setPlayerError(
          reason ||
            'TikTok এই ভিডিওটি embedded player-এ ব্লক করেছে (Private, Friends-only, বা region-restricted হতে পারে)।',
        );
      }
    },
    [availableEngines],
  );

  // Listen to official TikTok Player v1 events (including onError auto-fallback!)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith('tiktok.com')) return;
      if (!activeIframeRef.current || event.source !== activeIframeRef.current.contentWindow) return;
      const data = event.data as Record<string, unknown> | null;
      if (!data || !data['x-tiktok-player']) return;

      const type = String(data['type'] || '');
      const val = data['value'];

      if (type === 'onPlayerReady') {
        setIframeLoaded(true);
        setPlayerError(null);
        return;
      }
      if (type === 'onError') {
        tryFallbackEngine();
        return;
      }
      if (type === 'onMute') {
        setIsMuted(Boolean(val));
        return;
      }
      if (type === 'onStateChange') {
        if (val === 1 || val === 'playing') {
          setIsPlaying(true);
          setIsEnded(false);
          setPlayerError(null);
        } else if (val === 2 || val === 'paused') {
          setIsPlaying(false);
        } else if (val === 0 || val === 'ended') {
          setIsPlaying(false);
          setIsEnded(true);
          if (autoNext && activeIndex < videos.length - 1) {
            scrollToIndex(activeIndex + 1);
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeIndex, autoNext, videos.length, scrollToIndex, tryFallbackEngine]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (chatOpen) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, chatOpen, onClose, scrollToIndex]);

  function sendPlayerCommand(cmd: 'play' | 'pause' | 'mute' | 'unMute') {
    const win = activeIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type: cmd, 'x-tiktok-player': true }, 'https://www.tiktok.com');
  }

  function handleTogglePlayPause() {
    if (engine !== 'v1' && availableEngines.includes('v1')) {
      setEngine('v1');
      return;
    }
    if (isPlaying) {
      sendPlayerCommand('pause');
      setIsPlaying(false);
    } else {
      sendPlayerCommand('play');
      setIsPlaying(true);
      setIsEnded(false);
    }
  }

  function handleToggleMute() {
    if (engine !== 'v1' && availableEngines.includes('v1')) {
      setEngine('v1');
      return;
    }
    if (isMuted) {
      sendPlayerCommand('unMute');
      setIsMuted(false);
    } else {
      sendPlayerCommand('mute');
      setIsMuted(true);
    }
  }

  function handleCycleEngine() {
    if (availableEngines.length <= 1) return;
    const curIdx = availableEngines.indexOf(engine);
    const next = availableEngines[(curIdx + 1) % availableEngines.length];
    triedEnginesRef.current.add(next);
    setPlayerError(null);
    setEngine(next);
  }

  async function handleToggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (rootRef.current?.requestFullscreen) await rootRef.current.requestFullscreen();
    } catch {
      // Layout already fills 100dvh in WebViews that restrict Fullscreen API
    }
  }

  // Reliable swipe detection on non-iframe rails / swipe handle
  function onSwipeTouchStart(e: React.TouchEvent) {
    swipeStartYRef.current = e.touches[0]?.clientY ?? null;
  }

  function onSwipeTouchEnd(e: React.TouchEvent) {
    const startY = swipeStartYRef.current;
    swipeStartYRef.current = null;
    if (startY === null) return;
    const endY = e.changedTouches[0]?.clientY ?? startY;
    const delta = startY - endY;
    if (delta > 42 && activeIndex < videos.length - 1) {
      scrollToIndex(activeIndex + 1);
    } else if (delta < -42 && activeIndex > 0) {
      scrollToIndex(activeIndex - 1);
    }
  }

  const engineLabel = engine === 'v1' ? 'P1' : engine === 'v2' ? 'E2' : 'API';

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[70] h-[100dvh] w-full bg-black text-white overflow-hidden select-none"
    >
      {/* Top Bar */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-5 bg-gradient-to-b from-black/85 via-black/35 to-transparent">
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto min-h-[36px] px-3 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer hover:bg-black/80"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="pointer-events-auto flex items-center gap-1.5 bg-black/60 backdrop-blur-md border border-white/15 rounded-full px-3 py-1 text-[0.6875rem] font-semibold">
          <TikTokBrandIcon className="w-3.5 h-3.5" />
          <span>
            {videos.length > 0 ? `${activeIndex + 1} / ${videos.length}` : '0'}
            {hasMore ? '+' : ''}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoNext((v) => !v)}
            className={`px-2 py-1.5 rounded-full border text-[0.625rem] font-bold cursor-pointer ${
              autoNext
                ? 'bg-[#25F4EE]/20 border-[#25F4EE]/50 text-[#25F4EE]'
                : 'bg-black/60 border-white/15 text-slate-300'
            }`}
            title="Auto-scroll on video end"
          >
            Auto {autoNext ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white cursor-pointer hover:bg-black/80"
            title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Vertical Snap Scroll Feed */}
      <div
        ref={scrollerRef}
        className="h-[100dvh] w-full overflow-y-auto snap-y snap-mandatory scroll-smooth"
        style={{ overscrollBehaviorY: 'contain' }}
      >
        {videos.map((v, idx) => {
          const isActive = idx === activeIndex;
          const src = isActive ? getEngineUrl(v, engine) : null;
          const authorLabel = v.authorName || profileName || 'TikTok';

          return (
            <div
              key={`${v.source || 'account'}-${v.id}-${idx}`}
              data-index={idx}
              ref={(el) => {
                slideRefs.current[idx] = el;
              }}
              className="relative h-[100dvh] w-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden"
            >
              {/* Video Stage (NO restrictive sandbox — prevents "Video currently unavailable"!) */}
              <div className="relative h-full w-full max-w-[480px] mx-auto bg-black flex items-center justify-center">
                {isActive && src && !playerError ? (
                  <>
                    {!iframeLoaded && (
                      <div className="absolute inset-0 z-0">
                        <TikTokCoverImage src={v.coverImageUrl} alt={v.title || 'TikTok video'} />
                        <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-2">
                          <Loader2 className="w-8 h-8 text-[#25F4EE] animate-spin" />
                          <span className="text-[0.6875rem] text-slate-200">
                            Loading official TikTok player...
                          </span>
                        </div>
                      </div>
                    )}
                    <iframe
                      key={`${v.id}-${engine}-${reloadNonce}`}
                      ref={activeIframeRef}
                      src={src}
                      title={v.title || v.description || 'TikTok Video Player'}
                      onLoad={() => setIframeLoaded(true)}
                      className="relative z-10 w-full h-full border-0 bg-black"
                      allow="autoplay; encrypted-media; fullscreen; accelerometer; clipboard-write; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </>
                ) : isActive && playerError ? (
                  <div className="relative w-full h-full">
                    <TikTokCoverImage src={v.coverImageUrl} alt={v.title || 'TikTok video'} />
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3 z-20">
                      <AlertCircle className="w-9 h-9 text-amber-300" />
                      <h4 className="text-sm font-bold text-white">Video Unavailable in Embed</h4>
                      <p className="text-xs text-slate-300 max-w-[300px] leading-relaxed">
                        {playerError}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            triedEnginesRef.current = new Set(['v1']);
                            setPlayerError(null);
                            setEngine('v1');
                            setReloadNonce((n) => n + 1);
                          }}
                          className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Retry Player
                        </button>
                        {isNativeApk && (
                          <button
                            type="button"
                            onClick={() => onOpenInAppViewer(v.shareUrl)}
                            className="px-3.5 py-2 rounded-full bg-[#25F4EE] text-black text-xs font-bold cursor-pointer"
                          >
                            Play in In-App Viewer
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <TikTokCoverImage src={v.coverImageUrl} alt={v.title || 'TikTok video'} />
                )}
              </div>

              {/* Left edge invisible swipe rail so mobile users can ALWAYS swipe up/down */}
              <div
                onTouchStart={onSwipeTouchStart}
                onTouchEnd={onSwipeTouchEnd}
                className="absolute left-0 top-16 bottom-28 w-7 z-20 touch-pan-y"
                aria-hidden="true"
              />

              {/* Full-screen swipe overlay toggle mode (for effortless one-handed scrolling) */}
              {isActive && swipeOverlayMode && (
                <div
                  onTouchStart={onSwipeTouchStart}
                  onTouchEnd={onSwipeTouchEnd}
                  onClick={() => setSwipeOverlayMode(false)}
                  className="absolute inset-x-0 top-16 bottom-24 z-25 bg-black/15 flex flex-col items-center justify-center gap-2 cursor-pointer"
                >
                  <div className="px-4 py-2 rounded-full bg-black/75 border border-[#25F4EE]/50 text-xs font-bold text-[#25F4EE] flex items-center gap-2">
                    <Hand className="w-4 h-4" />
                    <span>Swipe Up / Down — Tap to Interact</span>
                  </div>
                </div>
              )}

              {/* Right-Side Action Rail */}
              <div
                onTouchStart={onSwipeTouchStart}
                onTouchEnd={onSwipeTouchEnd}
                className="absolute right-2.5 bottom-20 z-30 flex flex-col items-center gap-2"
              >
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  className="w-11 h-11 rounded-full bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center text-white cursor-pointer hover:bg-black/85"
                  title={isPlaying ? 'Pause' : 'Play'}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-10 h-10 rounded-full bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center text-white cursor-pointer hover:bg-black/85"
                  title={isMuted ? 'Unmute' : 'Mute'}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4 text-rose-300" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="relative w-11 h-11 rounded-full bg-gradient-to-tr from-violet-600/95 to-cyan-500/95 border border-white/25 flex items-center justify-center text-white cursor-pointer shadow-lg hover:brightness-110"
                  title="Open MISKAT WIRE Chat"
                  aria-label="Open MISKAT WIRE Chat"
                >
                  <MessageCircle className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FE2C55] text-white text-[0.625rem] font-bold flex items-center justify-center border border-black">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSwipeOverlayMode((m) => !m)}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                    swipeOverlayMode
                      ? 'bg-[#25F4EE] border-[#25F4EE] text-black'
                      : 'bg-black/65 border-white/20 text-slate-200'
                  }`}
                  title="Toggle Swipe Mode"
                  aria-label="Toggle Swipe Mode"
                >
                  <Hand className="w-4 h-4" />
                </button>

                {availableEngines.length > 1 && (
                  <button
                    type="button"
                    onClick={handleCycleEngine}
                    className="px-2 py-1 rounded-full bg-black/65 border border-white/20 text-[0.5625rem] font-bold text-cyan-200 cursor-pointer"
                    title="Switch official TikTok player engine"
                  >
                    {engineLabel}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setPlayerError(null);
                    setReloadNonce((n) => n + 1);
                  }}
                  className="w-9 h-9 rounded-full bg-black/65 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer hover:bg-black/85"
                  title="Reload video"
                  aria-label="Reload video"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>

                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() => scrollToIndex(idx - 1)}
                    className="w-9 h-9 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white cursor-pointer hover:bg-black/85"
                    title="Previous video"
                    aria-label="Previous video"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                )}

                {idx < videos.length - 1 && (
                  <button
                    type="button"
                    onClick={() => scrollToIndex(idx + 1)}
                    className="w-9 h-9 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white cursor-pointer hover:bg-black/85"
                    title="Next video"
                    aria-label="Next video"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Bottom Swipe Handle & Metadata */}
              <div
                onTouchStart={onSwipeTouchStart}
                onTouchEnd={onSwipeTouchEnd}
                className="absolute left-0 right-16 bottom-0 z-20 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-8 bg-gradient-to-t from-black/92 via-black/50 to-transparent space-y-1.5"
              >
                {isActive && isEnded && idx < videos.length - 1 && (
                  <button
                    type="button"
                    onClick={() => scrollToIndex(idx + 1)}
                    className="mb-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#25F4EE] text-black text-xs font-bold shadow-lg cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Next Video ↑</span>
                  </button>
                )}

                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <span>@{authorLabel}</span>
                  {v.source === 'saved' && (
                    <span className="text-[0.5625rem] px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/35 text-cyan-200">
                      Link
                    </span>
                  )}
                </div>

                {(v.title || v.description) && (
                  <p className="text-xs text-slate-200/95 line-clamp-2 max-w-[320px]">
                    {v.title || v.description}
                  </p>
                )}

                <div className="flex items-center gap-3 text-[0.6875rem] text-slate-300 font-mono-tabular">
                  {v.viewCount !== null && (
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3 text-cyan-300" />
                      {formatCompactCount(v.viewCount)}
                    </span>
                  )}
                  {v.likeCount !== null && (
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3 text-rose-400" />
                      {formatCompactCount(v.likeCount)}
                    </span>
                  )}
                  {v.commentCount !== null && (
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3 text-violet-300" />
                      {formatCompactCount(v.commentCount)}
                    </span>
                  )}
                  {idx < videos.length - 1 && (
                    <button
                      type="button"
                      onClick={() => scrollToIndex(idx + 1)}
                      className="text-[#25F4EE] text-[0.625rem] font-semibold cursor-pointer"
                    >
                      ↑ Swipe / Next
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {loadingMore && (
          <div className="h-[160px] w-full flex items-center justify-center gap-2 text-xs text-slate-300 bg-black">
            <Loader2 className="w-4 h-4 animate-spin text-[#25F4EE]" />
            <span>আরও অনুমোদিত ভিডিও লোড হচ্ছে...</span>
          </div>
        )}
      </div>

      <InFeedQuickChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        token={token}
        currentUserId={currentUserId}
        shareVideo={activeVideo}
        onUnreadCountChange={onUnreadCountChange}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Real TikTok Content Posting API v2 Upload & Post Panel                     */
/* -------------------------------------------------------------------------- */

function TikTokUploadPanel({
  token,
  status,
  onReconnectWithUpload,
  onUploadComplete,
}: {
  token: string;
  status: TikTokStatusResponse | null;
  onReconnectWithUpload: () => void;
  onUploadComplete: () => void;
}) {
  const [creatorInfo, setCreatorInfo] = useState<TikTokCreatorInfo | null>(null);
  const [loadingCreator, setLoadingCreator] = useState(false);
  const [scopeMissing, setScopeMissing] = useState(false);
  const [creatorErr, setCreatorErr] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<'direct' | 'inbox'>('direct');
  const [title, setTitle] = useState('');
  const [privacyLevel, setPrivacyLevel] = useState('SELF_ONLY');
  const [disableComment, setDisableComment] = useState(false);
  const [disableDuet, setDisableDuet] = useState(false);
  const [disableStitch, setDisableStitch] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [publishId, setPublishId] = useState<string | null>(null);
  const [publishStatus, setPublishStatus] = useState<string | null>(null);
  const [publishFailReason, setPublishFailReason] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const loadCreatorInfo = useCallback(async () => {
    if (!status?.connected) return;
    setLoadingCreator(true);
    setCreatorErr(null);
    setScopeMissing(false);
    try {
      const res = await apiRequest<{ creatorInfo: TikTokCreatorInfo }>(
        '/api/social/tiktok/creator-info',
        { token },
      );
      setCreatorInfo(res.creatorInfo);
      const opts = res.creatorInfo?.privacyLevelOptions || ['SELF_ONLY'];
      setPrivacyLevel(opts.includes('SELF_ONLY') ? 'SELF_ONLY' : opts[0]);
      if (res.creatorInfo.commentDisabled) setDisableComment(true);
      if (res.creatorInfo.duetDisabled) setDisableDuet(true);
      if (res.creatorInfo.stitchDisabled) setDisableStitch(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Creator info load failed.';
      if (msg.toLowerCase().includes('scope') || (err as { status?: number })?.status === 403) {
        setScopeMissing(true);
      } else {
        setCreatorErr(msg);
      }
    } finally {
      setLoadingCreator(false);
    }
  }, [status?.connected, token]);

  useEffect(() => {
    if (status?.connected && status.canPublish) {
      void loadCreatorInfo();
    } else if (status?.connected && !status.canPublish && !status.canUpload) {
      setScopeMissing(true);
    } else if (status?.connected && !status.canPublish && status.canUpload) {
      setMode('inbox');
    }
  }, [status?.connected, status?.canPublish, status?.canUpload, loadCreatorInfo]);

  // Poll official publish status after upload completes
  useEffect(() => {
    if (!publishId) return;
    if (
      publishStatus === 'PUBLISH_COMPLETE' ||
      publishStatus === 'SEND_TO_USER_INBOX' ||
      publishStatus === 'FAILED'
    ) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const res = await apiRequest<{
          status?: string;
          failReason?: string;
        }>('/api/social/tiktok/publish-status', {
          method: 'POST',
          token,
          body: { publishId },
        });
        setPublishStatus(res.status || null);
        if (res.failReason) setPublishFailReason(res.failReason);
        if (res.status === 'PUBLISH_COMPLETE') onUploadComplete();
      } catch {
        // Keep polling briefly on transient network issues
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [publishId, publishStatus, token, onUploadComplete]);

  async function handleSubmitUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setUploadErr(null);
    setPublishId(null);
    setPublishStatus(null);
    setPublishFailReason(null);

    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('mode', mode);
      formData.append('title', title.trim());
      formData.append('privacyLevel', privacyLevel);
      formData.append('disableComment', String(disableComment));
      formData.append('disableDuet', String(disableDuet));
      formData.append('disableStitch', String(disableStitch));

      const resp = await fetch('/api/social/tiktok/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: formData,
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        publishId?: string;
        mode?: string;
        error?: string;
        scopeMissing?: boolean;
      };
      if (!resp.ok || !json.ok) {
        if (json.scopeMissing) setScopeMissing(true);
        throw new Error(json.error || 'TikTok upload failed.');
      }
      setPublishId(json.publishId || null);
      setPublishStatus('PROCESSING_UPLOAD');
      setFile(null);
      setTitle('');
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'ভিডিও আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploading(false);
    }
  }

  if (!status?.connected) {
    return (
      <section className="mw-neon-card rounded-2xl p-4 space-y-3 text-center">
        <Upload className="w-8 h-8 text-[#25F4EE] mx-auto" />
        <h3 className="text-sm font-bold text-white">Upload Video to TikTok</h3>
        <p className="text-xs text-[#a7a9c4]">
          সরাসরি TikTok অ্যাকাউন্টে ভিডিও পোস্ট বা Draft পাঠাতে প্রথমে Account ট্যাব থেকে TikTok কানেক্ট করুন।
        </p>
      </section>
    );
  }

  return (
    <section className="mw-neon-card rounded-2xl p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Film className="w-4 h-4 text-[#FE2C55]" />
          <span>Upload &amp; Post (Content Posting API)</span>
        </div>
        {status.canPublish && (
          <button
            type="button"
            onClick={() => void loadCreatorInfo()}
            className="text-[0.6875rem] text-cyan-300 hover:underline cursor-pointer"
          >
            Refresh
          </button>
        )}
      </div>

      {scopeMissing && (
        <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/35 space-y-2.5 text-xs text-amber-100">
          <p className="font-semibold">Upload permission প্রয়োজন</p>
          <p className="text-amber-100/90 leading-relaxed">
            আপনার বর্তমান TikTok কানেকশনে <code className="font-mono">video.publish</code> বা{' '}
            <code className="font-mono">video.upload</code> permission নেই। TikTok Developer Portal-এ
            Content Posting API চালু করে নিচের বাটনে চাপ দিয়ে Reconnect করুন।
          </p>
          <button
            type="button"
            onClick={onReconnectWithUpload}
            className="w-full py-2.5 rounded-xl bg-amber-400 text-black font-bold text-xs cursor-pointer hover:bg-amber-300"
          >
            Reconnect with Upload Permission
          </button>
        </div>
      )}

      {creatorErr && (
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {creatorErr}
        </div>
      )}

      {uploadErr && (
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {uploadErr}
        </div>
      )}

      {publishId && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 space-y-1 text-xs">
          <div className="flex items-center gap-2 font-bold text-emerald-200">
            {publishStatus === 'FAILED' ? (
              <AlertCircle className="w-4 h-4 text-rose-300" />
            ) : publishStatus === 'PUBLISH_COMPLETE' || publishStatus === 'SEND_TO_USER_INBOX' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            ) : (
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
            )}
            <span>Status: {publishStatus || 'PROCESSING_UPLOAD'}</span>
          </div>
          {publishFailReason && <p className="text-rose-200">Reason: {publishFailReason}</p>}
          {publishStatus === 'SEND_TO_USER_INBOX' && (
            <p className="text-emerald-100/90">
              ভিডিওটি আপনার TikTok Inbox/Draft-এ পাঠানো হয়েছে।
            </p>
          )}
          {publishStatus === 'PUBLISH_COMPLETE' && (
            <p className="text-emerald-100/90">
              ভিডিওটি সফলভাবে আপনার TikTok প্রোফাইলে পোস্ট হয়েছে।
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmitUpload} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
              mode === 'direct'
                ? 'bg-gradient-to-r from-[#25F4EE]/20 to-[#FE2C55]/20 border-cyan-400/50 text-white'
                : 'bg-black/35 border-white/10 text-slate-400'
            }`}
          >
            Direct Post
          </button>
          <button
            type="button"
            onClick={() => setMode('inbox')}
            className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
              mode === 'inbox'
                ? 'bg-gradient-to-r from-[#25F4EE]/20 to-[#FE2C55]/20 border-cyan-400/50 text-white'
                : 'bg-black/35 border-white/10 text-slate-400'
            }`}
          >
            Send to Draft/Inbox
          </button>
        </div>

        <label className="block rounded-2xl border border-dashed border-white/25 bg-black/35 p-4 text-center cursor-pointer hover:border-cyan-400/60 transition">
          <input
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          {file ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-cyan-200 truncate">{file.name}</p>
              <p className="text-[0.6875rem] text-slate-400">
                {(file.size / (1024 * 1024)).toFixed(1)} MB • Tap to change
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Upload className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-white">Select Video (MP4, MOV, WebM)</p>
              <p className="text-[0.6875rem] text-slate-400">Max 100 MB</p>
            </div>
          )}
        </label>

        {previewUrl && (
          <video
            src={previewUrl}
            controls
            playsInline
            className="w-full max-h-[260px] rounded-xl bg-black border border-white/10"
          />
        )}

        {mode === 'direct' && (
          <>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={2}
              maxLength={2200}
              placeholder="Video caption & #hashtags..."
              className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
            />

            <div className="space-y-1.5">
              <label className="text-[0.6875rem] font-semibold text-slate-300">
                Privacy {loadingCreator ? '(loading...)' : ''}
              </label>
              <select
                value={privacyLevel}
                onChange={(e) => setPrivacyLevel(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0e0b24] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                {(creatorInfo?.privacyLevelOptions || ['SELF_ONLY']).map((opt) => (
                  <option key={opt} value={opt}>
                    {PRIVACY_LABELS[opt] || opt}
                  </option>
                ))}
              </select>
              <p className="text-[0.625rem] text-slate-400">
                Note: Unaudited TikTok Developer apps are limited by TikTok to Private (SELF_ONLY) direct posts.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[0.6875rem]">
              <label className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={!disableComment}
                  disabled={creatorInfo?.commentDisabled}
                  onChange={(e) => setDisableComment(!e.target.checked)}
                />
                <span>Comment</span>
              </label>
              <label className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={!disableDuet}
                  disabled={creatorInfo?.duetDisabled}
                  onChange={(e) => setDisableDuet(!e.target.checked)}
                />
                <span>Duet</span>
              </label>
              <label className="flex items-center gap-1.5 bg-black/35 border border-white/10 rounded-xl px-2.5 py-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={!disableStitch}
                  disabled={creatorInfo?.stitchDisabled}
                  onChange={(e) => setDisableStitch(!e.target.checked)}
                />
                <span>Stitch</span>
              </label>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={!file || uploading || scopeMissing}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#25F4EE] via-violet-600 to-[#FE2C55] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Uploading to TikTok...</span>
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              <span>{mode === 'direct' ? 'Post to TikTok' : 'Upload to TikTok Inbox'}</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Social Media -> TikTok View                                           */
/* -------------------------------------------------------------------------- */

interface SocialMediaTikTokViewProps {
  token: string;
  currentUserId?: string;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

export function SocialMediaTikTokView({
  token,
  currentUserId,
  onRegisterBackHandler,
}: SocialMediaTikTokViewProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<'list' | 'tiktok'>('list');
  const [activeTab, setActiveTab] = useState<TikTokTab>('feed');
  const [status, setStatus] = useState<TikTokStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [videos, setVideos] = useState<TikTokVideoItem[]>([]);
  const [videoCursor, setVideoCursor] = useState<number | null>(null);
  const [hasMoreVideos, setHasMoreVideos] = useState(false);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [loadingMoreVideos, setLoadingMoreVideos] = useState(false);
  const [videoScopeMissing, setVideoScopeMissing] = useState(false);

  const [savedQueue, setSavedQueue] = useState<TikTokVideoItem[]>(() =>
    loadSavedQueue(currentUserId),
  );
  const [linkInput, setLinkInput] = useState('');
  const [loadingEmbed, setLoadingEmbed] = useState(false);

  const [feedOpen, setFeedOpen] = useState(false);
  const [feedInitialIndex, setFeedInitialIndex] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const isNativeApk =
    typeof window !== 'undefined' && typeof window.MiskatNative?.openTikTokInApp === 'function';

  const displayCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : status?.redirectUri || '';

  useEffect(() => {
    setSavedQueue(loadSavedQueue(currentUserId));
  }, [currentUserId]);

  const combinedFeed = useMemo<TikTokVideoItem[]>(() => {
    const seen = new Set<string>();
    const merged: TikTokVideoItem[] = [];
    for (const v of videos) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        merged.push({ ...v, source: 'account', authorName: status?.profile?.displayName });
      }
    }
    for (const s of savedQueue) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        merged.push({ ...s, source: 'saved' });
      }
    }
    return merged;
  }, [videos, savedQueue, status?.profile?.displayName]);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    const handler = () => {
      if (chatOpen) {
        setChatOpen(false);
        return true;
      }
      if (feedOpen) {
        setFeedOpen(false);
        return true;
      }
      if (selectedPlatform === 'tiktok') {
        setSelectedPlatform('list');
        return true;
      }
      return false;
    };
    onRegisterBackHandler(handler);
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler, chatOpen, feedOpen, selectedPlatform]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadVideos = useCallback(
    async (opts?: { append?: boolean; cursor?: number | null }) => {
      const isAppend = Boolean(opts?.append);
      if (isAppend) setLoadingMoreVideos(true);
      else {
        setLoadingVideos(true);
        setVideoScopeMissing(false);
      }
      try {
        const qs = new URLSearchParams({ max: '20' });
        if (isAppend && opts?.cursor) qs.set('cursor', String(opts.cursor));
        const res = await apiRequest<TikTokVideoListResponse>(
          `/api/social/tiktok/videos?${qs.toString()}`,
          { token },
        );
        const incoming = Array.isArray(res.videos) ? res.videos : [];
        if (isAppend) {
          setVideos((prev) => {
            const ids = new Set(prev.map((p) => p.id));
            return [...prev, ...incoming.filter((n) => !ids.has(n.id))];
          });
        } else {
          setVideos(incoming);
        }
        setVideoCursor(res.cursor ?? null);
        setHasMoreVideos(Boolean(res.hasMore && res.cursor));
        setVideoScopeMissing(Boolean(res.scopeMissing));
      } catch {
        if (!isAppend) {
          setVideos([]);
          setVideoCursor(null);
          setHasMoreVideos(false);
        }
      } finally {
        if (isAppend) setLoadingMoreVideos(false);
        else setLoadingVideos(false);
      }
    },
    [token],
  );

  const handleLoadMoreVideos = useCallback(() => {
    if (loadingMoreVideos || !hasMoreVideos || !videoCursor) return;
    void loadVideos({ append: true, cursor: videoCursor });
  }, [loadingMoreVideos, hasMoreVideos, videoCursor, loadVideos]);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await apiRequest<TikTokStatusResponse>('/api/social/tiktok/status', { token });
      setStatus(res);
      if (res.connected) void loadVideos();
      else {
        setVideos([]);
        setVideoCursor(null);
        setHasMoreVideos(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not check TikTok status.');
    } finally {
      setLoadingStatus(false);
    }
  }, [token, loadVideos]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg(null);
        setSuccessMsg('TikTok অ্যাকাউন্ট সফলভাবে কানেক্ট হয়েছে।');
        void fetchStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg(event.data?.error || 'TikTok কানেকশন বাতিল বা ব্যর্থ হয়েছে।');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [fetchStatus, stopPolling]);

  function openInAppViewer(url = 'https://www.tiktok.com') {
    if (isNativeApk && window.MiskatNative?.openTikTokInApp) {
      window.MiskatNative.openTikTokInApp(url);
      return;
    }
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) setErrorMsg('পপআপ ব্লক হয়েছে। ব্রাউজারে পপআপ অনুমতি দিন।');
  }

  function openFeedAt(index: number) {
    if (combinedFeed.length === 0) return;
    setFeedInitialIndex(Math.max(0, Math.min(combinedFeed.length - 1, index)));
    setFeedOpen(true);
  }

  async function handleConnectTikTok(includeUpload = false) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setConnecting(true);
    try {
      const urlPath = includeUpload
        ? '/api/social/tiktok/auth/url?includeUpload=1'
        : '/api/social/tiktok/auth/url';
      const res = await apiRequest<{ url: string }>(urlPath, { token });
      const popup = window.open(res.url, 'tiktok_oauth_popup', 'width=560,height=720');
      if (!popup) {
        setConnecting(false);
        setErrorMsg('পপআপ ব্লক হয়েছে। অনুগ্রহ করে এই সাইটের জন্য পপআপ Allow করুন।');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await fetchStatus();
      }, 600);
    } catch (err) {
      setConnecting(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'TikTok OAuth শুরু করা যায়নি। Secrets সেট করা আছে কিনা দেখুন।',
      );
    }
  }

  async function handleDisconnectTikTok() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDisconnecting(true);
    try {
      await apiRequest('/api/social/tiktok/disconnect', { method: 'POST', token });
      setVideos([]);
      setVideoCursor(null);
      setHasMoreVideos(false);
      setFeedOpen(false);
      setSuccessMsg('TikTok অ্যাকাউন্ট সফলভাবে ডিসকানেক্ট করা হয়েছে।');
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Disconnect করা যায়নি।');
    } finally {
      setDisconnecting(false);
    }
  }

  async function handleAddLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = linkInput.trim();
    if (!cleaned) return;
    setErrorMsg(null);
    setLoadingEmbed(true);
    try {
      const data = await apiRequest<TikTokOEmbedResponse>(
        `/api/social/tiktok/oembed?url=${encodeURIComponent(cleaned)}`,
        { token },
      );
      if (!data.embedUrl && !data.playerUrl) {
        setErrorMsg('এই লিংক থেকে অফিসিয়াল Embed Player পাওয়া যায়নি।');
        return;
      }
      const itemId = data.videoId || `oembed-${Date.now()}`;
      const newItem: TikTokVideoItem = {
        id: itemId,
        title: data.title || 'TikTok Video',
        description: '',
        coverImageUrl: data.thumbnailUrl,
        shareUrl: data.canonicalUrl,
        embedUrl: data.embedUrl,
        playerUrl: data.playerUrl,
        duration: 0,
        createTime: Date.now(),
        likeCount: null,
        commentCount: null,
        shareCount: null,
        viewCount: null,
        source: 'saved',
        authorName: data.authorName || 'TikTok',
      };
      const nextSaved = [newItem, ...savedQueue.filter((q) => q.id !== itemId)].slice(0, 50);
      setSavedQueue(nextSaved);
      persistSavedQueue(currentUserId, nextSaved);
      setLinkInput('');
      const existingIdx = videos.findIndex((v) => v.id === itemId);
      setFeedInitialIndex(existingIdx >= 0 ? existingIdx : videos.length);
      setFeedOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'TikTok ভিডিও লোড করা যায়নি।');
    } finally {
      setLoadingEmbed(false);
    }
  }

  function handleRemoveSavedVideo(id: string) {
    const next = savedQueue.filter((q) => q.id !== id);
    setSavedQueue(next);
    persistSavedQueue(currentUserId, next);
  }

  async function handleCopyRedirectUri() {
    try {
      await navigator.clipboard.writeText(displayCallbackUrl);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      setErrorMsg('Callback URL কপি করা যায়নি।');
    }
  }

  function renderSectionIcon(kind: (typeof IN_APP_SECTIONS)[number]['icon']) {
    switch (kind) {
      case 'foryou':
        return <Compass className="w-4 h-4 text-[#25F4EE]" />;
      case 'following':
        return <Users className="w-4 h-4 text-violet-300" />;
      case 'friends':
        return <Heart className="w-4 h-4 text-[#FE2C55]" />;
      case 'search':
        return <Search className="w-4 h-4 text-cyan-300" />;
      case 'notif':
        return <Bell className="w-4 h-4 text-amber-300" />;
      default:
        return <User className="w-4 h-4 text-emerald-300" />;
    }
  }

  // --- Screen 1: Social Media Hub ---
  if (selectedPlatform === 'list') {
    return (
      <div className="space-y-4">
        <div className="mw-neon-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#25F4EE]/20 via-violet-500/20 to-[#FE2C55]/25 border border-white/15 flex items-center justify-center shrink-0">
            <Video className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white">Social Media</h3>
            <p className="text-xs text-[#a7a9c4]">
              MISKAT WIRE অ্যাপের ভিতরেই ফুল-স্ক্রিন ভিডিও ফিড, আপলোড ও চ্যাট একসাথে ব্যবহার করুন।
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSelectedPlatform('tiktok')}
          className="w-full mw-neon-card rounded-2xl p-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.06] cursor-pointer transition"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-black border border-white/20 flex items-center justify-center shrink-0 shadow-lg">
              <TikTokBrandIcon className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="text-[0.96875rem] font-bold text-white flex items-center gap-2">
                <span>TikTok</span>
                {status?.connected && (
                  <span className="text-[0.6875rem] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Connected
                  </span>
                )}
              </div>
              <div className="text-xs text-[#a7a9c4] truncate">
                {loadingStatus
                  ? 'স্ট্যাটাস চেক করা হচ্ছে...'
                  : status?.connected && status.profile
                    ? `${status.profile.displayName} • ${videos.length}${hasMoreVideos ? '+' : ''} ভিডিও ও Upload`
                    : 'ইন-অ্যাপ ভার্টিকাল ফিড, Upload API ও OAuth লগইন'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#a7a9c4] shrink-0" />
        </button>
      </div>
    );
  }

  // --- Screen 2: Settings -> Social Media -> TikTok ---
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelectedPlatform('list')}
          className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
        >
          ← Back to Social Media
        </button>
        <button
          type="button"
          onClick={() => void fetchStatus()}
          className="text-xs text-[#a7a9c4] hover:text-white flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingStatus || loadingVideos ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 flex items-start justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-start justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Tab Bar */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/45 border border-white/10">
        {(
          [
            { id: 'feed', label: 'Feed', icon: Play },
            { id: 'upload', label: 'Upload', icon: Upload },
            { id: 'account', label: 'Account', icon: User },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                active
                  ? 'bg-gradient-to-r from-[#25F4EE]/20 via-violet-500/25 to-[#FE2C55]/20 border border-white/20 text-white'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: IN-APP FEED */}
      {activeTab === 'feed' && (
        <div className="space-y-4">
          {/* Primary Hero: Start Full-Screen Vertical Feed */}
          <section className="mw-neon-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-black border border-white/20 flex items-center justify-center shrink-0">
                <TikTokBrandIcon className="w-7 h-7" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-white">In-App TikTok Feed</h3>
                <p className="text-xs text-[#a7a9c4]">
                  {combinedFeed.length > 0
                    ? `${combinedFeed.length}${hasMoreVideos ? '+' : ''}টি আসল ভিডিও প্রস্তুত — Swipe Up, Auto-Next ও Quick Chat সহ।`
                    : 'TikTok অ্যাকাউন্ট কানেক্ট করুন বা পাবলিক লিংক যোগ করে অ্যাপের ভিতরেই ভিডিও দেখুন।'}
                </p>
              </div>
            </div>

            {combinedFeed.length > 0 ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openFeedAt(0)}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-[#25F4EE] via-violet-600 to-[#FE2C55] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Full-Screen Feed</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className="relative px-3.5 min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                  title="Open Quick Chat"
                  aria-label="Open Quick Chat"
                >
                  <MessageCircle className="w-4.5 h-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FE2C55] text-white text-[0.625rem] font-bold flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={connecting || !status?.configured}
                onClick={() => void handleConnectTikTok(false)}
                className="w-full min-h-[44px] rounded-xl bg-white text-black hover:bg-slate-200 disabled:opacity-50 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <TikTokBrandIcon className="w-4 h-4" />
                )}
                <span>
                  {status?.connected
                    ? 'Reload Videos'
                    : connecting
                      ? 'Connecting TikTok...'
                      : 'Connect TikTok Account'}
                </span>
              </button>
            )}
          </section>

          {/* Native Android In-App TikTok Sections (For You, Following, Friends, Search, etc.) */}
          {isNativeApk && (
            <section className="mw-neon-card rounded-2xl p-4 space-y-2.5">
              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-white">
                  Full TikTok Inside MISKAT WIRE (In-App Viewer)
                </h4>
                <p className="text-[0.6875rem] text-[#a7a9c4]">
                  For You, Following, Friends, Like, Comment, Follow ও Search সরাসরি MISKAT WIRE-এর ভিতরেই (আলাদা TikTok APK ছাড়া) ওপেন হবে।
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {IN_APP_SECTIONS.map((sec) => (
                  <button
                    key={sec.label}
                    type="button"
                    onClick={() => openInAppViewer(sec.url)}
                    className="p-2.5 rounded-xl bg-black/45 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1.5 cursor-pointer transition"
                  >
                    {renderSectionIcon(sec.icon)}
                    <span className="text-[0.6875rem] font-semibold text-white">{sec.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Add Public Video Link via Official oEmbed */}
          <section className="mw-neon-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Plus className="w-4 h-4 text-[#25F4EE]" />
                <span>Add Public Video to Feed</span>
              </div>
              {savedQueue.length > 0 && (
                <span className="text-[0.6875rem] text-cyan-300 font-mono-tabular">
                  {savedQueue.length} saved
                </span>
              )}
            </div>
            <form onSubmit={handleAddLinkSubmit} className="flex gap-2">
              <input
                type="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://www.tiktok.com/@user/video/..."
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={loadingEmbed || !linkInput.trim()}
                className="px-4 py-2.5 rounded-xl mw-neon-btn text-white text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {loadingEmbed ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>Watch</span>
              </button>
            </form>

            {savedQueue.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {savedQueue.map((sv) => {
                  const targetIdx = combinedFeed.findIndex((c) => c.id === sv.id);
                  return (
                    <div
                      key={sv.id}
                      className="relative w-24 shrink-0 rounded-xl overflow-hidden border border-white/15 bg-black aspect-[9/14]"
                    >
                      <button
                        type="button"
                        onClick={() => openFeedAt(targetIdx >= 0 ? targetIdx : 0)}
                        className="w-full h-full cursor-pointer text-left"
                      >
                        <TikTokCoverImage
                          src={sv.coverImageUrl}
                          alt={sv.title || 'TikTok video'}
                          compact
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex flex-col justify-end p-1.5">
                          <span className="text-[0.625rem] font-semibold text-white line-clamp-2">
                            {sv.title || 'TikTok'}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSavedVideo(sv.id)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-slate-200 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                        title="Remove from queue"
                        aria-label="Remove saved video"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Authorized User Videos Grid */}
          {status?.connected && (
            <section className="mw-neon-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white">
                  Your TikTok Videos ({videos.length}
                  {hasMoreVideos ? '+' : ''})
                </h4>
                <button
                  type="button"
                  onClick={() => void loadVideos()}
                  className="text-[0.6875rem] text-cyan-300 hover:underline cursor-pointer"
                >
                  Reload
                </button>
              </div>
              {loadingVideos ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>আপনার ভিডিওগুলো লোড হচ্ছে...</span>
                </div>
              ) : videoScopeMissing ? (
                <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-xl p-2.5">
                  ভিডিও তালিকা দেখাতে TikTok Developer Portal-এ <code className="font-mono">video.list</code> permission approve করতে হবে।
                </p>
              ) : videos.length === 0 ? (
                <p className="text-xs text-slate-400">কোনো পাবলিক TikTok ভিডিও পাওয়া যায়নি।</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {videos.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => openFeedAt(idx)}
                        className="group relative rounded-xl overflow-hidden bg-black border border-white/10 text-left cursor-pointer aspect-[9/14]"
                      >
                        <TikTokCoverImage
                          src={v.coverImageUrl}
                          alt={v.title || v.description || 'TikTok video'}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                        <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex flex-col justify-end p-2">
                          <div className="text-[0.6875rem] font-semibold text-white line-clamp-2">
                            {v.title || v.description || 'TikTok Video'}
                          </div>
                          <div className="text-[0.625rem] text-slate-300 font-mono-tabular">
                            {v.viewCount !== null
                              ? `${formatCompactCount(v.viewCount)} views`
                              : 'Tap to watch'}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  {hasMoreVideos && (
                    <button
                      type="button"
                      disabled={loadingMoreVideos}
                      onClick={handleLoadMoreVideos}
                      className="w-full py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-semibold text-cyan-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {loadingMoreVideos ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading more videos...</span>
                        </>
                      ) : (
                        <span>Load More Videos</span>
                      )}
                    </button>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 2: REAL UPLOAD & POST (Content Posting API v2) */}
      {activeTab === 'upload' && (
        <TikTokUploadPanel
          token={token}
          status={status}
          onReconnectWithUpload={() => void handleConnectTikTok(true)}
          onUploadComplete={() => void loadVideos()}
        />
      )}

      {/* TAB 3: ACCOUNT & HONEST OFFICIAL API CAPABILITY SUMMARY */}
      {activeTab === 'account' && (
        <div className="space-y-4">
          <section className="mw-neon-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>TikTok Account (Official API)</span>
            </div>

            {loadingStatus ? (
              <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>TikTok অ্যাকাউন্ট স্ট্যাটাস লোড হচ্ছে...</span>
              </div>
            ) : status?.connected ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/40 border border-white/10">
                  <div className="flex items-center gap-3 min-w-0">
                    {status.profile?.avatarUrl ? (
                      <img
                        src={status.profile.avatarUrl}
                        alt={status.profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover border border-white/20 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-black border border-white/20 flex items-center justify-center shrink-0">
                        <TikTokBrandIcon className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                        <span className="truncate">
                          {status.profile?.displayName || 'TikTok Connected'}
                        </span>
                        {status.profile?.isVerified && (
                          <BadgeCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                        )}
                      </div>
                      {status.profile?.bioDescription && (
                        <p className="text-xs text-slate-400 line-clamp-2">
                          {status.profile.bioDescription}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disconnecting}
                    onClick={handleDisconnectTikTok}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-200 cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{disconnecting ? '...' : 'Disconnect'}</span>
                  </button>
                </div>

                {status.profile && (
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-black/35 border border-white/10">
                      <div className="text-xs font-bold text-white font-mono-tabular">
                        {formatCompactCount(status.profile.followerCount)}
                      </div>
                      <div className="text-[0.625rem] text-slate-400">Followers</div>
                    </div>
                    <div className="p-2 rounded-xl bg-black/35 border border-white/10">
                      <div className="text-xs font-bold text-white font-mono-tabular">
                        {formatCompactCount(status.profile.followingCount)}
                      </div>
                      <div className="text-[0.625rem] text-slate-400">Following</div>
                    </div>
                    <div className="p-2 rounded-xl bg-black/35 border border-white/10">
                      <div className="text-xs font-bold text-white font-mono-tabular">
                        {formatCompactCount(status.profile.likesCount)}
                      </div>
                      <div className="text-[0.625rem] text-slate-400">Likes</div>
                    </div>
                    <div className="p-2 rounded-xl bg-black/35 border border-white/10">
                      <div className="text-xs font-bold text-white font-mono-tabular">
                        {formatCompactCount(status.profile.videoCount)}
                      </div>
                      <div className="text-[0.625rem] text-slate-400">Videos</div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleConnectTikTok(true)}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  Reconnect / Update Permissions (with Upload)
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#a7a9c4] leading-relaxed">
                  অফিসিয়াল TikTok Login Kit (OAuth 2.0 + PKCE) দিয়ে আপনার TikTok প্রোফাইল ও ভিডিওগুলো MISKAT WIRE-এর ভিতরে কানেক্ট করুন।
                </p>
                {status && !status.configured && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-2 text-xs text-amber-100">
                    <p className="font-semibold">TikTok Developer Credentials সেট করা হয়নি</p>
                    <p className="text-amber-100/90 leading-relaxed">
                      Secrets-এ <code className="font-mono">TIKTOK_CLIENT_KEY</code> এবং{' '}
                      <code className="font-mono">TIKTOK_CLIENT_SECRET</code> যোগ করুন। Redirect URI:
                    </p>
                    <div className="flex items-center gap-2 bg-black/45 px-2.5 py-2 rounded-lg border border-white/10">
                      <Link2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <code className="text-[0.6875rem] text-cyan-200 truncate flex-1 font-mono">
                        {displayCallbackUrl}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyRedirectUri}
                        className="text-cyan-300 hover:text-white cursor-pointer shrink-0"
                        title="Copy Redirect URI"
                      >
                        {copiedUri ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={connecting || !status?.configured}
                  onClick={() => void handleConnectTikTok(false)}
                  className="w-full min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 disabled:opacity-50 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  {connecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <TikTokBrandIcon className="w-4 h-4" />
                  )}
                  <span>{connecting ? 'Connecting TikTok...' : 'Connect TikTok Account'}</span>
                </button>
              </div>
            )}
          </section>

          {/* Honest Official TikTok API Capabilities Summary */}
          <section className="mw-neon-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Info className="w-4 h-4 text-cyan-300" />
              <span>Official TikTok API সীমাবদ্ধতা (স্বচ্ছ তথ্য)</span>
            </div>
            <ul className="space-y-1.5 text-[0.6875rem] text-slate-300 leading-relaxed">
              <li>
                <strong className="text-emerald-300">Official API দিয়ে সরাসরি চলে:</strong>{' '}
                Login/Logout, Profile &amp; Stats, আপনার নিজের ভিডিও ফিড, Public oEmbed প্লেয়ার, Music info (player-এ), এবং Content Posting API দিয়ে ভিডিও Upload/Post (permission approved হলে)।
              </li>
              <li>
                <strong className="text-amber-300">TikTok API উন্মুক্ত করে না (Fake করা হয়নি):</strong>{' '}
                For You Feed, Following/Friends Feed, Search, Like, Comment, Follow, Notifications ও Edit Profile — এগুলোর জন্য TikTok কোনো public API দেয় না। Android APK-তে এগুলো MISKAT WIRE-এর নিজস্ব <strong>In-App TikTok Viewer</strong> দিয়ে ভিতরেই ব্যবহার করা যায়।
              </li>
            </ul>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => openInAppViewer('https://www.tiktok.com')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[0.6875rem] font-semibold text-white cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isNativeApk ? 'Open In-App TikTok Viewer' : 'Open TikTok Web'}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Full-Screen Vertical Scroll Feed */}
      {feedOpen && combinedFeed.length > 0 && (
        <FullScreenTikTokFeed
          videos={combinedFeed}
          initialIndex={feedInitialIndex}
          profileName={status?.profile?.displayName}
          hasMore={hasMoreVideos}
          loadingMore={loadingMoreVideos}
          onLoadMore={handleLoadMoreVideos}
          onClose={() => {
            setChatOpen(false);
            setFeedOpen(false);
          }}
          onOpenInAppViewer={openInAppViewer}
          isNativeApk={isNativeApk}
          token={token}
          currentUserId={currentUserId}
          chatOpen={chatOpen}
          setChatOpen={setChatOpen}
          unreadCount={unreadCount}
          onUnreadCountChange={setUnreadCount}
        />
      )}

      {!feedOpen && (
        <InFeedQuickChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          token={token}
          currentUserId={currentUserId}
          shareVideo={combinedFeed[0] || null}
          onUnreadCountChange={setUnreadCount}
        />
      )}
    </div>
  );
}
