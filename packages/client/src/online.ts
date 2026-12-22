import {
  CLASSIC_LAYOUT,
  decodePellets,
  Game,
  LANDSCAPE_LAYOUT,
  moveMover,
  PACMAN_SPEED_TILES,
  type Direction,
  type GameStatus,
  type LevelLayout,
  type Snapshot,
  type Vec2,
} from "@pacman/shared";

/** Atraso de interpolação: renderiza um pouco atrás do servidor para suavizar. */
const INTERPOLATION_DELAY_MS = 100;

/** Distância (em tiles) que força a predição local a aceitar a posição do servidor. */
const PREDICTION_SNAP_DISTANCE = 0.75;

export function layoutByName(name: string): LevelLayout {
  return name === LANDSCAPE_LAYOUT.name ? LANDSCAPE_LAYOUT : CLASSIC_LAYOUT;
}

interface TimedSnapshot {
  snapshot: Snapshot;
  at: number;
}

/**
 * Mantém um "mundo sombra" pronto para renderização a partir dos snapshots do
 * servidor: interpola os outros jogadores/fantasmas e prediz o Pac-Man local.
 */
export class OnlineSession {
  readonly game: Game;
  readonly localPlayerId: string;

  private previous: TimedSnapshot | null = null;
  private current: TimedSnapshot | null = null;
  private predicted: Vec2 | null = null;
  private predictedDir: Direction | null = null;
  private desiredDir: Direction | null = null;
  private lastStatus: GameStatus = "ready";

  constructor(layoutName: string, localPlayerId: string) {
    this.game = new Game({ layout: layoutByName(layoutName), players: [] });
    this.localPlayerId = localPlayerId;
  }

  setDesiredDirection(dir: Direction): void {
    this.desiredDir = dir;
  }

  applySnapshot(snapshot: Snapshot, now: number): void {
    this.previous = this.current;
    this.current = { snapshot, at: now };

    for (const net of snapshot.players) {
      if (!this.game.player(net.id)) this.game.addPlayer(net.id, net.name);
    }
    for (const player of [...this.game.players]) {
      if (!snapshot.players.some((net) => net.id === player.id)) this.game.removePlayer(player.id);
    }

    const length = this.game.maze.width * this.game.maze.height;
    this.game.applyPelletMask(decodePellets(snapshot.pellets, length));
    this.game.lives = snapshot.lives;
    this.game.level = snapshot.level;
    this.game.status = snapshot.status;
    this.game.frightenedTimer = snapshot.frightened ? 5 : 0;
    this.game.mode = snapshot.mode;

    for (const player of this.game.players) {
      player.score = snapshot.players.find((net) => net.id === player.id)?.score ?? 0;
    }
    this.game.score = this.game.players.reduce((sum, player) => sum + player.score, 0);

    this.lastStatus = snapshot.status;

    const local = snapshot.players.find((net) => net.id === this.localPlayerId);
    if (local) {
      const misplaced =
        !this.predicted ||
        snapshot.status !== "playing" ||
        this.wrappedDistance({ x: local.x, y: local.y }, this.predicted) > PREDICTION_SNAP_DISTANCE;
      if (misplaced) {
        this.predicted = { x: local.x, y: local.y };
        this.predictedDir = local.dir;
      }
    }
  }

  update(dt: number, now: number): void {
    const current = this.current;
    if (!current) return;

    const previous = this.previous;
    const alpha = previous
      ? clamp(
          (now - INTERPOLATION_DELAY_MS - previous.at) / Math.max(1, current.at - previous.at),
          0,
          1,
        )
      : 1;

    const width = this.game.maze.width;
    const lerp = (a: number, b: number): number => a + (b - a) * alpha;
    const lerpWrapped = (a: number, b: number): number => {
      let delta = b - a;
      if (delta > width / 2) delta -= width;
      else if (delta < -width / 2) delta += width;
      let value = a + delta * alpha;
      if (value < 0) value += width;
      if (value >= width) value -= width;
      return value;
    };

    for (const net of current.snapshot.players) {
      const player = this.game.player(net.id);
      if (!player) continue;
      const before = previous?.snapshot.players.find((other) => other.id === net.id) ?? net;
      player.pacman.pos = { x: lerpWrapped(before.x, net.x), y: lerp(before.y, net.y) };
      player.pacman.dir = net.dir;
    }

    for (const net of current.snapshot.ghosts) {
      const ghost = this.game.ghosts.find((other) => other.kind === net.kind);
      if (!ghost) continue;
      const before = previous?.snapshot.ghosts.find((other) => other.kind === net.kind) ?? net;
      ghost.pos = { x: lerpWrapped(before.x, net.x), y: lerp(before.y, net.y) };
      ghost.dir = net.dir;
      ghost.state = net.state;
    }

    this.updatePrediction(dt);
  }

  /** Move o Pac-Man local imediatamente, com a mesma física do servidor. */
  private updatePrediction(dt: number): void {
    const localPacman = this.game.player(this.localPlayerId)?.pacman;
    if (!localPacman || !this.predicted) return;

    if (this.lastStatus !== "playing") {
      localPacman.pos = { ...this.predicted };
      return;
    }

    const mover = {
      pos: { ...this.predicted },
      dir: this.predictedDir,
      desiredDir: this.desiredDir,
    };
    moveMover(mover, this.game.maze, PACMAN_SPEED_TILES * dt, false, (tile, currentDir) => {
      const desired = this.desiredDir;
      if (desired && this.game.maze.canMove(tile, desired)) return desired;
      if (currentDir && this.game.maze.canMove(tile, currentDir)) return currentDir;
      return null;
    });

    this.predicted = mover.pos;
    this.predictedDir = mover.dir;
    localPacman.pos = { ...mover.pos };
    localPacman.dir = mover.dir;
  }

  private wrappedDistance(a: Vec2, b: Vec2): number {
    const width = this.game.maze.width;
    const dx = Math.abs(a.x - b.x);
    return Math.hypot(Math.min(dx, width - dx), a.y - b.y);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
