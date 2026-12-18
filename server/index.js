import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { createHandler } from 'graphql-http/lib/use/express';
import { buildSchema } from 'graphql';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 3001;
const BINANCE_REST = 'https://api.binance.com/api/v3';

app.use(cors({ origin: true }));
app.use(express.json({ limit: '1mb' }));

async function fetchKlines(symbol, interval, limit) {
  const url = `${BINANCE_REST}/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${encodeURIComponent(limit)}`;
  const upstream = await fetch(url);
  if (!upstream.ok) {
    throw new Error(`Binance klines failed (${upstream.status})`);
  }
  const rows = await upstream.json();
  return rows.map((row) => ({
    time: Math.floor(Number(row[0]) / 1000),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  }));
}

async function fetchTickers(symbols) {
  const url = symbols?.length
    ? `${BINANCE_REST}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(symbols))}`
    : `${BINANCE_REST}/ticker/24hr`;
  const upstream = await fetch(url);
  if (!upstream.ok) {
    throw new Error(`Binance ticker failed (${upstream.status})`);
  }
  const data = await upstream.json();
  const list = Array.isArray(data) ? data : [data];
  return list.map((item) => ({
    symbol: item.symbol,
    price: Number(item.lastPrice ?? item.c),
    priceChangePercent: Number(item.priceChangePercent ?? item.P),
    highPrice: Number(item.highPrice ?? item.h),
    lowPrice: Number(item.lowPrice ?? item.l),
    volume: Number(item.volume ?? item.v),
    quoteVolume: Number(item.quoteVolume ?? item.q),
  }));
}

const schema = buildSchema(`
  type Candle {
    time: Float!
    open: Float!
    high: Float!
    low: Float!
    close: Float!
    volume: Float!
  }

  type Ticker {
    symbol: String!
    price: Float!
    priceChangePercent: Float!
    highPrice: Float!
    lowPrice: Float!
    volume: Float!
    quoteVolume: Float!
  }

  type Query {
    health: String!
    klines(symbol: String!, interval: String = "15m", limit: Int = 200): [Candle!]!
    tickers(symbols: [String!]): [Ticker!]!
  }
`);

const root = {
  health: () => 'ok',
  klines: async ({ symbol, interval, limit }) => fetchKlines(symbol, interval, limit),
  tickers: async ({ symbols }) => fetchTickers(symbols),
};

app.all(
  '/graphql',
  createHandler({
    schema,
    rootValue: root,
  }),
);

function buildPrompt(body) {
  const ind = body.indicators;
  return `You are a concise crypto trading assistant. Analyze the live market snapshot and give actionable guidance.
Symbol: ${body.symbol}
Price: ${body.price}
24h change %: ${body.changePercent}
Volume: ${body.volume}
Technical indicators:
${ind ? JSON.stringify(ind, null, 2) : 'unavailable'}

Respond with:
1) Bias (buy/sell/hold)
2) Why (2-3 short bullets)
3) Risk notes
4) Invalidation level idea
Keep it under 220 words. This is educational analysis, not financial advice.`;
}

async function analyzeWithClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return {
      provider: 'claude',
      model: 'claude-sonnet-mock',
      content: mockAnalysis('Claude (demo — set ANTHROPIC_API_KEY)'),
    };
  }

  const client = new Anthropic({ apiKey: key });
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-5-20250929';
  const message = await client.messages.create({
    model,
    max_tokens: 700,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = message.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');

  return { provider: 'claude', model, content: text };
}

async function analyzeWithOllama(prompt, model) {
  const base = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const selected = model || process.env.OLLAMA_MODEL || 'llama3.2';

  try {
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: selected,
        prompt,
        stream: false,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `Ollama error ${res.status}`);
    }

    const data = await res.json();
    return {
      provider: 'ollama',
      model: selected,
      content: data.response || mockAnalysis(`Ollama ${selected}`),
    };
  } catch (err) {
    return {
      provider: 'ollama',
      model: selected,
      content: `${mockAnalysis(`Ollama ${selected}`)}\n\n(Local Ollama unreachable: ${err.message}. Start Ollama and pull the model to enable live local inference.)`,
    };
  }
}

function mockAnalysis(label) {
  return `${label} market read\n\nBias: HOLD\n\n• Momentum is mixed on the current ticker snapshot.\n• Watch RSI extremes and MACD histogram flips before sizing up.\n• Prefer confirmation on the next 1–5 minute closes.\n\nRisk: crypto is volatile — use stops and never risk capital you cannot lose.\nInvalidation: a decisive break of the recent session low/high against your bias.\n\nEducational only — not financial advice.`;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'blockvision-ai',
    claudeConfigured: !!process.env.ANTHROPIC_API_KEY,
    graphql: '/graphql',
    sse: '/api/market/sse',
  });
});

app.get('/api/market/ticker', async (req, res) => {
  try {
    const symbols = req.query.symbols;
    const url = symbols
      ? `${BINANCE_REST}/ticker/24hr?symbols=${symbols}`
      : `${BINANCE_REST}/ticker/24hr`;
    const upstream = await fetch(url);
    const data = await upstream.json();
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({ error: err.message || 'Ticker proxy failed' });
  }
});

app.get('/api/market/klines', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'BTCUSDT');
    const interval = String(req.query.interval || '1m');
    const limit = Number(req.query.limit || 100);
    const data = await fetchKlines(symbol, interval, limit);
    res.json(
      data.map((b) => [
        b.time * 1000,
        String(b.open),
        String(b.high),
        String(b.low),
        String(b.close),
        String(b.volume),
      ]),
    );
  } catch (err) {
    res.status(502).json({ error: err.message || 'Klines proxy failed' });
  }
});

/** SSE fallback for environments where browser→Binance WS is blocked. */
app.get('/api/market/sse', async (req, res) => {
  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase();
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  const push = async () => {
    if (closed) {
      return;
    }
    try {
      const [ticker] = await fetchTickers([symbol]);
      res.write(`event: ticker\ndata: ${JSON.stringify(ticker)}\n\n`);
    } catch (err) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`);
    }
  };

  await push();
  const timer = setInterval(push, 1500);
  req.on('close', () => clearInterval(timer));
});

app.post('/api/analyze', async (req, res) => {
  try {
    const provider = req.body?.provider === 'ollama' ? 'ollama' : 'claude';
    const prompt = buildPrompt(req.body || {});

    const result =
      provider === 'ollama'
        ? await analyzeWithOllama(prompt, req.body?.model)
        : await analyzeWithClaude(prompt);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Analysis failed' });
  }
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`BlockVision API listening on http://localhost:${PORT}`);
    console.log(`GraphQL ready at http://localhost:${PORT}/graphql`);
  });
}

export default app;
