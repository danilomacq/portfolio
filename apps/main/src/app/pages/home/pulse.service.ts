import { Injectable, OnDestroy, signal } from '@angular/core';
import { RealtimeChannel, RealtimeClient } from '@supabase/realtime-js';
import { Subject } from 'rxjs';

const REALTIME_URL = 'wss://paoheqqdvhvzmwmhifrt.supabase.co/realtime/v1';
/** Publishable key: public by design. RLS only lets it read the keepalive table. */
const PUBLISHABLE_KEY = 'sb_publishable_dh-BwAZFtEpw9EQLEyV4Nw_bFRG_3RQ';

const BLINK_MS = 300;
/** Min gap between sent pulses (~5/s), keeps us far from the free plan's message limits. */
const PULSE_GAP_MS = 200;
const INVITE_TIMEOUT_MS = 3000;
const PARTNER_JOIN_TIMEOUT_MS = 5000;
const HIDDEN_LEAVE_MS = 60_000;

/** Pollen grains released by one click, as offsets (px) from the flower head. */
export type PollenBurst = { dx: number; dy: number }[];

const MAX_BURST = 8;
const MAX_BURST_OFFSET = 60;
const MAX_PUFF_PX = 20;
/** Gusts are sent every PULSE_GAP_MS as slices of GUST_SLICE_MS, so quick back-and-forth drags don't cancel out. */
export const GUST_SLICE_MS = 50;
const MAX_GUST_SLICES = 8;
const MAX_GUST_PX = 500;

/** One batch of the partner's pollen: grains released and each flower puff's push, in order. */
export interface PollenEvent {
  grains: PollenBurst;
  puffs: number[];
}

export interface Waiter {
  id: string;
  /** When this visitor started waiting; lower = earlier in the queue. */
  since: number;
}

/**
 * Deterministic pairing over the lobby's waiting list, sorted by queue position: (0,1), (2,3)...
 * Every client computes the same pairs from the same presence state; the earlier one of each pair invites.
 */
export function pairingFor(me: string, waiting: Waiter[]): { partner: string; invite: boolean } | null {
  const queue = [...waiting].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
  const i = queue.findIndex((w) => w.id === me);
  if (i < 0) return null;
  const partner = queue[i % 2 === 0 ? i + 1 : i - 1];
  return partner ? { partner: partner.id, invite: i % 2 === 0 } : null;
}

/** Validates a partner's gust slices: at most MAX_GUST_SLICES, each clamped. */
export function parseGusts(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_GUST_SLICES).map((px) => Math.max(-MAX_GUST_PX, Math.min(MAX_GUST_PX, Number(px) || 0)));
}

/** Validates a partner's puff pushes: at most MAX_BURST, each clamped. */
export function parsePuffs(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_BURST).map((px) => Math.max(-MAX_PUFF_PX, Math.min(MAX_PUFF_PX, Number(px) || 0)));
}

/** Validates a partner's pollen payload: at most MAX_BURST grains, offsets clamped. */
export function parseBurst(raw: unknown): PollenBurst {
  if (!Array.isArray(raw)) return [];
  const clamp = (v: unknown) => Math.max(-MAX_BURST_OFFSET, Math.min(MAX_BURST_OFFSET, Number(v) || 0));
  return raw.slice(0, MAX_BURST).map((g) => ({ dx: clamp(g?.dx), dy: clamp(g?.dy) }));
}

/**
 * Silently pairs two visitors of the home page over Supabase Realtime.
 * Once paired, pressing anywhere blinks the logo's dot green for both.
 *
 * Lobby: presence lists who is waiting; pairs form via invite/accept broadcasts.
 * Pair: own channel; presence detects the partner leaving (back to the front of the queue).
 */
@Injectable()
export class PulseService implements OnDestroy {
  readonly blinking = signal(false);
  /** True while the partner is present in the pair channel. */
  readonly paired = signal(false);
  /** Partner's flower color index, from their presence in the pair channel; set before `paired`. */
  readonly partnerColor = signal(0);
  /** This visitor's flower color index, shared with the partner. */
  color = 0;
  /** Movement (px) the partner made on their page, to sway their flower here. */
  /** One slice per GUST_SLICE_MS, in order. */
  readonly partnerGusts = new Subject<number[]>();
  /** Pollen the partner released from their flower. */
  readonly partnerPollen = new Subject<PollenEvent>();

  private readonly id = crypto.randomUUID();
  /** Queue position: kept when the partner leaves (front of the queue), reset after the tab was hidden. */
  private since = Date.now();
  private client?: RealtimeClient;
  private lobby?: RealtimeChannel;
  private pair?: RealtimeChannel;
  private invitingId?: string;
  private inviteTimer?: ReturnType<typeof setTimeout>;
  private partnerTimer?: ReturnType<typeof setTimeout>;
  private blinkTimer?: ReturnType<typeof setTimeout>;
  private hiddenTimer?: ReturnType<typeof setTimeout>;
  private lastPulse = 0;
  private gustSlices: number[] = [];
  private gustStart = 0;
  private gustTimer?: ReturnType<typeof setTimeout>;
  private pollenQueue: PollenBurst = [];
  private puffQueue: number[] = [];
  private pollenTimer?: ReturnType<typeof setTimeout>;

  start() {
    document.addEventListener('pointerdown', this.onPointerDown);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.connect();
  }

  ngOnDestroy() {
    document.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    clearTimeout(this.blinkTimer);
    clearTimeout(this.hiddenTimer);
    this.disconnect();
  }

  private connect() {
    this.client = new RealtimeClient(REALTIME_URL, { params: { apikey: PUBLISHABLE_KEY } });
    this.joinLobby();
  }

  private disconnect() {
    this.stopInviting();
    clearTimeout(this.gustTimer);
    this.gustTimer = undefined;
    this.gustSlices = [];
    clearTimeout(this.pollenTimer);
    this.pollenTimer = undefined;
    this.pollenQueue = [];
    this.puffQueue = [];
    clearTimeout(this.partnerTimer);
    this.client?.removeAllChannels();
    this.client?.disconnect();
    this.client = this.lobby = this.pair = undefined;
    this.paired.set(false);
  }

  private joinLobby() {
    if (!this.client) return;
    const lobby = this.client.channel('lobby', { config: { presence: { key: this.id } } });
    this.lobby = lobby;
    lobby
      .on('presence', { event: 'sync' }, () => this.invite())
      .on('broadcast', { event: 'invite' }, ({ payload }) => {
        // busy inviting someone else: ignore, the inviter times out and re-pairs
        if (payload.to !== this.id || this.invitingId) return;
        lobby.send({ type: 'broadcast', event: 'accept', payload: { from: this.id, to: payload.from, pairId: payload.pairId } });
        this.joinPair(payload.pairId, payload.from);
      })
      .on('broadcast', { event: 'accept' }, ({ payload }) => {
        if (payload.to === this.id && payload.from === this.invitingId) this.joinPair(payload.pairId, payload.from);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') lobby.track({ since: this.since });
      });
  }

  private invite() {
    if (!this.lobby || this.invitingId) return;
    const waiting = Object.entries(this.lobby.presenceState<{ since: number }>()).map(([id, [meta]]) => ({ id, since: meta.since }));
    const pairing = pairingFor(this.id, waiting);
    if (!pairing?.invite) return;

    this.invitingId = pairing.partner;
    this.inviteTimer = setTimeout(() => {
      this.stopInviting();
      this.invite();
    }, INVITE_TIMEOUT_MS);
    this.lobby.send({ type: 'broadcast', event: 'invite', payload: { from: this.id, to: pairing.partner, pairId: crypto.randomUUID() } });
  }

  private stopInviting() {
    clearTimeout(this.inviteTimer);
    this.invitingId = undefined;
  }

  private joinPair(pairId: string, partner: string) {
    if (!this.client || !this.lobby) return;
    this.stopInviting();
    this.client.removeChannel(this.lobby);
    this.lobby = undefined;

    const pair = this.client.channel(`pair:${pairId}`, { config: { presence: { key: this.id } } });
    this.pair = pair;
    let partnerSeen = false;
    this.partnerTimer = setTimeout(() => this.backToLobby(), PARTNER_JOIN_TIMEOUT_MS);
    pair
      .on('presence', { event: 'sync' }, () => {
        const [meta] = pair.presenceState<{ color?: unknown }>()[partner] ?? [];
        if (meta) {
          // from the other client: keep it a small non-negative integer, the flower wraps it into its palette
          const color = Number(meta.color);
          this.partnerColor.set(Number.isInteger(color) && color >= 0 && color < 100 ? color : 0);
          partnerSeen = true;
          this.paired.set(true);
          clearTimeout(this.partnerTimer);
        } else if (partnerSeen) {
          this.backToLobby();
        }
      })
      .on('broadcast', { event: 'pulse' }, () => this.blink())
      // payload comes from the other client: coerce, the flower clamps its own speed
      .on('broadcast', { event: 'pollen' }, ({ payload }) => this.partnerPollen.next({ grains: parseBurst(payload?.grains), puffs: parsePuffs(payload?.puffs) }))
      .on('broadcast', { event: 'gust' }, ({ payload }) => this.partnerGusts.next(parseGusts(payload?.slices)))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') pair.track({ color: this.color });
      });
  }

  private async backToLobby() {
    const pair = this.pair;
    if (!this.client || !pair) return;
    this.pair = undefined;
    this.paired.set(false);
    clearTimeout(this.partnerTimer);
    // wait for the removal: a new channel with a topic still being closed would be reused
    await this.client.removeChannel(pair);
    this.joinLobby();
  }

  /** Queues released grains and sends them at most every PULSE_GAP_MS (holding the flower releases a stream). */
  sendPollen(grains: PollenBurst, puff: number) {
    if (!this.pair) return;
    this.pollenQueue.push(...grains);
    this.puffQueue.push(puff);
    this.pollenTimer ??= setTimeout(() => {
      this.pollenTimer = undefined;
      this.pair?.send({ type: 'broadcast', event: 'pollen', payload: { grains: this.pollenQueue.slice(0, MAX_BURST), puffs: this.puffQueue.slice(0, MAX_BURST) } });
      this.pollenQueue = [];
      this.puffQueue = [];
    }, PULSE_GAP_MS);
  }

  /** Sums this visitor's movement and sends it at most every PULSE_GAP_MS. */
  sendGust(px: number) {
    if (!this.pair) return;
    if (!this.gustTimer) {
      this.gustStart = Date.now();
      this.gustTimer = setTimeout(() => {
        this.gustTimer = undefined;
        this.pair?.send({ type: 'broadcast', event: 'gust', payload: { slices: this.gustSlices } });
        this.gustSlices = [];
      }, PULSE_GAP_MS);
    }
    const slice = Math.min(MAX_GUST_SLICES - 1, Math.floor((Date.now() - this.gustStart) / GUST_SLICE_MS));
    while (this.gustSlices.length <= slice) this.gustSlices.push(0);
    this.gustSlices[slice] += px;
  }

  private blink() {
    this.blinking.set(true);
    clearTimeout(this.blinkTimer);
    this.blinkTimer = setTimeout(() => this.blinking.set(false), BLINK_MS);
  }

  private readonly onPointerDown = () => {
    // silent while waiting: only a paired visitor sees the blink
    if (!this.pair || Date.now() - this.lastPulse < PULSE_GAP_MS) return;
    this.lastPulse = Date.now();
    this.blink();
    this.pair.send({ type: 'broadcast', event: 'pulse', payload: {} });
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.hiddenTimer = setTimeout(() => {
        this.hiddenTimer = undefined;
        this.disconnect();
      }, HIDDEN_LEAVE_MS);
    } else if (this.hiddenTimer) {
      clearTimeout(this.hiddenTimer);
      this.hiddenTimer = undefined;
    } else if (!this.client) {
      this.since = Date.now();
      this.connect();
    }
  };
}
