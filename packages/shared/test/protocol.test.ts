import { describe, expect, it } from "vitest";
import {
  base64ToBytes,
  bytesToBase64,
  createSnapshot,
  decodePellets,
  encodePellets,
  Game,
  packBits,
  unpackBits,
} from "../src/index";

describe("base64", () => {
  it("faz roundtrip de bytes arbitrários", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});

describe("bitmask de pellets", () => {
  it("empacota e desempacota bits", () => {
    const mask = new Uint8Array([1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1]);
    expect(unpackBits(packBits(mask), mask.length)).toEqual(mask);
  });

  it("codifica e decodifica a máscara do jogo", () => {
    const game = new Game({ seed: 1 });
    const length = game.maze.width * game.maze.height;
    const decoded = decodePellets(encodePellets(game.pelletMask()), length);
    expect(decoded).toEqual(game.pelletMask());
  });
});

describe("snapshot", () => {
  it("carrega jogadores, fantasmas, pellets e acks", () => {
    const game = new Game({ seed: 1, players: [{ id: "a" }, { id: "b" }] });
    const snapshot = createSnapshot(game, 42, { a: 7 });

    expect(snapshot.tick).toBe(42);
    expect(snapshot.players.map((player) => player.id)).toEqual(["a", "b"]);
    expect(snapshot.ghosts).toHaveLength(4);
    expect(snapshot.acks.a).toBe(7);
    expect(snapshot.lives).toBe(game.lives);
    expect(snapshot.status).toBe(game.status);

    const length = game.maze.width * game.maze.height;
    expect(decodePellets(snapshot.pellets, length)).toEqual(game.pelletMask());
  });
});
