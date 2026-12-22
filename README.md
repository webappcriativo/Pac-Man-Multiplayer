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

## Controles

- **Setas** ou **WASD**: mover o Pac-Man
- **R**: reiniciar a partida
- **Mobile**: swipe na tela ou D-pad virtual (aparece automaticamente em dispositivos de toque), com botões ↻ (reiniciar) e ⛶ (tela cheia)

## Instalar como app (PWA)

- **Android/Chrome**: menu do navegador → "Instalar app" (ou "Adicionar à tela inicial").
- **iPhone (Chrome ou Safari)**: Compartilhar → "Adicionar à Tela de Início". Abre em tela cheia, sem a barra do navegador (no iPhone a Fullscreen API não existe, então o botão ⛶ fica oculto).

## Online cooperativo

- Até **4 jogadores** por sala, com **vidas compartilhadas** e placar por jogador.
- No menu, escolha **Jogar online**: um jogador cria a sala e compartilha o código de 4 letras; os outros entram informando o código.
- Todos marcam **Estou pronto** e o anfitrião clica em **Iniciar**.
- O servidor é autoritativo: roda a mesma simulação de `shared` a 60 Hz e envia snapshots a 20 Hz. O cliente prediz o seu Pac-Man e interpola os demais.

Em produção, o cliente (Vercel) precisa da variável `VITE_WS_URL` apontando para o servidor WebSocket (ex.: `wss://seu-servidor.onrender.com`), e o servidor deve rodar em um host com WebSocket (Render/Fly/Railway). Em dev, `npm run dev` já conecta em `ws://localhost:3001`.

## Regras

- Coma todos os pellets para avançar de nível.
- Power pellets deixam os fantasmas azuis e comestíveis por alguns segundos.
- Comer fantasmas em sequência vale 200, 400, 800 e 1600 pontos.
- Você começa com 3 vidas; cada fantasma que encosta em você custa uma.

## Scripts

| Script              | Descrição                             |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Sobe servidor e cliente em modo watch |
| `npm run build`     | Build de produção dos pacotes         |
| `npm test`          | Roda os testes (Vitest)               |
| `npm run lint`      | ESLint                                |
| `npm run format`    | Prettier                              |
| `npm run typecheck` | Checagem de tipos em todos os pacotes |

## Roadmap

1. Setup do monorepo ✅
2. Single-player jogável (Pac-Man + IA dos fantasmas) ✅
3. Simulação extraída para `shared` com testes ✅
4. Online cooperativo (salas, WebSocket, predição/reconciliação) ✅
5. Polimento (sprites, sons, frutas, HUD)
6. Deploy
