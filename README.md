# BlockVision

Angular 22 trading desk with live public market streams, plan-gated AI indication (Claude + Ollama), auth, and pricing.

## Features

- **Landing + pricing** — Free / Pro / Elite plans
- **Sign in / Sign up** — Local demo auth (browser storage)
- **Live desk** — Binance public WebSocket tickers + trade prints (auth required)
- **AI Indication** — RSI/MACD indicators + Claude or Ollama agent brief
- **Free limits** — Unlimited live updates after signup; **1 indicator** and **1 agent suggestion**, then upgrade prompt

## Quick start

Requires **Node.js 22+** (or Homebrew Node 25+).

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

## Demo billing

Choosing **Pro** or **Elite** on Pricing upgrades the signed-in local account immediately (no payment processor).

## API routes (proxy on :3001)

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Health + Claude config flag |
| `GET /api/market/ticker` | Binance 24h ticker proxy |
| `GET /api/market/klines` | Binance klines proxy |
| `POST /api/analyze` | Claude or Ollama analysis |

## Disclaimer

Educational market tooling only — not financial advice.
