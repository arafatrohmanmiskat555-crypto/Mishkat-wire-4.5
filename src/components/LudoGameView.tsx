import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  Dices,
  History,
  Link2,
  LogOut,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ContactEntry,
  ConversationSummary,
  LudoColor,
  LudoLeaderboardEntry,
  LudoMatchHistoryItem,
  LudoPlayerState,
  LudoProfile,
  LudoPublicRoom,
  LudoReaction,
  UserProfile,
} from '../types/chat';
import { apiRequest } from '../utils/api';
import {
  LUDO_HOME_LANES,
  LUDO_HOME_YARDS,
  LUDO_MAIN_TRACK,
  LUDO_SAFE_INDICES,
  LUDO_START_INDICES,
  LUDO_STAR_INDICES,
  getColorMeta,
  getTokenGridCoord,
} from '../utils/ludoBoard';
import { ludoSound } from '../utils/ludoSound';
import { Avatar } from './BrandMark';

interface LudoRoomSummary {
  id: string;
  code: string;
  hostName: string;
  maxPlayers: 2 | 4;
  playerCount: number;
  status: LudoPublicRoom['status'];
  createdAt: number;
}

export interface LudoGameViewProps {
  token: string;
  currentUser: UserProfile;
  contacts: ContactEntry[];
  conversations: ConversationSummary[];
  initialRoomCode?: string | null;
  onClearInitialRoomCode?: () => void;
  sendWsMessage: (payload: Record<string, unknown>) => boolean;
  activeRoom: LudoPublicRoom | null;
  onRoomChange: (room: LudoPublicRoom | null) => void;
  latestReaction?: LudoReaction | null;
  lastError?: string | null;
  onClearError?: () => void;
  rematchNotice?: { oldCode: string; newRoomCode: string; byName: string } | null;
  onClearRematchNotice?: () => void;
  onBack: () => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

type HubTab = 'play' | 'leaderboard' | 'history' | 'profile';

const QUICK_EMOJIS = ['🔥', '😂', '👏', '😮', '😢', '👑', '🎲', '💪'];

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

function LudoDiceFace({
  value,
  rolling,
  canRoll,
  accentHex,
  onClick,
}: {
  value: number | null;
  rolling: boolean;
  canRoll: boolean;
  accentHex: string;
  onClick: () => void;
}) {
  const shown = value && value >= 1 && value <= 6 ? value : 6;
  const pips = DICE_PIPS[shown] || DICE_PIPS[6];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!canRoll}
      aria-label={canRoll ? 'Roll dice' : `Dice shows ${shown}`}
      className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-2xl flex items-center justify-center transition-transform duration-200 select-none shrink-0 ${
        canRoll
          ? 'cursor-pointer active:scale-95 ring-2 ring-offset-2 ring-offset-[#0b0820] hover:scale-105'
          : 'cursor-default opacity-85'
      } ${rolling ? 'animate-spin' : ''}`}
      style={{
        background: 'linear-gradient(145deg, #ffffff 0%, #e0e7ff 55%, #c7d2fe 100%)',
        boxShadow: canRoll
          ? `0 0 24px ${accentHex}aa, 0 8px 18px rgba(0,0,0,0.45), inset 0 -3px 6px rgba(79,70,229,0.28)`
          : '0 6px 14px rgba(0,0,0,0.35), inset 0 -3px 6px rgba(15,23,42,0.18)',
        borderColor: accentHex,
        ['--tw-ring-color' as string]: accentHex,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-12 h-12 sm:w-14 sm:h-14">
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={shown === 1 ? 13 : 9.5}
            fill={shown === 6 ? '#6d28d9' : shown === 1 ? '#0284c7' : '#1e1b4b'}
          />
        ))}
      </svg>
    </button>
  );
}

export function LudoGameView({
  token,
  currentUser,
  contacts,
  conversations,
  initialRoomCode,
  onClearInitialRoomCode,
  sendWsMessage,
  activeRoom,
  onRoomChange,
  latestReaction,
  lastError,
  onClearError,
  rematchNotice,
  onClearRematchNotice,
  onBack,
  onRegisterBackHandler,
}: LudoGameViewProps) {
  const [hubTab, setHubTab] = useState<HubTab>('play');
  const [profile, setProfile] = useState<LudoProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LudoLeaderboardEntry[]>([]);
  const [history, setHistory] = useState<LudoMatchHistoryItem[]>([]);
  const [publicRooms, setPublicRooms] = useState<LudoRoomSummary[]>([]);
  const [loadingHub, setLoadingHub] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [createMode, setCreateMode] = useState<2 | 4>(2);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => ludoSound.isMuted());

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [chatText, setChatText] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);
  const lastChatLenRef = useRef(0);

  const [rollingAnim, setRollingAnim] = useState(false);
  const [displayDice, setDisplayDice] = useState<number | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<LudoReaction[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());
  const prevDiceSeqRef = useRef<number>(0);
  const prevMoveAtRef = useRef<number>(0);
  const prevTurnRef = useRef<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const autoJoinHandledRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (lastError) {
      showToast(lastError);
      onClearError?.();
    }
  }, [lastError, onClearError, showToast]);

  const loadHubData = useCallback(async () => {
    try {
      const [profRes, roomsRes, lbRes, histRes] = await Promise.all([
        apiRequest<{ profile: LudoProfile; activeRoom: LudoPublicRoom | null }>('/api/ludo/profile', {
          token,
        }),
        apiRequest<{ rooms: LudoRoomSummary[]; activeRoom: LudoPublicRoom | null }>(
          '/api/ludo/rooms',
          { token },
        ),
        apiRequest<{ leaderboard: LudoLeaderboardEntry[] }>('/api/ludo/leaderboard', { token }),
        apiRequest<{ history: LudoMatchHistoryItem[] }>('/api/ludo/history', { token }),
      ]);
      setProfile(profRes.profile);
      setPublicRooms(roomsRes.rooms || []);
      setLeaderboard(lbRes.leaderboard || []);
      setHistory(histRes.history || []);
      if (profRes.activeRoom) {
        onRoomChange(profRes.activeRoom);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingHub(false);
    }
  }, [token, onRoomChange]);

  useEffect(() => {
    void loadHubData();
    sendWsMessage({ type: 'ludo:sync' });
  }, [loadHubData, sendWsMessage]);

  // Handle invite link deep-join (?ludoRoom=CODE)
  useEffect(() => {
    if (!initialRoomCode) return;
    const clean = initialRoomCode.trim().toUpperCase();
    if (!clean || autoJoinHandledRef.current === clean) return;
    autoJoinHandledRef.current = clean;
    setJoinCodeInput(clean);
    void (async () => {
      try {
        const res = await apiRequest<{ room: LudoPublicRoom }>('/api/ludo/rooms/join', {
          method: 'POST',
          token,
          body: { code: clean },
        });
        onRoomChange(res.room);
        showToast(`Joined Room ${res.room.code}!`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Room join করা যায়নি।');
      } finally {
        onClearInitialRoomCode?.();
      }
    })();
  }, [initialRoomCode, token, onRoomChange, onClearInitialRoomCode, showToast]);

  // Android hardware back handler
  useEffect(() => {
    if (!onRegisterBackHandler) return;
    const handler = (): boolean => {
      if (showInviteModal) {
        setShowInviteModal(false);
        return true;
      }
      if (showChatDrawer) {
        setShowChatDrawer(false);
        return true;
      }
      onBack();
      return true;
    };
    onRegisterBackHandler(handler);
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler, showInviteModal, showChatDrawer, onBack]);

  // Turn countdown timer
  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'playing') return;
    const t = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [activeRoom?.id, activeRoom?.status]);

  // Dice roll & move & victory sound + animations synced across all players
  useEffect(() => {
    if (!activeRoom) {
      prevDiceSeqRef.current = 0;
      prevMoveAtRef.current = 0;
      prevTurnRef.current = null;
      prevStatusRef.current = null;
      setDisplayDice(null);
      return;
    }

    if (activeRoom.diceRollSeq > prevDiceSeqRef.current && activeRoom.diceValue !== null) {
      prevDiceSeqRef.current = activeRoom.diceRollSeq;
      const finalVal = activeRoom.diceValue;
      setRollingAnim(true);
      ludoSound.playDiceRoll();
      const iv = window.setInterval(() => {
        setDisplayDice(Math.floor(Math.random() * 6) + 1);
      }, 60);
      const done = window.setTimeout(() => {
        window.clearInterval(iv);
        setRollingAnim(false);
        setDisplayDice(finalVal);
        if (finalVal === 6) ludoSound.playSix();
      }, 360);
      return () => {
        window.clearInterval(iv);
        window.clearTimeout(done);
      };
    }

    if (activeRoom.diceValue === null && !rollingAnim) {
      setDisplayDice(null);
    }
  }, [activeRoom?.diceRollSeq, activeRoom?.diceValue, rollingAnim]);

  useEffect(() => {
    if (!activeRoom) return;
    const mv = activeRoom.lastMove;
    if (mv && mv.at > prevMoveAtRef.current) {
      prevMoveAtRef.current = mv.at;
      if (mv.captured) ludoSound.playCapture();
      else if (mv.reachedHome) ludoSound.playHomeGoal();
      else ludoSound.playMove();
    }
    if (
      activeRoom.status === 'playing' &&
      activeRoom.currentTurnUserId === currentUser.id &&
      prevTurnRef.current !== currentUser.id
    ) {
      ludoSound.playTurnAlert();
    }
    prevTurnRef.current = activeRoom.currentTurnUserId;

    if (activeRoom.status === 'finished' && prevStatusRef.current !== 'finished') {
      ludoSound.playVictory();
      void loadHubData();
    }
    prevStatusRef.current = activeRoom.status;
  }, [activeRoom, currentUser.id, loadHubData]);

  // Track unread in-game chat
  useEffect(() => {
    const len = activeRoom?.chat?.length || 0;
    if (len > lastChatLenRef.current) {
      const added = len - lastChatLenRef.current;
      if (!showChatDrawer) setUnreadChat((u) => u + added);
      else {
        window.setTimeout(() => {
          chatScrollRef.current?.scrollTo({
            top: chatScrollRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }, 50);
      }
    }
    lastChatLenRef.current = len;
  }, [activeRoom?.chat?.length, showChatDrawer]);

  // Incoming floating emoji reactions
  useEffect(() => {
    if (!latestReaction) return;
    if (!activeRoom) return;
    setFloatingReactions((prev) => [...prev.slice(-10), latestReaction]);
    const t = window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== latestReaction.id));
    }, 2200);
    return () => window.clearTimeout(t);
  }, [latestReaction, activeRoom]);

  const myPlayer = useMemo(
    () => activeRoom?.players.find((p) => p.userId === currentUser.id) || null,
    [activeRoom, currentUser.id],
  );
  const currentTurnPlayer = useMemo(
    () => activeRoom?.players.find((p) => p.userId === activeRoom.currentTurnUserId) || null,
    [activeRoom],
  );
  const isMyTurn = Boolean(
    activeRoom?.status === 'playing' && activeRoom.currentTurnUserId === currentUser.id,
  );
  const canRollNow = Boolean(isMyTurn && !activeRoom?.awaitingMove && !rollingAnim);

  const inviteCandidates = useMemo(() => {
    const map = new Map<string, { id: string; name: string; phone: string; avatarUrl: string | null; isOnline: boolean }>();
    for (const c of contacts) {
      if (c.contactUserId && c.contactUserId !== currentUser.id) {
        map.set(c.contactUserId, {
          id: c.contactUserId,
          name: c.savedName || c.user?.name || c.phone,
          phone: c.phone,
          avatarUrl: c.user?.avatarUrl ?? null,
          isOnline: Boolean(c.user?.canViewOnline && c.user?.isOnline),
        });
      }
    }
    for (const conv of conversations) {
      if (conv.peer.id === currentUser.id || map.has(conv.peer.id)) continue;
      map.set(conv.peer.id, {
        id: conv.peer.id,
        name: conv.peer.savedName || conv.peer.name,
        phone: conv.peer.phone,
        avatarUrl: conv.peer.avatarUrl,
        isOnline: Boolean(conv.peer.canViewOnline && conv.peer.isOnline),
      });
    }
    return Array.from(map.values()).sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
  }, [contacts, conversations, currentUser.id]);

  // Actions
  async function handleQuickMatch(maxPlayers: 2 | 4) {
    setBusyAction(`qm-${maxPlayers}`);
    try {
      const res = await apiRequest<{ room: LudoPublicRoom; matched: boolean }>(
        '/api/ludo/rooms/quick-match',
        {
          method: 'POST',
          token,
          body: { maxPlayers },
        },
      );
      onRoomChange(res.room);
      showToast(
        res.matched
          ? `Matched into Room ${res.room.code}!`
          : `Waiting for another online player (Room ${res.room.code})`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Matchmaking failed.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreatePrivateRoom() {
    setBusyAction('create');
    try {
      const res = await apiRequest<{ room: LudoPublicRoom }>('/api/ludo/rooms/create', {
        method: 'POST',
        token,
        body: { maxPlayers: createMode, isPrivate: true },
      });
      onRoomChange(res.room);
      showToast(`Private Room ${res.room.code} ready!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleJoinRoom(codeOverride?: string) {
    const code = (codeOverride ?? joinCodeInput).trim().toUpperCase();
    if (code.length < 4) {
      showToast('সঠিক Room Code দিন।');
      return;
    }
    setBusyAction('join');
    try {
      const res = await apiRequest<{ room: LudoPublicRoom }>('/api/ludo/rooms/join', {
        method: 'POST',
        token,
        body: { code },
      });
      onRoomChange(res.room);
      setJoinCodeInput('');
      showToast(`Joined Room ${res.room.code}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleInviteFriend(targetUserId: string) {
    if (!activeRoom) return;
    setInvitingUserId(targetUserId);
    try {
      await apiRequest(`/api/ludo/rooms/${activeRoom.code}/invite`, {
        method: 'POST',
        token,
        body: { targetUserId, origin: window.location.origin },
      });
      setInvitedIds((prev) => new Set(prev).add(targetUserId));
      showToast('Invite sent via MISKAT WIRE Chat!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send invite.');
    } finally {
      setInvitingUserId(null);
    }
  }

  function handleCopyText(text: string, label: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(
        () => showToast(`${label} copied!`),
        () => showToast(`${label}: ${text}`),
      );
    } else {
      showToast(`${label}: ${text}`);
    }
  }

  function handleRollDice() {
    if (!activeRoom || !canRollNow) return;
    sendWsMessage({ type: 'ludo:roll', roomCode: activeRoom.code });
  }

  function handleMoveToken(tokenId: number) {
    if (!activeRoom || !isMyTurn || !activeRoom.awaitingMove) return;
    if (!activeRoom.movableTokenIds.includes(tokenId)) return;
    sendWsMessage({ type: 'ludo:move', roomCode: activeRoom.code, tokenId });
  }

  function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoom || !chatText.trim()) return;
    sendWsMessage({ type: 'ludo:chat', roomCode: activeRoom.code, text: chatText.trim() });
    setChatText('');
  }

  function handleSendEmoji(emoji: string) {
    if (!activeRoom) return;
    sendWsMessage({ type: 'ludo:reaction', roomCode: activeRoom.code, emoji });
  }

  function handleLeaveRoom() {
    if (!activeRoom) return;
    sendWsMessage({ type: 'ludo:leave', roomCode: activeRoom.code });
    onRoomChange(null);
    void loadHubData();
  }

  function handlePlayAgain() {
    if (!activeRoom) return;
    sendWsMessage({ type: 'ludo:rematch', roomCode: activeRoom.code });
    onClearRematchNotice?.();
  }

  function toggleMute() {
    const next = !muted;
    ludoSound.setMuted(next);
    setMuted(next);
  }

  const roomInviteUrl = activeRoom
    ? `${window.location.origin}/?ludoRoom=${activeRoom.code}`
    : '';

  const turnProgressPct = useMemo(() => {
    if (!activeRoom || activeRoom.status !== 'playing') return 100;
    const elapsed = Math.max(0, nowTick - activeRoom.turnStartedAt);
    return Math.max(0, Math.min(100, 100 - (elapsed / activeRoom.turnDurationMs) * 100));
  }, [activeRoom, nowTick]);

  // Compute rendered token positions with collision fan-out offsets
  const positionedTokens = useMemo(() => {
    if (!activeRoom) return [];
    const groups = new Map<string, Array<{ player: LudoPlayerState; tokenId: number; step: number; x: number; y: number; movable: boolean }>>();

    for (const player of activeRoom.players) {
      for (const tok of player.tokens) {
        const coord = getTokenGridCoord(player.color, tok.id, tok.step);
        const key = `${coord.row.toFixed(1)},${coord.col.toFixed(1)}`;
        const movable = Boolean(
          isMyTurn &&
            activeRoom.awaitingMove &&
            player.userId === currentUser.id &&
            activeRoom.movableTokenIds.includes(tok.id),
        );
        const list = groups.get(key) || [];
        list.push({
          player,
          tokenId: tok.id,
          step: tok.step,
          x: (coord.col + 0.5) * (100 / 15),
          y: (coord.row + 0.5) * (100 / 15),
          movable,
        });
        groups.set(key, list);
      }
    }

    const flat: Array<{
      key: string;
      player: LudoPlayerState;
      tokenId: number;
      step: number;
      x: number;
      y: number;
      movable: boolean;
      scale: number;
    }> = [];
    for (const list of groups.values()) {
      const n = list.length;
      list.forEach((item, idx) => {
        let ox = 0;
        let oy = 0;
        if (n === 2) {
          ox = idx === 0 ? -1.4 : 1.4;
        } else if (n === 3) {
          const angle = (idx / 3) * Math.PI * 2 - Math.PI / 2;
          ox = Math.cos(angle) * 1.6;
          oy = Math.sin(angle) * 1.6;
        } else if (n >= 4) {
          ox = idx % 2 === 0 ? -1.4 : 1.4;
          oy = idx < 2 ? -1.4 : 1.4;
        }
        flat.push({
          key: `${item.player.userId}-${item.tokenId}`,
          ...item,
          x: item.x + ox,
          y: item.y + oy,
          scale: n > 1 ? 0.84 : 1,
        });
      });
    }
    // Draw movable tokens last so they sit on top for effortless tapping
    flat.sort((a, b) => Number(a.movable) - Number(b.movable));
    return flat;
  }, [activeRoom, isMyTurn, currentUser.id]);

  // =========================================================================
  // RENDER: ACTIVE MATCH / WAITING ROOM / FINISHED
  // =========================================================================
  if (activeRoom) {
    const isHost = activeRoom.hostId === currentUser.id;
    const rankedPlayers = [...activeRoom.players].sort(
      (a, b) => (a.finishRank || 99) - (b.finishRank || 99),
    );
    const winnerPlayer = activeRoom.status === 'finished' ? rankedPlayers[0] : null;
    const myColorMeta = getColorMeta(myPlayer?.color || 'violet');
    const turnColorMeta = getColorMeta(currentTurnPlayer?.color || 'violet');

    return (
      <div className="relative h-full w-full flex flex-col bg-[#07051A] text-white overflow-hidden select-none">
        {/* Top compact bar */}
        <header className="px-3 py-2.5 border-b border-white/[0.08] bg-[#0B0824]/95 backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleLeaveRoom}
              aria-label="Leave room"
              className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4.5 h-4.5 text-slate-200" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white leading-tight truncate">
                MISKAT LUDO
              </div>
              <div className="text-[0.72rem] text-cyan-300 font-mono-tabular flex items-center gap-1.5">
                <span>Room {activeRoom.code}</span>
                <span aria-hidden="true">·</span>
                <span>{activeRoom.maxPlayers}P</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyText(activeRoom.code, 'Room Code')}
              title="Copy room code"
              className="h-9 px-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-xs font-semibold text-violet-200 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Code</span>
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-cyan-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowChatDrawer(true);
                setUnreadChat(0);
              }}
              aria-label="Open match chat"
              className="relative w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-violet-300" />
              {unreadChat > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-violet-500 to-sky-500 text-[0.65rem] font-bold flex items-center justify-center text-white">
                  {unreadChat}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Floating Toast */}
        {toast && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#1a1545]/95 border border-cyan-400/40 text-xs font-semibold text-white shadow-xl whitespace-nowrap max-w-[92vw] truncate">
            {toast}
          </div>
        )}

        {/* Rematch Ready Banner */}
        {rematchNotice && rematchNotice.oldCode === activeRoom.code && (
          <div className="px-3 py-2 bg-gradient-to-r from-violet-700/90 to-sky-600/90 border-b border-white/15 flex items-center justify-between gap-2 text-xs z-20 shrink-0">
            <span className="truncate font-medium">
              {rematchNotice.byName} started a rematch ({rematchNotice.newRoomCode})
            </span>
            <button
              type="button"
              onClick={() => {
                void handleJoinRoom(rematchNotice.newRoomCode);
                onClearRematchNotice?.();
              }}
              className="px-3 py-1 rounded-lg bg-white text-[#1e1b4b] font-bold shrink-0 cursor-pointer"
            >
              Join
            </button>
          </div>
        )}

        {/* WAITING LOBBY */}
        {activeRoom.status === 'waiting' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col items-center justify-center">
            <div className="w-full max-w-md rounded-3xl mw-neon-card p-5 space-y-5">
              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-600/35 mx-auto">
                  <Dices className="w-7 h-7 text-white" />
                </div>
                <h2 className="text-xl font-bold font-display text-white">
                  {activeRoom.isPrivate ? 'Private Ludo Lobby' : 'Matchmaking Lobby'}
                </h2>
                <p className="text-xs text-slate-300">
                  {activeRoom.players.length}/{activeRoom.maxPlayers} online players joined ·{' '}
                  {activeRoom.players.length < activeRoom.maxPlayers
                    ? 'Waiting for players...'
                    : 'Ready to play!'}
                </p>
              </div>

              {/* Room Code & Share Link */}
              <div className="rounded-2xl bg-[#0b0922] border border-violet-400/30 p-4 text-center space-y-3">
                <div className="text-[0.72rem] text-slate-400">Room Code</div>
                <div className="text-3xl font-extrabold font-mono-tabular tracking-[0.22em] text-transparent bg-clip-text bg-gradient-to-r from-violet-300 via-white to-sky-300">
                  {activeRoom.code}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeRoom.code, 'Room Code')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-violet-300" />
                    <span>Copy Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText(roomInviteUrl, 'Room Link')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-sky-300" />
                    <span>Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(true)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Invite Friend</span>
                  </button>
                </div>
              </div>

              {/* Seated Players */}
              <div className="space-y-2">
                {Array.from({ length: activeRoom.maxPlayers }).map((_, idx) => {
                  const pl = activeRoom.players[idx];
                  const color = pl ? getColorMeta(pl.color) : null;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07]"
                    >
                      {pl ? (
                        <>
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="p-0.5 rounded-full shrink-0"
                              style={{ background: color?.hex }}
                            >
                              <Avatar name={pl.name} avatarUrl={pl.avatarUrl} size="sm" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{pl.name}</span>
                                {pl.userId === activeRoom.hostId && (
                                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <div className="text-[0.72rem] text-slate-400 font-mono-tabular">
                                {pl.playerId} · {color?.label}
                              </div>
                            </div>
                          </div>
                          <div className="text-xs font-medium text-emerald-300 flex items-center gap-1 shrink-0">
                            <Wifi className="w-3.5 h-3.5" />
                            <span>{pl.connected ? 'Ready' : 'Reconnecting'}</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-3 text-slate-500 py-1">
                          <div className="w-9 h-9 rounded-full border border-dashed border-white/20 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                          </div>
                          <span className="text-xs">Waiting for player {idx + 1}...</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Start / Leave */}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="min-h-[46px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-sm font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Leave</span>
                </button>
                {isHost && (
                  <button
                    type="button"
                    disabled={activeRoom.players.length < 2}
                    onClick={() => sendWsMessage({ type: 'ludo:start', roomCode: activeRoom.code })}
                    className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-sky-500 disabled:opacity-45 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-violet-600/30"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      Start Match ({activeRoom.players.length}/{activeRoom.maxPlayers})
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PLAYING / FINISHED BOARD */}
        {activeRoom.status !== 'waiting' && (
          <div className="flex-1 flex flex-col lg:flex-row items-center justify-between lg:justify-center gap-2 sm:gap-5 p-2 sm:p-4 overflow-y-auto min-h-0">
            {/* Compact Player Strip (mobile top, desktop side panel) */}
            <div className="w-full max-w-[440px] lg:w-64 lg:max-w-none grid grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2 shrink-0">
              {activeRoom.players.map((pl) => {
                const cm = getColorMeta(pl.color);
                const isActiveTurn = activeRoom.currentTurnUserId === pl.userId;
                const homeCount = pl.tokens.filter((t) => t.step === 56).length;
                return (
                  <div
                    key={pl.userId}
                    className={`relative px-2.5 py-2 rounded-xl border flex items-center gap-2.5 transition-all overflow-hidden ${
                      isActiveTurn
                        ? 'bg-[#191342] shadow-lg'
                        : 'bg-[#0e0b27]/90 border-white/[0.08]'
                    }`}
                    style={{
                      borderColor: isActiveTurn ? cm.hex : undefined,
                      boxShadow: isActiveTurn ? `0 0 18px ${cm.hex}44` : undefined,
                    }}
                  >
                    {isActiveTurn && (
                      <div
                        className="absolute bottom-0 left-0 h-0.5 transition-all duration-200"
                        style={{ width: `${turnProgressPct}%`, background: cm.hex }}
                      />
                    )}
                    <div
                      className="p-0.5 rounded-full shrink-0"
                      style={{ background: cm.hex }}
                    >
                      <Avatar name={pl.name} avatarUrl={pl.avatarUrl} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                        <span className="truncate">{pl.name}</span>
                        {pl.finishRank === 1 && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[0.68rem] text-slate-300 font-mono-tabular flex items-center gap-1.5">
                        <span style={{ color: cm.light }}>{cm.label}</span>
                        <span>·</span>
                        <span>{homeCount}/4 Home</span>
                        {!pl.connected && (
                          <WifiOff className="w-3 h-3 text-rose-400 shrink-0" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 15x15 Interactive Premium Purple+Blue Ludo Board */}
            <div className="relative w-full max-w-[min(94vw,520px,56vh)] lg:max-w-[min(600px,78vh)] aspect-square shrink-0">
              {/* Floating Emoji Reactions Layer */}
              <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
                {floatingReactions.map((r, idx) => (
                  <div
                    key={r.id}
                    className="absolute bottom-8 animate-bounce flex flex-col items-center"
                    style={{
                      left: `${18 + ((idx * 23) % 64)}%`,
                      transition: 'transform 1.6s ease-out, opacity 1.6s ease-out',
                    }}
                  >
                    <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                    <span className="text-[0.65rem] font-semibold px-1.5 py-0.5 rounded bg-black/65 text-white">
                      {r.name.split(' ')[0]}
                    </span>
                  </div>
                ))}
              </div>

              <div
                className="relative w-full h-full rounded-2xl overflow-hidden shadow-2xl border-2 border-violet-400/45"
                style={{
                  background: 'linear-gradient(145deg, #0d0a26 0%, #09061b 100%)',
                  boxShadow:
                    '0 12px 40px rgba(0,0,0,0.65), 0 0 36px rgba(124,58,237,0.22)',
                }}
              >
                <svg viewBox="0 0 15 15" className="w-full h-full block">
                  <defs>
                    <linearGradient id="ludoBgGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#141033" />
                      <stop offset="100%" stopColor="#0a0820" />
                    </linearGradient>
                  </defs>
                  <rect x="0" y="0" width="15" height="15" fill="url(#ludoBgGrad)" />

                  {/* 4 Corner Home Yards */}
                  {(
                    [
                      { color: 'violet' as LudoColor, x: 0, y: 0 },
                      { color: 'cyan' as LudoColor, x: 9, y: 0 },
                      { color: 'emerald' as LudoColor, x: 9, y: 9 },
                      { color: 'amber' as LudoColor, x: 0, y: 9 },
                    ] as const
                  ).map(({ color, x, y }) => {
                    const meta = getColorMeta(color);
                    return (
                      <g key={color}>
                        <rect
                          x={x + 0.08}
                          y={y + 0.08}
                          width={5.84}
                          height={5.84}
                          rx={0.55}
                          fill={meta.bgSoft}
                          stroke={meta.hex}
                          strokeWidth={0.14}
                        />
                        <rect
                          x={x + 0.72}
                          y={y + 0.72}
                          width={4.56}
                          height={4.56}
                          rx={0.4}
                          fill="#0c0922"
                          stroke="rgba(255,255,255,0.12)"
                          strokeWidth={0.07}
                        />
                        {LUDO_HOME_YARDS[color].map((pt, i) => (
                          <circle
                            key={i}
                            cx={pt.col + 0.5}
                            cy={pt.row + 0.5}
                            r={0.58}
                            fill={meta.bgSoft}
                            stroke={meta.hex}
                            strokeWidth={0.08}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* 52 Main Track Cells */}
                  {LUDO_MAIN_TRACK.map((c, idx) => {
                    const isStart =
                      idx === LUDO_START_INDICES.violet
                        ? 'violet'
                        : idx === LUDO_START_INDICES.cyan
                          ? 'cyan'
                          : idx === LUDO_START_INDICES.emerald
                            ? 'emerald'
                            : idx === LUDO_START_INDICES.amber
                              ? 'amber'
                              : null;
                    const isStar = LUDO_STAR_INDICES.has(idx);
                    const isSafe = LUDO_SAFE_INDICES.has(idx);
                    const fill = isStart
                      ? getColorMeta(isStart).hex
                      : isSafe
                        ? 'rgba(56,189,248,0.16)'
                        : '#18143b';
                    return (
                      <g key={idx}>
                        <rect
                          x={c.col + 0.03}
                          y={c.row + 0.03}
                          width={0.94}
                          height={0.94}
                          rx={0.12}
                          fill={fill}
                          stroke="rgba(167,139,250,0.22)"
                          strokeWidth={0.04}
                        />
                        {isStar && (
                          <text
                            x={c.col + 0.5}
                            y={c.row + 0.68}
                            textAnchor="middle"
                            fontSize="0.58"
                            fill="#7dd3fc"
                          >
                            ★
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* 5-Square Colored Home Lanes */}
                  {(Object.keys(LUDO_HOME_LANES) as LudoColor[]).map((color) => {
                    const meta = getColorMeta(color);
                    return LUDO_HOME_LANES[color].map((c, i) => (
                      <rect
                        key={`${color}-${i}`}
                        x={c.col + 0.04}
                        y={c.row + 0.04}
                        width={0.92}
                        height={0.92}
                        rx={0.14}
                        fill={meta.hex}
                        fillOpacity={0.78}
                        stroke="#ffffff"
                        strokeOpacity={0.35}
                        strokeWidth={0.04}
                      />
                    ));
                  })}

                  {/* Center 4-Triangle Finish Crown */}
                  <polygon points="6,6 7.5,7.5 6,9" fill={getColorMeta('violet').hex} />
                  <polygon points="6,6 9,6 7.5,7.5" fill={getColorMeta('cyan').hex} />
                  <polygon points="9,6 9,9 7.5,7.5" fill={getColorMeta('emerald').hex} />
                  <polygon points="6,9 9,9 7.5,7.5" fill={getColorMeta('amber').hex} />
                  <circle
                    cx="7.5"
                    cy="7.5"
                    r="0.58"
                    fill="#0b0824"
                    stroke="#ffffff"
                    strokeOpacity={0.5}
                    strokeWidth={0.06}
                  />
                  <text
                    x="7.5"
                    y="7.72"
                    textAnchor="middle"
                    fontSize="0.56"
                    fill="#fde68a"
                  >
                    ♛
                  </text>
                </svg>

                {/* Animated Interactive HTML Token Overlay (compositor transforms) */}
                {positionedTokens.map((pt) => {
                  const meta = getColorMeta(pt.player.color);
                  return (
                    <button
                      key={pt.key}
                      type="button"
                      onClick={() => handleMoveToken(pt.tokenId)}
                      disabled={!pt.movable}
                      aria-label={`${meta.label} token ${pt.tokenId + 1}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-[8.2%] h-[8.2%] min-w-[26px] min-h-[26px] flex items-center justify-center rounded-full transition-all duration-200 ease-out ${
                        pt.movable
                          ? 'cursor-pointer z-20 scale-110'
                          : 'cursor-default z-10 pointer-events-none'
                      }`}
                      style={{
                        left: `${pt.x}%`,
                        top: `${pt.y}%`,
                        transform: `translate(-50%, -50%) scale(${pt.scale})`,
                      }}
                    >
                      {pt.movable && (
                        <span
                          className="absolute inset-[-3px] rounded-full animate-ping opacity-75"
                          style={{ background: meta.light }}
                        />
                      )}
                      <span
                        className="relative w-[78%] h-[78%] rounded-full border-2 border-white flex items-center justify-center shadow-lg"
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${meta.light}, ${meta.hex} 65%, #0f172a 120%)`,
                          boxShadow: pt.movable
                            ? `0 0 14px ${meta.light}, 0 3px 8px rgba(0,0,0,0.6)`
                            : '0 2px 6px rgba(0,0,0,0.55)',
                        }}
                      >
                        <span className="w-[38%] h-[38%] rounded-full bg-white/85" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right / Bottom Dice & Quick Reactions Dock */}
            <div className="w-full max-w-[440px] lg:w-64 lg:max-w-none flex flex-col gap-2.5 shrink-0">
              <div className="rounded-2xl bg-[#100d2e]/95 border border-violet-400/35 p-3.5 flex items-center justify-between gap-3 shadow-lg">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[0.72rem] text-slate-400">
                    {isMyTurn ? 'Your Turn' : 'Active Turn'}
                  </div>
                  <div
                    className="text-sm font-bold truncate"
                    style={{ color: isMyTurn ? myColorMeta.light : turnColorMeta.light }}
                  >
                    {currentTurnPlayer?.name || 'Match Finished'}
                  </div>
                  <div className="text-xs text-slate-300">
                    {activeRoom.status === 'finished'
                      ? 'Game Complete'
                      : isMyTurn
                        ? activeRoom.awaitingMove
                          ? 'Tap a glowing token'
                          : 'Tap dice to roll!'
                        : activeRoom.awaitingMove
                          ? `Rolled ${activeRoom.diceValue} · moving...`
                          : 'Rolling dice...'}
                  </div>
                </div>
                <LudoDiceFace
                  value={displayDice ?? activeRoom.diceValue}
                  rolling={rollingAnim}
                  canRoll={canRollNow}
                  accentHex={isMyTurn ? myColorMeta.hex : turnColorMeta.hex}
                  onClick={handleRollDice}
                />
              </div>

              {/* Quick Emoji Reaction Bar */}
              <div className="rounded-2xl bg-[#0e0b27]/90 border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-1 overflow-x-auto">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendEmoji(emoji)}
                    className="w-9 h-9 rounded-xl hover:bg-white/10 active:scale-90 text-lg flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VICTORY / GAME RESULT OVERLAY */}
        {activeRoom.status === 'finished' && winnerPlayer && (
          <div className="fixed inset-0 z-50 bg-[#050312]/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="relative w-full max-w-md rounded-3xl mw-neon-card p-6 text-center space-y-5 overflow-hidden">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 via-violet-500 to-sky-500 flex items-center justify-center shadow-xl shadow-violet-600/40 animate-bounce">
                <Trophy className="w-9 h-9 text-white" />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-medium text-cyan-300">Match Finished</div>
                <h2 className="text-2xl font-extrabold font-display text-white">
                  {winnerPlayer.userId === currentUser.id
                    ? '🎉 You Won!'
                    : `${winnerPlayer.name} Won!`}
                </h2>
                <p className="text-xs text-slate-300">Room {activeRoom.code}</p>
              </div>

              <div className="space-y-2 text-left">
                {rankedPlayers.map((pl, idx) => {
                  const cm = getColorMeta(pl.color);
                  return (
                    <div
                      key={pl.userId}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-center font-mono-tabular font-extrabold text-sm text-amber-300">
                          #{idx + 1}
                        </span>
                        <Avatar name={pl.name} avatarUrl={pl.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {pl.name}
                          </div>
                          <div className="text-[0.72rem] text-slate-400 font-mono-tabular">
                            {cm.label} · {pl.captures} captures
                          </div>
                        </div>
                      </div>
                      {idx === 0 && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onRoomChange(null);
                    void loadHubData();
                  }}
                  className="flex-1 min-h-[46px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-semibold text-white cursor-pointer"
                >
                  Game Hub
                </button>
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 text-sm font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* IN-GAME CHAT DRAWER */}
        {showChatDrawer && (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md h-[65vh] sm:h-[520px] rounded-t-3xl sm:rounded-3xl bg-[#0e0b27] border border-violet-400/35 flex flex-col overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between shrink-0">
                <span className="text-sm font-bold text-white">Match Chat</span>
                <button
                  type="button"
                  onClick={() => setShowChatDrawer(false)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-300" />
                </button>
              </div>
              <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
                {activeRoom.chat.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    Say hello or cheer during the match!
                  </p>
                ) : (
                  activeRoom.chat.map((m) => {
                    const mine = m.userId === currentUser.id;
                    const cm = getColorMeta(m.color);
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                      >
                        {!mine && (
                          <span className="text-[0.68rem] mb-0.5 px-1" style={{ color: cm.light }}>
                            {m.name}
                          </span>
                        )}
                        <div
                          className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs ${
                            mine
                              ? 'bg-gradient-to-r from-violet-600 to-sky-600 text-white'
                              : 'bg-white/[0.08] text-slate-100'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={handleSendChat}
                className="p-3 border-t border-white/10 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  maxLength={140}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a quick message..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  className="w-11 h-11 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 disabled:opacity-45 flex items-center justify-center text-white cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* INVITE FRIEND MODAL */}
        {showInviteModal && (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md max-h-[78vh] rounded-3xl mw-neon-card flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-cyan-300" />
                  <h3 className="text-sm font-bold text-white">Invite MISKAT WIRE Friends</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-300" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {inviteCandidates.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    Save a contact or copy the room link to invite friends.
                  </p>
                ) : (
                  inviteCandidates.map((cand) => {
                    const already =
                      invitedIds.has(cand.id) ||
                      activeRoom.players.some((p) => p.userId === cand.id);
                    return (
                      <div
                        key={cand.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={cand.name} avatarUrl={cand.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {cand.name}
                            </div>
                            <div className="text-[0.72rem] text-slate-400">
                              {cand.isOnline ? 'Online now' : cand.phone}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={already || invitingUserId === cand.id}
                          onClick={() => void handleInviteFriend(cand.id)}
                          className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 disabled:bg-white/10 disabled:bg-none disabled:text-slate-400 text-xs font-bold text-white cursor-pointer shrink-0"
                        >
                          {already ? (
                            <span className="flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Sent
                            </span>
                          ) : invitingUserId === cand.id ? (
                            'Sending...'
                          ) : (
                            'Invite'
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER: GAME HUB (Play | Leaderboard | History | Profile)
  // =========================================================================
  return (
    <div className="relative h-full w-full flex flex-col bg-[#07051A] text-white overflow-hidden">
      {/* Header */}
      <header className="px-4 py-3 border-b border-white/[0.08] bg-[#0B0824]/95 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Settings"
            className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-slate-200" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold font-display text-white truncate">
              Online Ludo Game
            </h1>
            <p className="text-[0.75rem] text-cyan-300/90 truncate">
              Real-time multiplayer · 2 or 4 players
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer shrink-0"
        >
          {muted ? (
            <VolumeX className="w-4.5 h-4.5 text-slate-400" />
          ) : (
            <Volume2 className="w-4.5 h-4.5 text-cyan-300" />
          )}
        </button>
      </header>

      {toast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#1a1545]/95 border border-cyan-400/40 text-xs font-semibold text-white shadow-xl whitespace-nowrap max-w-[92vw] truncate">
          {toast}
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="px-4 pt-3 shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#110e2d] border border-white/[0.08]">
          {(
            [
              { id: 'play', label: 'Play', Icon: Dices },
              { id: 'leaderboard', label: 'Ranks', Icon: Trophy },
              { id: 'history', label: 'History', Icon: History },
              { id: 'profile', label: 'Profile', Icon: ShieldCheck },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setHubTab(id)}
              className={`min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                hubTab === id
                  ? 'bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24 lg:pb-8">
        {hubTab === 'play' && (
          <>
            {/* Hero Quick Play Card */}
            <div className="rounded-3xl p-5 space-y-4 border border-violet-400/35 bg-gradient-to-br from-[#211654] via-[#131138] to-[#0a2342] shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold font-display text-white">
                    Play Online Ludo
                  </h2>
                  <p className="text-xs text-slate-300 max-w-sm">
                    Server-verified dice rolls, instant sync, reconnect anytime, and live chat with
                    your friends.
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-sky-400 flex items-center justify-center shrink-0 shadow-lg">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleQuickMatch(2)}
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-50 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Dices className="w-4 h-4" />
                  <span>{busyAction === 'qm-2' ? 'Finding...' : '2P Quick Match'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleQuickMatch(4)}
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Users className="w-4 h-4" />
                  <span>{busyAction === 'qm-4' ? 'Finding...' : '4P Quick Match'}</span>
                </button>
              </div>
            </div>

            {/* Private Room Create + Join */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="rounded-2xl mw-neon-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Create Private Room</h3>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.06]">
                    {([2, 4] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCreateMode(m)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          createMode === m
                            ? 'bg-violet-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {m}P
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-400">
                  Get a Room Code & Invite Link to play privately with MISKAT WIRE friends.
                </p>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleCreatePrivateRoom()}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.09] hover:bg-white/[0.15] border border-violet-400/35 text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-cyan-300" />
                  <span>
                    {busyAction === 'create'
                      ? 'Creating...'
                      : `Create ${createMode}-Player Room`}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl mw-neon-card p-4 space-y-3">
                <h3 className="text-sm font-bold text-white">Join with Room Code</h3>
                <p className="text-xs text-slate-400">
                  Enter your friend&apos;s 6-character code to enter immediately.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. AB12CD"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#0b0922] border border-white/15 font-mono-tabular uppercase tracking-widest text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || joinCodeInput.trim().length < 4}
                    onClick={() => void handleJoinRoom()}
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 disabled:opacity-45 text-sm font-bold text-white cursor-pointer shrink-0"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>

            {/* Open Public Rooms */}
            <div className="rounded-2xl mw-neon-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Open Public Rooms</h3>
                <button
                  type="button"
                  onClick={() => void loadHubData()}
                  className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
              {loadingHub ? (
                <p className="text-xs text-slate-400 py-4 text-center">Loading rooms...</p>
              ) : publicRooms.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No open rooms yet. Tap Quick Match above to start one with real online players!
                </p>
              ) : (
                <div className="space-y-2">
                  {publicRooms.map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {rm.hostName}&apos;s Room
                        </div>
                        <div className="text-xs text-slate-400 font-mono-tabular">
                          {rm.code} · {rm.playerCount}/{rm.maxPlayers} players
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleJoinRoom(rm.code)}
                        className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 text-xs font-bold text-white cursor-pointer shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {hubTab === 'leaderboard' && (
          <div className="rounded-2xl mw-neon-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Top MISKAT WIRE Players</h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No completed matches yet. Finish a match to appear on the Leaderboard!
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {leaderboard.map((entry) => (
                  <div
                    key={entry.userId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-mono-tabular font-extrabold text-sm ${
                          entry.rank === 1
                            ? 'text-amber-300'
                            : entry.rank === 2
                              ? 'text-sky-300'
                              : entry.rank === 3
                                ? 'text-violet-300'
                                : 'text-slate-400'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <Avatar name={entry.name} avatarUrl={entry.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {entry.name}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-tabular">
                          {entry.playerId} · {entry.wins}W / {entry.totalMatches}M ({entry.winRate}
                          %)
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-tabular text-cyan-300">
                        {entry.rating}
                      </div>
                      <div className="text-[0.68rem] text-slate-400">pts</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {hubTab === 'history' && (
          <div className="rounded-2xl mw-neon-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Your Match History</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Your finished online matches will appear here automatically.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => {
                  const meWon = item.winnerUserId === currentUser.id;
                  const myRec = item.players.find((p) => p.userId === currentUser.id);
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-bold ${
                            meWon ? 'text-emerald-300' : 'text-slate-200'
                          }`}
                        >
                          {meWon ? 'Victory' : `Rank #${myRec?.rank || '-'}`}
                        </span>
                        <span className="text-xs text-slate-400 font-mono-tabular flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(item.finishedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300">
                        Winner: <span className="font-semibold text-white">{item.winnerName}</span>{' '}
                        · Room {item.roomCode} · {item.maxPlayers}P
                      </div>
                      <div className="text-[0.72rem] text-slate-400 font-mono-tabular">
                        {item.players.map((p) => `#${p.rank} ${p.name}`).join('  ·  ')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {hubTab === 'profile' && (
          <div className="rounded-3xl mw-neon-card p-5 space-y-5">
            <div className="flex items-center gap-4">
              <div className="p-1 rounded-full bg-gradient-to-br from-violet-500 to-sky-400">
                <Avatar name={currentUser.name} avatarUrl={currentUser.avatarUrl} size="lg" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-lg font-bold text-white truncate">{currentUser.name}</h3>
                <div className="flex items-center gap-2 text-xs text-cyan-300 font-mono-tabular">
                  <span>{profile?.playerId || 'Loading...'}</span>
                  {profile?.playerId && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(profile.playerId, 'Player ID')}
                      className="hover:text-white cursor-pointer"
                      aria-label="Copy Player ID"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(
                [
                  { label: 'Total Matches', value: profile?.totalMatches ?? 0 },
                  { label: 'Wins', value: profile?.wins ?? 0 },
                  { label: 'Win Rate', value: `${profile?.winRate ?? 0}%` },
                  { label: 'Rating', value: profile?.rating ?? 1000 },
                  { label: 'Captures', value: profile?.captures ?? 0 },
                  { label: 'Best Streak', value: profile?.bestStreak ?? 0 },
                ] as const
              ).map((stat) => (
                <div
                  key={stat.label}
                  className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]"
                >
                  <div className="text-[0.72rem] text-slate-400">{stat.label}</div>
                  <div className="text-xl font-extrabold font-mono-tabular text-white mt-0.5">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
