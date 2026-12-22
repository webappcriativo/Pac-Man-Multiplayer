import { describe, expect, it } from "vitest";
import {
  CLASSIC_LAYOUT,
  DIRECTIONS,
  FIXED_DT,
  Game,
  GHOST_TURN_ORDER,
  LANDSCAPE_LAYOUT,
  Maze,
  tileOf,
  type LevelLayout,
  type Vec2,
} from "../src/index";

function reachable(maze: Maze, start: Vec2, canUseDoor: boolean): Set<string> {
  const wrap = (x: number): number => ((x % maze.width) + maze.width) % maze.width;
  const key = (p: Vec2): string => `${p.x},${p.y}`;

  const first: Vec2 = { x: wrap(start.x), y: start.y };
  const queue: Vec2[] = [first];
  const seen = new Set<string>([key(first)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    for (const dir of GHOST_TURN_ORDER) {
      const delta = DIRECTIONS[dir];
      const next: Vec2 = { x: wrap(current.x + delta.x), y: current.y + delta.y };
      const nextKey = key(next);
      if (seen.has(nextKey) || !maze.isWalkable(next.x, next.y, canUseDoor)) continue;
      seen.add(nextKey);
      queue.push(next);
    }
  }

  return seen;
}

describe.each([
  ["clássico", CLASSIC_LAYOUT],
  ["paisagem", LANDSCAPE_LAYOUT],
] as const)("layout %s", (_name, layout: LevelLayout) => {
  const maze = new Maze(layout.rows);
  const pacmanTile = tileOf(layout.pacmanSpawn);

  it("todos os spawns são transitáveis", () => {
    expect(maze.isWalkable(pacmanTile.x, pacmanTile.y)).toBe(true);
    for (const kind of ["blinky", "pinky", "inky", "clyde"] as const) {
      const start = tileOf(layout.ghostStarts[kind]);
      expect(maze.isWalkable(start.x, start.y, true)).toBe(true);
    }
  });

  it("a porta existe e a casa é alcançável por fantasmas", () => {
    expect(maze.tileAt(layout.doorTile.x, layout.doorTile.y)).toBe("door");
    const houseTile = tileOf(layout.houseCenter);
    expect(maze.isWalkable(houseTile.x, houseTile.y, true)).toBe(true);
  });

  it("todo pellet é alcançável (sem bolsões isolados)", () => {
    const withoutDoor = reachable(maze, pacmanTile, false);

    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const kind = maze.tileAt(x, y);
        if (kind !== "pellet" && kind !== "power") continue;
        expect(withoutDoor.has(`${x},${y}`), `pellet isolado em (${x}, ${y})`).toBe(true);
      }
    }
  });

  it("a casa dos fantasmas é alcançável através da porta", () => {
    const withDoor = reachable(maze, pacmanTile, true);
    const houseTile = tileOf(layout.houseCenter);
    expect(withDoor.has(`${houseTile.x},${houseTile.y}`)).toBe(true);
  });

  it("tem pellets para comer", () => {
    let pellets = 0;
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const kind = maze.tileAt(x, y);
        if (kind === "pellet" || kind === "power") pellets++;
      }
    }
    expect(pellets).toBeGreaterThan(0);
  });
});

describe("layout de paisagem", () => {
  it("é mais largo que alto", () => {
    const maze = new Maze(LANDSCAPE_LAYOUT.rows);
    expect(maze.width).toBeGreaterThan(maze.height);
  });

  it("o jogo roda normalmente com ele", () => {
    const game = new Game({ seed: 3, layout: LANDSCAPE_LAYOUT });
    for (let i = 0; i < 60 * 5; i++) game.update(FIXED_DT);
    expect(Number.isFinite(game.pacman.pos.x)).toBe(true);
    expect(game.ghosts.every((ghost) => Number.isFinite(ghost.pos.y))).toBe(true);
  });

  it("applyLayout troca o mapa mantendo placar, vidas e nível", () => {
    const game = new Game({ seed: 1 });
    game.score = 123;
    game.lives = 2;
    game.level = 4;

    game.applyLayout(LANDSCAPE_LAYOUT);

    expect(game.maze.width).toBe(36);
    expect(game.maze.height).toBe(20);
    expect(game.score).toBe(123);
    expect(game.lives).toBe(2);
    expect(game.level).toBe(4);
  });
});
