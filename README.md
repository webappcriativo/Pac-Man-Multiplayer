# Pac-Man Multiplayer

Clone multiplayer cooperativo do Pac-Man, feito em TypeScript.

## Estrutura

```
packages/
├── shared/   # tipos, protocolo de rede, mapa e simulação do jogo
├── server/   # servidor autoritativo em Node + ws
└── client/   # jogo em Canvas 2D (Vite)
```

A simulação vive em `packages/shared`: o cliente roda sozinho no single-player e o
servidor roda exatamente a mesma lógica no modo online cooperativo.

## Requisitos

- Node.js 22+
- npm 10+

## Como rodar

```bash
npm install
npm run dev        # servidor + cliente em paralelo
```

- Cliente: http://localhost:5173
- Servidor: http://localhost:3001

## Scripts

| Script            | Descrição                                  |
| ----------------- | ------------------------------------------ |
| `npm run dev`     | Sobe servidor e cliente em modo watch      |
| `npm run build`   | Build de produção dos pacotes              |
| `npm test`        | Roda os testes (Vitest)                     |
| `npm run lint`    | ESLint                                     |
| `npm run format`  | Prettier                                   |
| `npm run typecheck` | Checagem de tipos em todos os pacotes     |

## Roadmap

1. Setup do monorepo ✅
2. Single-player jogável (Pac-Man + IA dos fantasmas)
3. Simulação extraída para `shared` com testes
4. Online cooperativo (salas, WebSocket, predição/reconciliação)
5. Polimento (sprites, sons, frutas, HUD)
6. Deploy
