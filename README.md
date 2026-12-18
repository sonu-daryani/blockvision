# BlockVision

Live crypto trading desk built with Angular 22. It shows real-time Binance prices, a detail page with charts for each coin, and an AI market read from Claude or a local Ollama model.

**Live demo: https://blockvision-sage.vercel.app**

Coin page: switching ranges, chart types and overlays.

![Coin detail page for Ethereum cycling through ranges, chart types and overlays](docs/coin-detail.gif)

Coins list: filters, sorting, search, then into a coin.

![Coins list with gainers and losers filters, sorting and search](docs/coins.gif)

## What it does

| Page | Sign-in | What you get |
| --- | --- | --- |
| Home, Pricing | No | Landing page and Free / Pro / Elite plans |
| Coins | No | 20 USDT pairs with search, sort, Gainers / Losers filters and stars (saved in your browser) |
| Coin page `/coins/:symbol` | No | Chart, stats, indicators and a short description for one coin |
| Live desk | Yes | Real-time prices and trade prints over the Binance WebSocket |
| Chart desk | Yes | Full-screen chart with 1m to 1D timeframes |
| AI indication | Yes | RSI / MACD read plus a written brief from Claude or Ollama |

### Coin page

- **Ranges:** 1D, 7D, 1M, 3M, 6M, 1Y and All. Each range picks its own candle size, from 5 minutes up to 1 week.
- **Chart types:** candles, Heikin Ashi, OHLC bars, line, area, baseline.
- **Overlays:** volume, SMA 20, SMA 50, EMA 21, log scale.
- **Cards:** performance for the range, last 24 hours, RSI / MACD / trend, and about the coin.

The Free plan allows unlimited live updates, 1 indicator and 1 AI suggestion. After that the app shows an upgrade prompt. Billing is a demo: picking Pro or Elite just upgrades the local account.

## Run it locally

You need Node.js 22.22.3 or newer. Angular 22 will not start on older versions.

```bash
npm install
cp .env.example .env     # optional: add ANTHROPIC_API_KEY for Claude
npm run start:api        # terminal 1, API on :3001
npm start                # terminal 2, app on :4200
```

Open http://localhost:4200.

For local models, run `ollama serve` and `ollama pull llama3.2`, then pick **Ollama** on the AI indication page.

## Deploy to Vercel

`vercel.json` builds the Angular app and runs `server/index.js` as a serverless function (`api/index.mjs`). In production the app calls the API on its own domain, so there is no API URL to set.

```bash
npx vercel deploy --prod
```

- Add `ANTHROPIC_API_KEY` in the Vercel project settings to turn on Claude. Ollama only works locally.
- Binance returns HTTP 451 to requests from US data centers, which breaks chart history and prices. The function is pinned to Frankfurt (`"regions": ["fra1"]`). Keep it in a region Binance allows.
- The browser connects to the Binance WebSocket directly, so live ticks depend on the visitor's network.

## API

Served on `:3001` locally and under `/api` on Vercel.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Status and whether a Claude key is set |
| `GET /api/market/ticker` | Binance 24h ticker proxy |
| `GET /api/market/klines` | Binance candle proxy |
| `GET /api/market/sse` | Ticker stream over server-sent events |
| `POST /graphql` | `klines` and `tickers` queries, used for chart history |
| `POST /api/analyze` | Claude or Ollama analysis |

## Disclaimer

Educational market tooling only. Nothing here is financial advice.
