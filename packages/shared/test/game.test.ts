import { describe, expect, it } from "vitest";
import {
  DYING_TIME,
  FIXED_DT,
  Game,
  Ghost,
  GHOST_CONFIGS,
  ghostTarget,
  Maze,
  POWER_PELLET_SCORE,
  START_LIVES,
} from "../src/index";

function advance(game: Game, seconds: number): void {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) game.update(FIXED_DT);
}

/** Jogo já passando do "PRONTO!", com o Pac-Man parado. */
function playingGame(): Game {
  const game = new Game({ seed: 1 });
  advance(game, 2.1);
  game.pacman.dir = null;
  game.pacman.desiredDir = null;
  return game;
}

describe("Maze", () => {
  const maze = new Maze();

  it("tem 28x31 tiles", () => {
    expect(maze.width).toBe(28);
    expect(maze.height).toBe(31);
  });

  it("as bordas são parede", () => {
    expect(maze.isWall(0, 0)).toBe(true);
    expect(maze.isWall(27, 30)).toBe(true);
  });

  it("o túnel conecta as bordas na linha do meio", () => {
    expect(maze.isWalkable(-1, 14)).toBe(true);
    expect(maze.isWalkable(28, 14)).toBe(true);
  });

  it("a porta da casa só é transitável por fantasmas", () => {
    expect(maze.isWalkable(13, 12)).toBe(false);
    expect(maze.isWalkable(13, 12, true)).toBe(true);
  });
});

describe("movimento", () => {
  it("o Pac-Man não atravessa parede", () => {
    const game = playingGame();
    game.pacman.pos = { x: 1.5, y: 1.5 };
    game.pacman.dir = "up";
    game.setDesiredDirection("up");
    advance(game, 0.2);
    expect(game.pacman.pos.y).toBeCloseTo(1.5, 5);
  });

  it("a direção desejada vira válida na próxima interseção", () => {
    const game = playingGame();
    game.pacman.pos = { x: 5.5, y: 1.5 };
    game.pacman.dir = "right";
    game.setDesiredDirection("down");
    advance(game, 0.25);
    expect(game.pacman.pos.x).toBeCloseTo(6.5, 1);
    expect(game.pacman.pos.y).toBeGreaterThan(1.5);
  });
});

describe("regras do jogo", () => {
  it("comer um pellet pontua e remove o pellet do mapa", () => {
    const game = playingGame();
    const before = game.score;
    game.pacman.pos = { x: 1.5, y: 1.5 };
    advance(game, FIXED_DT);
    expect(game.score).toBe(before + 10);
    expect(game.pelletAt(1, 1)).toBe(0);
  });

  it("power pellet assusta os fantasmas", () => {
    const game = playingGame();
    const before = game.score;
    game.pacman.pos = { x: 1.5, y: 3.5 };
    advance(game, FIXED_DT);
    expect(game.frightened).toBe(true);
    expect(game.score).toBe(before + POWER_PELLET_SCORE);
  });

  it("comer fantasma assustado pontua em sequência", () => {
    const game = playingGame();
    game.pacman.pos = { x: 1.5, y: 3.5 };
    advance(game, FIXED_DT);
    const before = game.score;

    const ghost = game.ghosts[0];
    expect(ghost).toBeDefined();
    if (!ghost) return;
    ghost.state = "active";
    ghost.pos = { ...game.pacman.pos };
    ghost.dir = "left";

    advance(game, FIXED_DT);
    expect(ghost.state).toBe("eaten");
    expect(game.score).toBe(before + 200);
  });

  it("colisão com fantasma normal custa uma vida", () => {
    const game = playingGame();
    const ghost = game.ghosts[0];
    expect(ghost).toBeDefined();
    if (!ghost) return;
    ghost.pos = { ...game.pacman.pos };

    advance(game, FIXED_DT);
    expect(game.status).toBe("dying");

    advance(game, DYING_TIME + 0.1);
    expect(game.lives).toBe(START_LIVES - 1);
    expect(game.status).toBe("ready");
  });

  it("limpar todos os pellets vence o nível", () => {
    const game = playingGame();
    for (const ghost of game.ghosts) {
      ghost.state = "house";
      ghost.releaseTimer = Number.POSITIVE_INFINITY;
    }

    outer: for (let y = 0; y < game.maze.height; y++) {
      for (let x = 0; x < game.maze.width; x++) {
        if (game.pelletAt(x, y) === 0) continue;
        game.pacman.pos = { x: x + 0.5, y: y + 0.5 };
        game.pacman.dir = null;
        game.update(FIXED_DT);
        if (game.status === "won") break outer;
      }
    }

    expect(game.status).toBe("won");
    expect(game.pelletsLeft).toBe(0);
  });
});

describe("IA dos fantasmas", () => {
  const pacmanTile = { x: 10, y: 10 };
  const blinkyTile = { x: 5, y: 5 };

  it("Pinky mira 4 tiles à frente do Pac-Man", () => {
    const pinky = new Ghost("pinky");
    expect(ghostTarget(pinky, pacmanTile, "right", blinkyTile, "chase")).toEqual({ x: 14, y: 10 });
    expect(ghostTarget(pinky, pacmanTile, "up", blinkyTile, "chase")).toEqual({ x: 10, y: 6 });
  });

  it("Inky espelha o vetor Blinky → Pac-Man", () => {
    const inky = new Ghost("inky");
    // pivô = pac + 2 à direita = (12, 10); alvo = 2*pivô - blinky = (19, 15)
    expect(ghostTarget(inky, pacmanTile, "right", blinkyTile, "chase")).toEqual({ x: 19, y: 15 });
  });

  it("Clyde persegue longe e foge para o canto quando perto", () => {
    const clyde = new Ghost("clyde");
    clyde.pos = { x: 10.5, y: 10.5 };
    expect(ghostTarget(clyde, pacmanTile, "right", blinkyTile, "chase")).toEqual({ x: 1, y: 30 });

    clyde.pos = { x: 0.5, y: 0.5 };
    expect(ghostTarget(clyde, pacmanTile, "right", blinkyTile, "chase")).toEqual(pacmanTile);
  });

  it("no modo scatter cada fantasma mira seu canto", () => {
    for (const kind of ["blinky", "pinky", "inky", "clyde"] as const) {
      const ghost = new Ghost(kind);
      expect(ghostTarget(ghost, pacmanTile, "right", blinkyTile, "scatter")).toEqual(
        GHOST_CONFIGS[kind].scatterCorner,
      );
    }
  });
});

describe("multijogador", () => {
  it("aceita vários jogadores com spawns distintos", () => {
    const game = new Game({ seed: 1, players: [{ id: "a" }, { id: "b" }] });
    expect(game.players).toHaveLength(2);
    expect(game.players[0]?.pacman.pos).not.toEqual(game.players[1]?.pacman.pos);
  });

  it("cada jogador responde ao seu próprio input", () => {
    const game = new Game({ seed: 1, players: [{ id: "a" }, { id: "b" }] });
    advance(game, 2.1);
    game.players[0]!.pacman.dir = null;
    game.players[1]!.pacman.dir = null;
    const aStart = { ...game.players[0]!.pacman.pos };
    const bStart = { ...game.players[1]!.pacman.pos };
    game.setDesiredDirection("left", "b");
    advance(game, 0.2);
    expect(game.players[0]!.pacman.pos).toEqual(aStart);
    expect(game.players[1]!.pacman.pos.x).toBeLessThan(bStart.x);
  });

  it("vidas são compartilhadas: a morte de um jogador custa uma vida de todos", () => {
    const game = new Game({ seed: 1, players: [{ id: "a" }, { id: "b" }] });
    advance(game, 2.1);
    const ghost = game.ghosts[0];
    expect(ghost).toBeDefined();
    if (!ghost) return;
    ghost.pos = { ...game.players[1]!.pacman.pos };
    advance(game, FIXED_DT);
    expect(game.status).toBe("dying");
    advance(game, DYING_TIME + 0.1);
    expect(game.lives).toBe(START_LIVES - 1);
  });

  it("emite eventos de pellet consumido", () => {
    const game = playingGame();
    game.drainEvents();
    game.pacman.pos = { x: 1.5, y: 1.5 };
    advance(game, FIXED_DT);
    const events = game.drainEvents();
    expect(events.some((event) => event.type === "pellet")).toBe(true);
  });

  it("a bitmask de pellets sincroniza o estado entre partidas", () => {
    const game = playingGame();
    const mask = game.pelletMask();
    const other = new Game({ seed: 2 });
    other.applyPelletMask(mask);
    expect(other.pelletsLeft).toBe(game.pelletsLeft);
  });
});

describe("fumaça", () => {
  it("a simulação roda por 30s sem erros e com posições válidas", () => {
    const game = new Game({ seed: 42 });
    game.setDesiredDirection("left");
    advance(game, 30);

    expect(Number.isFinite(game.pacman.pos.x)).toBe(true);
    expect(Number.isFinite(game.pacman.pos.y)).toBe(true);
    for (const ghost of game.ghosts) {
      expect(Number.isFinite(ghost.pos.x)).toBe(true);
      expect(Number.isFinite(ghost.pos.y)).toBe(true);
    }
  });
});
