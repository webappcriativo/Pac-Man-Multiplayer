import { base64ToBytes, bytesToBase64 } from "./base64";
import type { Game, GameEvent, GameStatus, GhostMode } from "./game";
import type { GhostKind, GhostState } from "./ghosts";
import type { Direction } from "./types";

export const PROTOCOL_VERSION = 1;

/** Limite de jogadores por sala no cooperativo. */
export const MAX_PLAYERS = 4;

export interface NetPlayer {
  id: string;
  name: string;
  ready: boolean;
  score: number;
}

export interface RoomView {
  code: string;
  hostId: string | null;
  status: "lobby" | "playing";
  players: NetPlayer[];
}

export interface SnapshotPlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  dir: Direction | null;
  score: number;
}

export interface SnapshotGhost {
  kind: GhostKind;
  x: number;
  y: number;
  dir: Direction | null;
  state: GhostState;
}

export interface Snapshot {
  tick: number;
  players: SnapshotPlayer[];
  ghosts: SnapshotGhost[];
  lives: number;
  level: number;
  status: GameStatus;
  frightened: boolean;
  mode: GhostMode;
  pelletsLeft: number;
  /** Bitmask das pastilhas restantes em base64 (1 bit por tile, linha a linha). */
  pellets: string;
  /** Último input processado de cada jogador. */
  acks: Record<string, number>;
}

export type ClientMessage =
  | { type: "join"; room?: string; name: string }
  | { type: "ready"; ready: boolean }
  | { type: "start" }
  | { type: "input"; seq: number; dir: Direction }
  | { type: "restart" };

export type ServerMessage =
  | { type: "welcome"; playerId: string; room: RoomView; layout: string }
  | { type: "room"; room: RoomView }
  | { type: "started"; layout: string; tick: number }
  | { type: "snapshot"; snapshot: Snapshot }
  | { type: "event"; event: GameEvent }
  | { type: "error"; message: string };

const round = (value: number): number => Math.round(value * 100) / 100;

/** Empacota uma máscara 0/1 (1 byte por item) em bits. */
export function packBits(mask: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(Math.ceil(mask.length / 8));
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue;
    const byteIndex = i >> 3;
    bytes[byteIndex] = (bytes[byteIndex] ?? 0) | (1 << (i & 7));
  }
  return bytes;
}

export function unpackBits(bytes: Uint8Array, length: number): Uint8Array {
  const mask = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    mask[i] = ((bytes[i >> 3] ?? 0) >> (i & 7)) & 1;
  }
  return mask;
}

export function encodePellets(mask: Uint8Array): string {
  return bytesToBase64(packBits(mask));
}

export function decodePellets(encoded: string, length: number): Uint8Array {
  return unpackBits(base64ToBytes(encoded), length);
}

export function createSnapshot(game: Game, tick: number, acks: Record<string, number>): Snapshot {
  return {
    tick,
    players: game.players.map((player) => ({
      id: player.id,
      name: player.name,
      x: round(player.pacman.pos.x),
      y: round(player.pacman.pos.y),
      dir: player.pacman.dir,
      score: player.score,
    })),
    ghosts: game.ghosts.map((ghost) => ({
      kind: ghost.kind,
      x: round(ghost.pos.x),
      y: round(ghost.pos.y),
      dir: ghost.dir,
      state: ghost.state,
    })),
    lives: game.lives,
    level: game.level,
    status: game.status,
    frightened: game.frightened,
    mode: game.mode,
    pelletsLeft: game.pelletsLeft,
    pellets: encodePellets(game.pelletMask()),
    acks,
  };
}
