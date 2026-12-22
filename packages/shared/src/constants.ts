/** Frequência da simulação (Hz). */
export const TICK_RATE = 60;

/** Passo fixo da simulação, em segundos. */
export const FIXED_DT = 1 / TICK_RATE;

/** Frequência de envio de snapshots do servidor para os clientes (Hz). */
export const SNAPSHOT_RATE = 20;

/** Velocidade base do Pac-Man, em tiles por segundo. */
export const PACMAN_SPEED_TILES = 8;

/** Velocidade base dos fantasmas, em tiles por segundo. */
export const GHOST_SPEED_TILES = 7.5;

/** Velocidade dos fantasmas assustados, em tiles por segundo. */
export const GHOST_FRIGHTENED_SPEED_TILES = 4.5;

/** Velocidade dos fantasmas comidos voltando para a casa, em tiles por segundo. */
export const GHOST_EATEN_SPEED_TILES = 16;

/** Velocidade de saída da casa dos fantasmas, em tiles por segundo. */
export const GHOST_EXIT_SPEED_TILES = 4;

export const PELLET_SCORE = 10;
export const POWER_PELLET_SCORE = 50;

/** Pontuação por comer fantasmas em sequência. */
export const GHOST_SCORES = [200, 400, 800, 1600] as const;

export const START_LIVES = 3;

/** Duração do efeito de power pellet (diminui conforme o nível). */
export const FRIGHTENED_TIME = 7;

/** Tempo do "PRONTO!" antes de cada rodada. */
export const READY_TIME = 2;

/** Duração da animação de morte. */
export const DYING_TIME = 1.5;

/** Tempo entre limpar o labirinto e começar o próximo nível. */
export const LEVEL_CLEAR_TIME = 2;

/** Alternância clássica entre os modos scatter e chase (em segundos). */
export const MODE_SCHEDULE = [7, 20, 7, 20, 5, 20, 5] as const;
