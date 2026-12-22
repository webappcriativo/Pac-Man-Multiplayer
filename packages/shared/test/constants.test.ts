import { describe, expect, it } from "vitest";
import { GHOST_SPEED_TILES, PACMAN_SPEED_TILES, SNAPSHOT_RATE, TICK_RATE } from "../src/index";

describe("constantes do jogo", () => {
  it("define a taxa de simulação e de snapshots", () => {
    expect(TICK_RATE).toBeGreaterThan(0);
    expect(SNAPSHOT_RATE).toBeGreaterThan(0);
    expect(SNAPSHOT_RATE).toBeLessThanOrEqual(TICK_RATE);
  });

  it("faz o Pac-Man um pouco mais rápido que os fantasmas", () => {
    expect(PACMAN_SPEED_TILES).toBeGreaterThan(GHOST_SPEED_TILES);
  });
});
