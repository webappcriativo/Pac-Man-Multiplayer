/**
 * Código compartilhado entre cliente e servidor.
 *
 * Aqui viverão: tipos do jogo, protocolo de rede, mapa e a simulação.
 */

/** Frequência da simulação no servidor (Hz). */
export const TICK_RATE = 60;

/** Frequência de envio de snapshots do servidor para os clientes (Hz). */
export const SNAPSHOT_RATE = 20;

/** Velocidade base do Pac-Man em tiles por segundo. */
export const PACMAN_SPEED_TILES = 8;

/** Velocidade base dos fantasmas em tiles por segundo. */
export const GHOST_SPEED_TILES = 7.5;
