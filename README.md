# BlockVision

Angular 22 trading desk with live public market streams, plan-gated AI indication (Claude + Ollama), auth, and pricing.

## Features

- **Landing + pricing** — Free / Pro / Elite plans
- **Coins list** — 20 USDT pairs with search, sort, gainers / losers filters and starred coins (saved in the browser)
- **Coin page** (`/coins/:symbol`, no sign-in) — one page per coin:
  - Ranges: 1D, 7D, 1M, 3M, 6M, 1Y, All. Each picks its own candle size (5m up to 1w).
  - Chart types: candles, Heikin Ashi, OHLC bars, line, area, baseline.
  - Overlays: volume, SMA 20, SMA 50, EMA 21, log scale.
  - Cards: range performance, last 24h, RSI / MACD / trend, and a short description of the coin.
- **Sign in / Sign up** — Local demo auth (browser storage)
- **Live desk** — Binance public WebSocket tickers + trade prints (auth required)
- **AI Indication** — RSI/MACD indicators + Claude or Ollama agent brief
- **Free limits** — Unlimited live updates after signup; **1 indicator** and **1 agent suggestion**, then upgrade prompt

## Quick start

Requires **Node.js 22.22.3+** (Angular 22 refuses older versions).

```bash
# Install dependencies
npm install
npm --prefix server install

# Optional: Claude key for real cloud analysis
cp .env.example .env
# edit .env and set ANTHROPIC_API_KEY

# Terminal 1 — AI + market REST proxy
npm run start:api

# Terminal 2 — Angular app
npm start
```

Open http://localhost:4200

### Ollama (optional local models)

```bash
ollama serve
ollama pull llama3.2
```

Select **Ollama** on the Indication page.

## Deploy to Vercel

`vercel.json` builds the Angular app and serves `server/index.js` as a serverless function (`api/index.mjs`). In production the app calls the API on the same origin, so no API URL needs to be set.

```bash
npx vercel deploy --prod
```

- Set `ANTHROPIC_API_KEY` in the Vercel project settings to enable Claude analysis. Ollama only works locally.
- Binance returns HTTP 451 to requests from US data centers, which breaks chart history and tickers. The function is pinned to Frankfurt (`"regions": ["fra1"]` in `vercel.json`). Keep it in a region Binance allows.
- The browser opens its WebSocket to Binance directly, so live prices depend on the visitor's network, not on Vercel.

## Demo billing

Choosing **Pro** or **Elite** on Pricing upgrades the signed-in local account immediately (no payment processor).

## API routes (proxy on :3001 locally, `/api` on Vercel)

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Health + Claude config flag |
| `GET /api/market/ticker` | Binance 24h ticker proxy |
| `GET /api/market/klines` | Binance klines proxy |
| `GET /api/market/sse` | Ticker stream over server-sent events |
| `POST /graphql` | `klines` and `tickers` queries, used for chart history |
| `POST /api/analyze` | Claude or Ollama analysis |

## Disclaimer

Educational market tooling only — not financial advice.
