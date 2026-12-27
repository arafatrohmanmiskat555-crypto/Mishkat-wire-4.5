import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  LudoChatMessage,
  LudoColor,
  LudoMatchHistoryItem,
  LudoPlayerState,
  LudoPublicRoom,
  LudoReaction,
} from '../src/types/chat.ts';
import {
  LUDO_SAFE_INDICES,
  computeSeatsForMaxPlayers,
  getRingIndex,
} from '../src/utils/ludoBoard.ts';
import { chatStore } from './store.ts';

const LUDO_ROOMS_PATH = path.resolve(process.cwd(), 'data', 'ludo_rooms.json');
const TURN_DURATION_MS = 30_000;
const ALLOWED_EMOJIS = new Set(['🔥', '😂', '👏', '😮', '😢', '👑', '🎲', '💪', '😎', '❤️']);
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type BroadcastFn = (userId: string, payload: Record<string, unknown>) => void;

export interface LudoRoomSummary {
  id: string;
  code: string;
  hostName: string;
  maxPlayers: 2 | 4;
  playerCount: number;
  status: LudoPublicRoom['status'];
  createdAt: number;
}

class LudoManager {
  private rooms: Map<string, LudoPublicRoom> = new Map(); // key = uppercase room code
  private turnTimers: Map<string, NodeJS.Timeout> = new Map();
  private broadcast: BroadcastFn = () => {};

  constructor() {
    this.loadRoomsFromDisk();
  }

  public setBroadcaster(fn: BroadcastFn): void {
    this.broadcast = fn;
    // Resume turn timers for any active matches loaded after server restart
    for (const room of this.rooms.values()) {
      if (room.status === 'playing' && room.currentTurnUserId) {
        this.scheduleTurnTimeout(room.code);
      }
    }
  }

  private loadRoomsFromDisk(): void {
    try {
      if (!fs.existsSync(LUDO_ROOMS_PATH)) return;
      const raw = fs.readFileSync(LUDO_ROOMS_PATH, 'utf8');
      const parsed = JSON.parse(raw) as LudoPublicRoom[];
      if (!Array.isArray(parsed)) return;
      const now = Date.now();
      for (const r of parsed) {
        if (!r || typeof r.code !== 'string' || !Array.isArray(r.players)) continue;
        // Drop very stale rooms (>24h finished or >12h waiting)
        if (r.status === 'finished' && r.finishedAt && now - r.finishedAt > 24 * 3600_000) continue;
        if (r.status === 'waiting' && now - r.createdAt > 12 * 3600_000) continue;
        for (const p of r.players) {
          p.connected = false;
        }
        this.rooms.set(r.code.toUpperCase(), r);
      }
    } catch {
      // Ignore corrupt room snapshot and start fresh
    }
  }

  private persistRooms(): void {
    try {
      fs.mkdirSync(path.dirname(LUDO_ROOMS_PATH), { recursive: true });
      const data = JSON.stringify(Array.from(this.rooms.values()));
      const tmp = `${LUDO_ROOMS_PATH}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, data, 'utf8');
      fs.renameSync(tmp, LUDO_ROOMS_PATH);
    } catch {
      // Non-fatal
    }
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private clearTurnTimer(code: string): void {
    const t = this.turnTimers.get(code);
    if (t) {
      clearTimeout(t);
      this.turnTimers.delete(code);
    }
  }

  private scheduleTurnTimeout(code: string): void {
    this.clearTurnTimer(code);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.currentTurnUserId) return;
    const remaining = Math.max(2500, room.turnStartedAt + room.turnDurationMs - Date.now());
    const timer = setTimeout(() => {
      this.turnTimers.delete(code);
      this.handleTurnTimeout(code);
    }, remaining);
    this.turnTimers.set(code, timer);
  }

  private emitRoomState(room: LudoPublicRoom, event = 'ludo:state'): void {
    for (const p of room.players) {
      this.broadcast(p.userId, { type: event, room });
    }
  }

  private createPlayerState(userId: string, seatIndex: number, color: LudoColor): LudoPlayerState | null {
    const profile = chatStore.getOrCreateLudoProfile(userId);
    const user = chatStore.getUserById(userId);
    if (!profile || !user) return null;
    return {
      userId: user.id,
      playerId: profile.playerId,
      name: user.name,
      avatarUrl: user.avatarUrl,
      color,
      seatIndex,
      tokens: [
        { id: 0, step: -1 },
        { id: 1, step: -1 },
        { id: 2, step: -1 },
        { id: 3, step: -1 },
      ],
      connected: true,
      joinedAt: Date.now(),
      finishRank: null,
      captures: 0,
      sixesRolled: 0,
    };
  }

  private getMovableTokens(player: LudoPlayerState, dice: number): number[] {
    const movable: number[] = [];
    for (const tok of player.tokens) {
      if (tok.step === -1) {
        if (dice === 6) movable.push(tok.id);
      } else if (tok.step >= 0 && tok.step < 56) {
        if (tok.step + dice <= 56) movable.push(tok.id);
      }
    }
    return movable;
  }

  private advanceToNextTurn(room: LudoPublicRoom, keepSamePlayer: boolean): void {
    const activePlayers = room.players
      .filter((p) => p.finishRank === null)
      .sort((a, b) => a.seatIndex - b.seatIndex);

    if (activePlayers.length === 0) {
      this.finishRoom(room);
      return;
    }

    if (keepSamePlayer && room.currentTurnUserId) {
      const current = activePlayers.find((p) => p.userId === room.currentTurnUserId);
      if (current) {
        room.awaitingMove = false;
        room.movableTokenIds = [];
        room.turnStartedAt = Date.now();
        this.scheduleTurnTimeout(room.code);
        return;
      }
    }

    // Advance clockwise by seatIndex
    const sortedAll = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const curIdx = sortedAll.findIndex((p) => p.userId === room.currentTurnUserId);
    let nextPlayer: LudoPlayerState | null = null;
    for (let offset = 1; offset <= sortedAll.length; offset += 1) {
      const cand = sortedAll[(curIdx + offset + sortedAll.length) % sortedAll.length];
      if (cand && cand.finishRank === null) {
        nextPlayer = cand;
        break;
      }
    }
    if (!nextPlayer) {
      this.finishRoom(room);
      return;
    }

    room.currentTurnUserId = nextPlayer.userId;
    room.diceValue = null;
    room.diceRolledBy = null;
    room.awaitingMove = false;
    room.movableTokenIds = [];
    room.consecutiveSixes = 0;
    room.turnStartedAt = Date.now();
    this.scheduleTurnTimeout(room.code);
  }

  private finishRoom(room: LudoPublicRoom): void {
    if (room.status === 'finished') return;
    this.clearTurnTimer(room.code);
    room.status = 'finished';
    room.awaitingMove = false;
    room.movableTokenIds = [];
    room.currentTurnUserId = null;
    room.finishedAt = Date.now();

    // Assign final ranks to any remaining unfinished players based on token progress
    const finishedCount = room.players.filter((p) => p.finishRank !== null).length;
    const unfinished = room.players
      .filter((p) => p.finishRank === null)
      .sort((a, b) => {
        const sumA = a.tokens.reduce((acc, t) => acc + Math.max(0, t.step), 0);
        const sumB = b.tokens.reduce((acc, t) => acc + Math.max(0, t.step), 0);
        return sumB - sumA;
      });
    unfinished.forEach((p, idx) => {
      p.finishRank = finishedCount + idx + 1;
    });

    const ranked = [...room.players].sort((a, b) => (a.finishRank || 99) - (b.finishRank || 99));
    room.winnerUserIds = ranked.map((p) => p.userId);
    const winner = ranked[0];

    if (winner && room.players.length >= 2) {
      const durationSeconds = Math.max(
        1,
        Math.round(((room.finishedAt || Date.now()) - (room.startedAt || room.createdAt)) / 1000),
      );
      const historyItem: LudoMatchHistoryItem = {
        id: room.id,
        roomCode: room.code,
        maxPlayers: room.maxPlayers,
        isPrivate: room.isPrivate,
        players: ranked.map((p) => ({
          userId: p.userId,
          playerId: p.playerId,
          name: p.name,
          avatarUrl: p.avatarUrl,
          color: p.color,
          rank: p.finishRank || room.players.length,
          captures: p.captures,
        })),
        winnerUserId: winner.userId,
        winnerName: winner.name,
        finishedAt: room.finishedAt || Date.now(),
        durationSeconds,
      };
      chatStore.recordLudoMatchResult(historyItem);
    }

    this.persistRooms();
    this.emitRoomState(room, 'ludo:finished');
  }

  private handleTurnTimeout(code: string): void {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.currentTurnUserId) return;
    const player = room.players.find((p) => p.userId === room.currentTurnUserId);
    if (!player) {
      this.advanceToNextTurn(room, false);
      this.persistRooms();
      this.emitRoomState(room);
      return;
    }

    if (!room.awaitingMove) {
      // Auto-roll on timeout so multiplayer matches never freeze
      this.rollDice(player.userId, code, true);
      return;
    }
    if (room.movableTokenIds.length > 0) {
      // Auto-move the furthest legal token
      let bestTokenId = room.movableTokenIds[0];
      let bestStep = -2;
      for (const tid of room.movableTokenIds) {
        const tok = player.tokens.find((t) => t.id === tid);
        if (tok && tok.step > bestStep) {
          bestStep = tok.step;
          bestTokenId = tid;
        }
      }
      this.moveToken(player.userId, code, bestTokenId);
      return;
    }
    this.advanceToNextTurn(room, false);
    this.persistRooms();
    this.emitRoomState(room);
  }

  public getActiveRoomForUser(userId: string): LudoPublicRoom | null {
    let latestFinished: LudoPublicRoom | null = null;
    for (const room of this.rooms.values()) {
      if (!room.players.some((p) => p.userId === userId)) continue;
      if (room.status === 'playing' || room.status === 'waiting') {
        return room;
      }
      if (!latestFinished || (room.finishedAt || 0) > (latestFinished.finishedAt || 0)) {
        latestFinished = room;
      }
    }
    // Return recently finished room only within last 10 minutes
    if (latestFinished && latestFinished.finishedAt && Date.now() - latestFinished.finishedAt < 10 * 60_000) {
      return latestFinished;
    }
    return null;
  }

  public getRoomByCode(code: string): LudoPublicRoom | null {
    return this.rooms.get(String(code || '').trim().toUpperCase()) || null;
  }

  public listPublicWaitingRooms(): LudoRoomSummary[] {
    return Array.from(this.rooms.values())
      .filter((r) => !r.isPrivate && r.status === 'waiting' && r.players.length < r.maxPlayers)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map((r) => {
        const host = r.players.find((p) => p.userId === r.hostId) || r.players[0];
        return {
          id: r.id,
          code: r.code,
          hostName: host?.name || 'Player',
          maxPlayers: r.maxPlayers,
          playerCount: r.players.length,
          status: r.status,
          createdAt: r.createdAt,
        };
      });
  }

  public createRoom(
    userId: string,
    opts: { maxPlayers?: 2 | 4; isPrivate?: boolean },
  ): { ok: true; room: LudoPublicRoom } | { ok: false; error: string } {
    const maxPlayers: 2 | 4 = opts.maxPlayers === 4 ? 4 : 2;
    const isPrivate = Boolean(opts.isPrivate);
    const seats = computeSeatsForMaxPlayers(maxPlayers);
    const firstPlayer = this.createPlayerState(userId, seats[0].seatIndex, seats[0].color);
    if (!firstPlayer) return { ok: false, error: 'Account not found.' };

    // Remove user from any other waiting room they hosted/joined
    this.leaveWaitingRoomsForUser(userId);

    const code = this.generateRoomCode();
    const room: LudoPublicRoom = {
      id: crypto.randomUUID(),
      code,
      hostId: userId,
      isPrivate,
      maxPlayers,
      status: 'waiting',
      players: [firstPlayer],
      currentTurnUserId: null,
      diceValue: null,
      diceRolledBy: null,
      diceRollSeq: 0,
      awaitingMove: false,
      movableTokenIds: [],
      consecutiveSixes: 0,
      turnStartedAt: Date.now(),
      turnDurationMs: TURN_DURATION_MS,
      winnerUserIds: [],
      lastMove: null,
      chat: [],
      reactions: [],
      createdAt: Date.now(),
      startedAt: null,
      finishedAt: null,
      rematchRoomCode: null,
    };
    this.rooms.set(code, room);
    this.persistRooms();
    this.emitRoomState(room);
    return { ok: true, room };
  }

  public joinRoomByCode(
    userId: string,
    rawCode: string,
  ): { ok: true; room: LudoPublicRoom } | { ok: false; error: string; statusCode?: number } {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room code পাওয়া যায়নি। সঠিক Room Code দিন।', statusCode: 404 };
    }

    const existing = room.players.find((p) => p.userId === userId);
    if (existing) {
      const user = chatStore.getUserById(userId);
      if (user) {
        existing.name = user.name;
        existing.avatarUrl = user.avatarUrl;
      }
      existing.connected = true;
      this.persistRooms();
      this.emitRoomState(room);
      return { ok: true, room };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'এই ম্যাচ ইতিমধ্যে শুরু বা শেষ হয়ে গেছে।', statusCode: 409 };
    }
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: 'এই রুম পূর্ণ হয়ে গেছে।', statusCode: 409 };
    }

    this.leaveWaitingRoomsForUser(userId);

    const seats = computeSeatsForMaxPlayers(room.maxPlayers);
    const takenSeats = new Set(room.players.map((p) => p.seatIndex));
    const freeSeat = seats.find((s) => !takenSeats.has(s.seatIndex));
    if (!freeSeat) {
      return { ok: false, error: 'No seats available in this room.', statusCode: 409 };
    }

    const player = this.createPlayerState(userId, freeSeat.seatIndex, freeSeat.color);
    if (!player) return { ok: false, error: 'Account not found.', statusCode: 404 };

    room.players.push(player);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);

    // Auto-start when room fills completely
    if (room.players.length === room.maxPlayers) {
      this.startRoomInternal(room);
    } else {
      this.persistRooms();
      this.emitRoomState(room);
    }
    return { ok: true, room };
  }

  public quickMatch(
    userId: string,
    maxPlayers: 2 | 4,
  ): { ok: true; room: LudoPublicRoom; matched: boolean } | { ok: false; error: string } {
    // Rejoin if already in an active match
    const existingActive = this.getActiveRoomForUser(userId);
    if (existingActive && existingActive.status === 'playing') {
      const p = existingActive.players.find((pl) => pl.userId === userId);
      if (p) p.connected = true;
      this.persistRooms();
      this.emitRoomState(existingActive);
      return { ok: true, room: existingActive, matched: true };
    }

    // Look for an open public waiting room matching maxPlayers
    const candidate = Array.from(this.rooms.values())
      .filter(
        (r) =>
          !r.isPrivate &&
          r.status === 'waiting' &&
          r.maxPlayers === maxPlayers &&
          r.players.length < r.maxPlayers &&
          !r.players.some((p) => p.userId === userId),
      )
      .sort((a, b) => b.players.length - a.players.length || a.createdAt - b.createdAt)[0];

    if (candidate) {
      const joined = this.joinRoomByCode(userId, candidate.code);
      if (joined.ok) {
        return { ok: true, room: joined.room, matched: true };
      }
    }

    // Otherwise create a new public waiting room for real players to match into
    const created = this.createRoom(userId, { maxPlayers, isPrivate: false });
    if (!created.ok) return created;
    return { ok: true, room: created.room, matched: false };
  }

  public startRoom(
    userId: string,
    rawCode: string,
  ): { ok: true; room: LudoPublicRoom } | { ok: false; error: string; statusCode?: number } {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.', statusCode: 404 };
    if (room.hostId !== userId) {
      return { ok: false, error: 'শুধুমাত্র Host গেম শুরু করতে পারবেন।', statusCode: 403 };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'ম্যাচ ইতিমধ্যে শুরু হয়ে গেছে।', statusCode: 409 };
    }
    if (room.players.length < 2) {
      return { ok: false, error: 'শুরু করার জন্য অন্তত ২ জন Online Player লাগবে।', statusCode: 400 };
    }
    this.startRoomInternal(room);
    return { ok: true, room };
  }

  private startRoomInternal(room: LudoPublicRoom): void {
    room.status = 'playing';
    room.startedAt = Date.now();
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    room.currentTurnUserId = room.players[0].userId;
    room.diceValue = null;
    room.diceRolledBy = null;
    room.awaitingMove = false;
    room.movableTokenIds = [];
    room.consecutiveSixes = 0;
    room.turnStartedAt = Date.now();
    this.persistRooms();
    this.scheduleTurnTimeout(room.code);
    this.emitRoomState(room, 'ludo:started');
  }

  private leaveWaitingRoomsForUser(userId: string): void {
    for (const [code, room] of this.rooms.entries()) {
      if (room.status !== 'waiting') continue;
      if (!room.players.some((p) => p.userId === userId)) continue;
      room.players = room.players.filter((p) => p.userId !== userId);
      if (room.players.length === 0) {
        this.clearTurnTimer(code);
        this.rooms.delete(code);
      } else {
        if (room.hostId === userId) {
          room.hostId = room.players[0].userId;
        }
        this.emitRoomState(room);
      }
    }
  }

  public leaveRoom(userId: string, rawCode: string): { ok: true } | { ok: false; error: string } {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: true };
    const pIdx = room.players.findIndex((p) => p.userId === userId);
    if (pIdx === -1) return { ok: true };

    if (room.status === 'waiting') {
      room.players.splice(pIdx, 1);
      if (room.players.length === 0) {
        this.clearTurnTimer(code);
        this.rooms.delete(code);
      } else {
        if (room.hostId === userId) room.hostId = room.players[0].userId;
        this.emitRoomState(room);
      }
      this.persistRooms();
      return { ok: true };
    }

    if (room.status === 'playing') {
      // Mark player disconnected & forfeit their seat so remaining players can finish cleanly
      const leaver = room.players[pIdx];
      leaver.connected = false;
      const activeRemaining = room.players.filter(
        (p) => p.userId !== userId && p.finishRank === null,
      );
      const takenRanks = room.players.filter((p) => p.finishRank !== null).length;
      if (leaver.finishRank === null) {
        leaver.finishRank = room.players.length - Math.max(0, takenRanks);
      }
      if (activeRemaining.length <= 1) {
        if (activeRemaining.length === 1) {
          activeRemaining[0].finishRank =
            room.players.filter((p) => p.finishRank !== null && p.finishRank === 1).length === 0
              ? 1
              : takenRanks + 1;
        }
        this.finishRoom(room);
      } else if (room.currentTurnUserId === userId) {
        this.advanceToNextTurn(room, false);
        this.persistRooms();
        this.emitRoomState(room);
      } else {
        this.persistRooms();
        this.emitRoomState(room);
      }
    }
    return { ok: true };
  }

  public rollDice(
    userId: string,
    rawCode: string,
    isAuto = false,
  ): { ok: true; room: LudoPublicRoom; dice: number } | { ok: false; error: string } {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'playing') return { ok: false, error: 'Match is not active.' };
    if (room.currentTurnUserId !== userId) return { ok: false, error: 'এখন আপনার Turn নয়।' };
    if (room.awaitingMove) return { ok: false, error: 'আগে একটি গুটি (Token) চালুন।' };

    const player = room.players.find((p) => p.userId === userId);
    if (!player || player.finishRank !== null) {
      return { ok: false, error: 'Invalid player turn.' };
    }

    const dice = crypto.randomInt(1, 7);
    room.diceValue = dice;
    room.diceRolledBy = userId;
    room.diceRollSeq += 1;

    if (dice === 6) {
      player.sixesRolled += 1;
      room.consecutiveSixes += 1;
    } else {
      room.consecutiveSixes = 0;
    }

    // Three consecutive 6s forfeit turn
    if (room.consecutiveSixes >= 3) {
      this.advanceToNextTurn(room, false);
      this.persistRooms();
      this.emitRoomState(room, 'ludo:dice');
      return { ok: true, room, dice };
    }

    const movable = this.getMovableTokens(player, dice);
    if (movable.length === 0) {
      // No legal moves: brief turn pass keeping dice visible for clients
      room.awaitingMove = false;
      room.movableTokenIds = [];
      this.emitRoomState(room, 'ludo:dice');
      // Advance after short visual pause (750ms) so everyone sees the rolled number
      this.clearTurnTimer(code);
      const t = setTimeout(() => {
        this.turnTimers.delete(code);
        const live = this.rooms.get(code);
        if (live && live.status === 'playing' && live.currentTurnUserId === userId && !live.awaitingMove) {
          this.advanceToNextTurn(live, false);
          this.persistRooms();
          this.emitRoomState(live);
        }
      }, isAuto ? 400 : 750);
      this.turnTimers.set(code, t);
      this.persistRooms();
      return { ok: true, room, dice };
    }

    room.awaitingMove = true;
    room.movableTokenIds = movable;
    room.turnStartedAt = Date.now();
    this.scheduleTurnTimeout(code);
    this.persistRooms();
    this.emitRoomState(room, 'ludo:dice');
    return { ok: true, room, dice };
  }

  public moveToken(
    userId: string,
    rawCode: string,
    tokenId: number,
  ): { ok: true; room: LudoPublicRoom } | { ok: false; error: string } {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'playing') return { ok: false, error: 'Match is not active.' };
    if (room.currentTurnUserId !== userId) return { ok: false, error: 'এখন আপনার Turn নয়।' };
    if (!room.awaitingMove || room.diceValue === null) {
      return { ok: false, error: 'আগে Dice Roll করুন।' };
    }
    if (!room.movableTokenIds.includes(tokenId)) {
      return { ok: false, error: 'এই গুটিটি এই চালে নড়ানো যাবে না।' };
    }

    const player = room.players.find((p) => p.userId === userId);
    const token = player?.tokens.find((t) => t.id === tokenId);
    if (!player || !token) return { ok: false, error: 'Token not found.' };

    const dice = room.diceValue;
    const fromStep = token.step;
    const toStep = fromStep === -1 ? 0 : fromStep + dice;
    if (toStep > 56) return { ok: false, error: 'Move exceeds home goal.' };

    token.step = toStep;

    let capturedInfo: { userId: string; color: LudoColor; tokenId: number } | undefined;
    const ringIdx = getRingIndex(player.color, toStep);
    if (ringIdx !== null && !LUDO_SAFE_INDICES.has(ringIdx)) {
      // Check opponent tokens at the same ring square
      for (const opp of room.players) {
        if (opp.userId === player.userId) continue;
        for (const oppTok of opp.tokens) {
          const oppRing = getRingIndex(opp.color, oppTok.step);
          if (oppRing === ringIdx) {
            oppTok.step = -1;
            player.captures += 1;
            capturedInfo = { userId: opp.userId, color: opp.color, tokenId: oppTok.id };
          }
        }
      }
    }

    const reachedHome = toStep === 56;
    room.lastMove = {
      userId,
      color: player.color,
      tokenId,
      fromStep,
      toStep,
      dice,
      captured: capturedInfo,
      reachedHome,
      at: Date.now(),
    };

    // Did player finish all 4 tokens?
    if (player.tokens.every((t) => t.step === 56) && player.finishRank === null) {
      const doneCount = room.players.filter((p) => p.finishRank !== null).length;
      player.finishRank = doneCount + 1;
    }

    const activeLeft = room.players.filter((p) => p.finishRank === null);
    if (
      (room.maxPlayers === 2 && player.finishRank === 1) ||
      activeLeft.length <= 1
    ) {
      this.finishRoom(room);
      return { ok: true, room };
    }

    const extraTurn =
      player.finishRank === null && (dice === 6 || Boolean(capturedInfo) || reachedHome);
    this.advanceToNextTurn(room, extraTurn);
    this.persistRooms();
    this.emitRoomState(room, 'ludo:moved');
    return { ok: true, room };
  }

  public sendChat(userId: string, rawCode: string, text: string): void {
    const room = this.rooms.get(String(rawCode || '').trim().toUpperCase());
    if (!room) return;
    const player = room.players.find((p) => p.userId === userId);
    if (!player) return;
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    const msg: LudoChatMessage = {
      id: crypto.randomUUID(),
      userId,
      name: player.name,
      color: player.color,
      text: clean,
      createdAt: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > 60) room.chat = room.chat.slice(-60);
    this.persistRooms();
    for (const p of room.players) {
      this.broadcast(p.userId, { type: 'ludo:chat', roomCode: room.code, message: msg });
    }
  }

  public sendReaction(userId: string, rawCode: string, emoji: string): void {
    const room = this.rooms.get(String(rawCode || '').trim().toUpperCase());
    if (!room) return;
    const player = room.players.find((p) => p.userId === userId);
    if (!player) return;
    const clean = String(emoji || '').trim();
    if (!ALLOWED_EMOJIS.has(clean)) return;
    const reaction: LudoReaction = {
      id: crypto.randomUUID(),
      userId,
      name: player.name,
      color: player.color,
      emoji: clean,
      createdAt: Date.now(),
    };
    room.reactions.push(reaction);
    if (room.reactions.length > 20) room.reactions = room.reactions.slice(-20);
    for (const p of room.players) {
      this.broadcast(p.userId, { type: 'ludo:reaction', roomCode: room.code, reaction });
    }
  }

  public requestRematch(
    userId: string,
    rawCode: string,
  ): { ok: true; room: LudoPublicRoom } | { ok: false; error: string } {
    const prev = this.rooms.get(String(rawCode || '').trim().toUpperCase());
    if (!prev) return this.createRoom(userId, { maxPlayers: 2, isPrivate: true });
    if (prev.rematchRoomCode) {
      const existing = this.rooms.get(prev.rematchRoomCode);
      if (existing && existing.status === 'waiting') {
        const j = this.joinRoomByCode(userId, existing.code);
        if (j.ok) return { ok: true, room: j.room };
      }
    }
    const created = this.createRoom(userId, {
      maxPlayers: prev.maxPlayers,
      isPrivate: prev.isPrivate,
    });
    if (!created.ok) return created;
    prev.rematchRoomCode = created.room.code;
    this.persistRooms();
    for (const p of prev.players) {
      this.broadcast(p.userId, {
        type: 'ludo:rematch_ready',
        oldCode: prev.code,
        newRoomCode: created.room.code,
        byName: chatStore.getUserById(userId)?.name || 'Player',
      });
    }
    return created;
  }

  public setUserConnected(userId: string, connected: boolean): void {
    let updated = false;
    for (const room of this.rooms.values()) {
      if (room.status === 'finished') continue;
      const p = room.players.find((pl) => pl.userId === userId);
      if (p && p.connected !== connected) {
        p.connected = connected;
        updated = true;
        this.emitRoomState(room);
      }
    }
    if (updated) this.persistRooms();
  }
}

export const ludoManager = new LudoManager();
