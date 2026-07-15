# TradePulse

Angular 22 trading desk with live Binance streams, plan-gated AI indication (Claude + Ollama), auth, pricing, and charts.

## Features

- Landing + pricing — Free / Pro / Elite
- Sign in / Sign up — Local demo auth
- Coins list with live prices and icons
- Live desk — WebSocket tickers + trade prints
- Charts — Candles / Heikin Ashi / Line / Area / Volume with zoom-safe live klines
- AI Indication — RSI/MACD + Claude or Ollama (free credits gated)

## Local development

Requires Node.js 22+.

```bash
npm install
npm --prefix server install

# Terminal 1 — API (GraphQL + market proxy + AI)
npm run start:api

# Terminal 2 — Angular
npm start
```

App: http://localhost:4200  
API: http://localhost:3001  

Optional Claude key:

```bash
cp .env.example .env
# set ANTHROPIC_API_KEY
```

## Deploy

- Frontend + serverless API: Vercel (`vercel.json`)
- Production API routes share the same origin (`/api/*`, `/graphql`)

## Disclaimer

Educational market tooling only — not financial advice.
