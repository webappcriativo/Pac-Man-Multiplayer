import {
  DYING_TIME,
  FRIGHTENED_TIME,
  GHOST_EATEN_SPEED_TILES,
  GHOST_EXIT_SPEED_TILES,
  GHOST_FRIGHTENED_SPEED_TILES,
  GHOST_SCORES,
  GHOST_SPEED_TILES,
  LEVEL_CLEAR_TIME,
  MODE_SCHEDULE,
  PACMAN_SPEED_TILES,
  PELLET_SCORE,
  POWER_PELLET_SCORE,
  READY_TIME,
  START_LIVES,
} from "./constants";
import { decideGhostDirection, Ghost, ghostTarget, type GhostKind } from "./ghosts";
import { CLASSIC_LAYOUT, type LevelLayout } from "./layout";
import { Maze } from "./maze";
import { dist2, tileOf } from "./math";
import { bfsDirection, moveMover } from "./movement";
import { Pacman } from "./pacman";
import { mulberry32, type Rng } from "./rng";
import { OPPOSITE, type Direction, type Vec2 } from "./types";

export type GameStatus = "ready" | "playing" | "dying" | "gameover" | "won";

export type GhostMode = "scatter" | "chase";

/** Um Pac-Man controlado por alguém (humano ou bot). */
export interface Player {
  id: string;
  name: string;
  pacman: Pacman;
  score: number;
}

/** Eventos emitidos pela simulação (consumidos pela rede, sons, HUD...). */
export type GameEvent =
  | { type: "pellet"; playerId: string; x: number; y: number; points: number }
  | { type: "power"; playerId: string; x: number; y: number; points: number }
  | { type: "ghostEaten"; playerId: string; kind: GhostKind; points: number }
  | { type: "death"; playerId: string }
  | { type: "levelWon"; level: number }
  | { type: "gameOver" };

export interface GameOptions {
  /** Seed do RNG: mesma seed, mesma partida. */
  seed?: number;
  /** Layout do labirinto (padrão: clássico em retrato). */
  layout?: LevelLayout;
  /** Jogadores iniciais (padrão: um jogador local "p1"). */
  players?: ReadonlyArray<{ id: string; name?: string }>;
}

const COLLISION_RADIUS = 0.7;
const GHOST_RELEASE_AFTER_EATEN = 1;
const SPAWN_OFFSETS = [0, 1, -1, 2, -2, 3, -3, 4, -4];

export class Game {
  maze: Maze;
  layout: LevelLayout;
  readonly players: Player[] = [];
  readonly ghosts: Ghost[];
  readonly rng: Rng;

  /** Pontuação total da equipe (soma dos jogadores). */
  score = 0;
  /** Vidas compartilhadas no cooperativo. */
  lives = START_LIVES;
  level = 1;
  status: GameStatus = "ready";
  pelletsLeft = 0;
  frightenedTimer = 0;
  mode: GhostMode = "scatter";

  private modeIndex = 0;
  private modeTimer: number = MODE_SCHEDULE[0];
  private ghostCombo = 0;
  private readyTimer = READY_TIME;
  private dyingTimer = 0;
  private clearTimer = 0;
  private eventQueue: GameEvent[] = [];
  private readonly pelletGrid: Uint8Array;

  constructor(options: GameOptions = {}) {
    this.layout = options.layout ?? CLASSIC_LAYOUT;
    this.maze = new Maze(this.layout.rows);
    this.ghosts = [new Ghost("blinky"), new Ghost("pinky"), new Ghost("inky"), new Ghost("clyde")];
    this.rng = mulberry32(options.seed ?? 1234);
    this.pelletGrid = new Uint8Array(this.maze.width * this.maze.height);

    const initialPlayers = options.players ?? [{ id: "p1", name: "Pac-Man" }];
    for (const player of initialPlayers) this.addPlayer(player.id, player.name ?? "Pac-Man");

    this.loadLevel();
  }

  /**
   * Primeiro Pac-Man do jogo. Mantido por conveniência (single-player, testes
   * e reconciliação local), já que `players` pode ter vários.
   */
  get pacman(): Pacman {
    const first = this.players[0];
    if (!first) throw new Error("Nenhum jogador no jogo");
    return first.pacman;
  }

  get frightened(): boolean {
    return this.frightenedTimer > 0;
  }

  player(id: string): Player | undefined {
    return this.players.find((player) => player.id === id);
  }

  addPlayer(id: string, name = "Pac-Man"): Player {
    const spawn = this.spawnFor(this.players.length);
    const player: Player = { id, name, pacman: new Pacman(spawn), score: 0 };
    this.players.push(player);
    return player;
  }

  removePlayer(id: string): void {
    const index = this.players.findIndex((player) => player.id === id);
    if (index >= 0) this.players.splice(index, 1);
  }

  /** 0 = vazio, 1 = pellet, 2 = power pellet. */
  pelletAt(x: number, y: number): 0 | 1 | 2 {
    if (x < 0 || x >= this.maze.width || y < 0 || y >= this.maze.height) return 0;
    return (this.pelletGrid[y * this.maze.width + x] ?? 0) as 0 | 1 | 2;
  }

  /** Bitmask das pastilhas restantes (1 bit por tile, linha a linha). */
  pelletMask(): Uint8Array {
    const total = this.maze.width * this.maze.height;
    const mask = new Uint8Array(total);
    for (let i = 0; i < total; i++) mask[i] = this.pelletGrid[i] === 0 ? 0 : 1;
    return mask;
  }

  /** Aplica uma bitmask de pastilhas (usada pela rede para sincronizar). */
  applyPelletMask(mask: Uint8Array): void {
    this.pelletsLeft = 0;
    for (let y = 0; y < this.maze.height; y++) {
      for (let x = 0; x < this.maze.width; x++) {
        const index = y * this.maze.width + x;
        const present = mask[index] === 1;
        if (!present) {
          this.pelletGrid[index] = 0;
          continue;
        }
        this.pelletGrid[index] = this.maze.tileAt(x, y) === "power" ? 2 : 1;
        this.pelletsLeft++;
      }
    }
  }

  setDesiredDirection(dir: Direction, playerId?: string): void {
    const player = playerId ? this.player(playerId) : this.players[0];
    player?.pacman.setDesiredDirection(dir);
  }

  /** Consome e limpa a fila de eventos da simulação. */
  drainEvents(): GameEvent[] {
    const events = this.eventQueue;
    this.eventQueue = [];
    return events;
  }

  private emit(event: GameEvent): void {
    this.eventQueue.push(event);
  }

  /**
   * Troca o labirinto (ex.: ao girar a tela) mantendo placar, vidas e nível.
   * A rodada recomeça com o novo mapa.
   */
  applyLayout(layout: LevelLayout): void {
    this.layout = layout;
    this.maze = new Maze(layout.rows);
    this.pelletGrid.fill(0);
    this.loadLevel();
  }

  restart(): void {
    this.score = 0;
    for (const player of this.players) player.score = 0;
    this.lives = START_LIVES;
    this.level = 1;
    this.loadLevel();
  }

  update(dt: number): void {
    switch (this.status) {
      case "ready":
        this.readyTimer -= dt;
        if (this.readyTimer <= 0) this.status = "playing";
        return;
      case "dying":
        this.dyingTimer -= dt;
        if (this.dyingTimer <= 0) this.afterDeath();
        return;
      case "won":
        this.clearTimer -= dt;
        if (this.clearTimer <= 0) {
          this.level++;
          this.loadLevel();
        }
        return;
      case "gameover":
        return;
      case "playing":
        break;
    }

    this.updateModes(dt);
    this.updatePlayers(dt);
    this.updateGhosts(dt);
    this.checkCollisions();
    if (this.status === "playing") this.checkWin();
  }

  private spawnFor(index: number): Vec2 {
    const base = this.layout.pacmanSpawn;
    const preferred = SPAWN_OFFSETS[index % SPAWN_OFFSETS.length] ?? 0;
    const ordered = [preferred, ...SPAWN_OFFSETS.filter((offset) => offset !== preferred)];

    for (const offset of ordered) {
      const candidate = { x: base.x + offset, y: base.y };
      const tile = tileOf(candidate);
      if (this.maze.isWalkable(tile.x, tile.y)) return candidate;
    }
    return { ...base };
  }

  private loadLevel(): void {
    this.pelletGrid.fill(0);
    this.pelletsLeft = 0;
    for (let y = 0; y < this.maze.height; y++) {
      for (let x = 0; x < this.maze.width; x++) {
        const tile = this.maze.tileAt(x, y);
        if (tile === "pellet" || tile === "power") {
          this.pelletGrid[y * this.maze.width + x] = tile === "pellet" ? 1 : 2;
          this.pelletsLeft++;
        }
      }
    }
    this.resetPositions();
    this.status = "ready";
    this.readyTimer = READY_TIME;
  }

  private resetPositions(): void {
    this.players.forEach((player, index) => {
      player.pacman.reset(this.spawnFor(index));
    });
    for (const ghost of this.ghosts) {
      ghost.start = { ...this.layout.ghostStarts[ghost.kind] };
      ghost.scatterCorner = { ...this.layout.scatterCorners[ghost.kind] };
      ghost.reset();
    }
    this.frightenedTimer = 0;
    this.ghostCombo = 0;
    this.mode = "scatter";
    this.modeIndex = 0;
    this.modeTimer = MODE_SCHEDULE[0];
  }

  private get doorX(): number {
    return this.layout.doorTile.x + 0.5;
  }

  private get aboveHouseY(): number {
    return this.layout.doorTile.y - 0.5;
  }

  private updateModes(dt: number): void {
    if (this.frightenedTimer > 0) {
      this.frightenedTimer = Math.max(0, this.frightenedTimer - dt);
      if (this.frightenedTimer === 0) this.ghostCombo = 0;
    }

    if (this.modeIndex >= MODE_SCHEDULE.length) return;
    this.modeTimer -= dt;
    if (this.modeTimer <= 0) {
      this.modeIndex++;
      this.mode = this.mode === "scatter" ? "chase" : "scatter";
      this.modeTimer = MODE_SCHEDULE[this.modeIndex] ?? Number.POSITIVE_INFINITY;
    }
  }

  private updatePlayers(dt: number): void {
    for (const player of this.players) {
      moveMover(player.pacman, this.maze, PACMAN_SPEED_TILES * dt, false, (tile, current) => {
        const desired = player.pacman.desiredDir;
        if (desired && this.maze.canMove(tile, desired)) return desired;
        if (current && this.maze.canMove(tile, current)) return current;
        return null;
      });
      this.eatPellet(player);
    }
  }

  private eatPellet(player: Player): void {
    const tile = tileOf(player.pacman.pos);
    const kind = this.pelletAt(tile.x, tile.y);
    if (kind === 0) return;

    this.pelletGrid[tile.y * this.maze.width + tile.x] = 0;
    this.pelletsLeft--;

    if (kind === 1) {
      player.score += PELLET_SCORE;
      this.score += PELLET_SCORE;
      this.emit({
        type: "pellet",
        playerId: player.id,
        x: tile.x,
        y: tile.y,
        points: PELLET_SCORE,
      });
      return;
    }

    player.score += POWER_PELLET_SCORE;
    this.score += POWER_PELLET_SCORE;
    this.emit({
      type: "power",
      playerId: player.id,
      x: tile.x,
      y: tile.y,
      points: POWER_PELLET_SCORE,
    });

    this.frightenedTimer = Math.max(3, FRIGHTENED_TIME - (this.level - 1) * 0.5);
    this.ghostCombo = 0;
    for (const ghost of this.ghosts) {
      if (ghost.state === "active" && ghost.dir) ghost.dir = OPPOSITE[ghost.dir];
    }
  }

  /** Jogador mais próximo de uma posição (os fantasmas miram nele). */
  private nearestPlayer(from: Vec2): { tile: Vec2; dir: Direction | null } {
    let best: Player | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const player of this.players) {
      const distance = dist2(player.pacman.pos, from);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = player;
      }
    }
    if (!best) return { tile: tileOf(from), dir: null };
    return { tile: tileOf(best.pacman.pos), dir: best.pacman.dir };
  }

  private updateGhosts(dt: number): void {
    const blinky = this.ghosts.find((ghost) => ghost.kind === "blinky");
    const blinkyTile = blinky ? tileOf(blinky.pos) : { x: 0, y: 0 };

    for (const ghost of this.ghosts) {
      switch (ghost.state) {
        case "house":
          this.updateGhostInHouse(ghost, dt);
          break;
        case "exiting":
          this.updateGhostExiting(ghost, dt);
          break;
        case "eaten":
          this.updateGhostEaten(ghost, dt);
          break;
        case "active": {
          const chase = this.nearestPlayer(ghost.pos);
          this.updateGhostActive(ghost, dt, chase.tile, chase.dir, blinkyTile);
          break;
        }
      }
    }
  }

  private updateGhostInHouse(ghost: Ghost, dt: number): void {
    ghost.bobPhase += dt * 5;
    ghost.pos.y = ghost.start.y + Math.sin(ghost.bobPhase) * 0.2;
    if (ghost.releaseTimer > 0) {
      ghost.releaseTimer -= dt;
    } else {
      ghost.state = "exiting";
    }
  }

  private updateGhostExiting(ghost: Ghost, dt: number): void {
    const step = GHOST_EXIT_SPEED_TILES * dt;
    const doorX = this.doorX;
    const aboveY = this.aboveHouseY;

    if (Math.abs(ghost.pos.x - doorX) > 1e-6) {
      ghost.dir = ghost.pos.x < doorX ? "right" : "left";
      const delta = doorX - ghost.pos.x;
      ghost.pos.x += Math.sign(delta) * Math.min(step, Math.abs(delta));
      return;
    }

    if (ghost.pos.y > aboveY + 1e-6) {
      ghost.dir = "up";
      ghost.pos.y -= Math.min(step, ghost.pos.y - aboveY);
      return;
    }

    ghost.pos = { x: doorX, y: aboveY };
    ghost.state = "active";
    ghost.dir = "left";
  }

  private updateGhostEaten(ghost: Ghost, dt: number): void {
    const houseCenter = this.layout.houseCenter;

    moveMover(ghost, this.maze, GHOST_EATEN_SPEED_TILES * dt, true, (tile) => {
      const dir = bfsDirection(this.maze, tile, tileOf(houseCenter), true);
      if (dir) return dir;
      const fallback = this.maze.walkableDirections(tile, true)[0];
      return fallback ?? null;
    });

    if (dist2(ghost.pos, houseCenter) < 0.36) {
      ghost.pos = { ...houseCenter };
      ghost.state = "house";
      ghost.dir = null;
      ghost.bobPhase = 0;
      ghost.releaseTimer = GHOST_RELEASE_AFTER_EATEN;
    }
  }

  private updateGhostActive(
    ghost: Ghost,
    dt: number,
    pacmanTile: Vec2,
    pacmanDir: Direction | null,
    blinkyTile: Vec2,
  ): void {
    const frightened = this.frightened;
    const speed = frightened
      ? GHOST_FRIGHTENED_SPEED_TILES
      : Math.min(GHOST_SPEED_TILES + (this.level - 1) * 0.25, 9.5);
    const target = ghostTarget(ghost, pacmanTile, pacmanDir, blinkyTile, this.mode);

    moveMover(ghost, this.maze, speed * dt, false, () =>
      decideGhostDirection(ghost, {
        maze: this.maze,
        target,
        frightened,
        canUseDoor: false,
        rng: this.rng,
      }),
    );
  }

  private checkCollisions(): void {
    for (const ghost of this.ghosts) {
      if (ghost.state !== "active") continue;

      for (const player of this.players) {
        if (dist2(ghost.pos, player.pacman.pos) > COLLISION_RADIUS * COLLISION_RADIUS) continue;

        if (this.frightened) {
          ghost.state = "eaten";
          const comboIndex = Math.min(this.ghostCombo, GHOST_SCORES.length - 1);
          const points = GHOST_SCORES[comboIndex] ?? 200;
          player.score += points;
          this.score += points;
          this.ghostCombo++;
          this.emit({ type: "ghostEaten", playerId: player.id, kind: ghost.kind, points });
          break;
        }

        this.status = "dying";
        this.dyingTimer = DYING_TIME;
        this.emit({ type: "death", playerId: player.id });
        return;
      }
    }
  }

  private afterDeath(): void {
    this.lives--;
    if (this.lives <= 0) {
      this.status = "gameover";
      this.emit({ type: "gameOver" });
      return;
    }
    this.resetPositions();
    this.status = "ready";
    this.readyTimer = READY_TIME;
  }

  private checkWin(): void {
    if (this.pelletsLeft > 0) return;
    this.status = "won";
    this.clearTimer = LEVEL_CLEAR_TIME;
    this.emit({ type: "levelWon", level: this.level });
  }
}
