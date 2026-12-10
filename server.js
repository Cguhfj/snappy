// Snappy Phase 2 prototype server. No framework: Node's built-in http module.
// Run: npm start  →  http://localhost:3000
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { EVENT, TIERS, LISTINGS, publicListing } from './lib/data.js';
import { enrichWithRules, applyOverrides, compare } from './lib/engine.js';
import { enrichWithAI, aiAvailable, MODEL } from './lib/ai.js';

const PORT = Number(process.env.PORT) || 3000;
const OVERRIDES = new URL('./data/overrides.json', import.meta.url);
const REVIEW_LOG = new URL('./data/review-log.jsonl', import.meta.url);
const ALERTS = new URL('./data/alerts.json', import.meta.url);
const PUBLIC = new URL('./public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

const readJson = (url, fallback) => (existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : fallback);
const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const body = (req) => new Promise((resolve, reject) => {
  let data = '';
  req.on('data', (c) => { data += c; if (data.length > 1e5) reject(new Error('Request too large')); });
  req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
});

const listings = LISTINGS.map(publicListing); // the answer key never leaves lib/data.js

function serialize(result) {
  const row = (i) => ({ ...i.listing, ...i.e, allIn: i.allIn, orderTotal: i.orderTotal, flags: i.flags, reason: i.reason ?? i.e?.reason });
  return { ranked: result.ranked.map(row), needsCheck: result.needsCheck.map(row), excluded: result.excluded.map(row), query: result.query };
}

async function handleCompare(req, res) {
  const q = await body(req);
  const engine = q.engine === 'rules' || !aiAvailable() ? 'rules' : 'ai';
  let enriched, meta = { engine };
  if (engine === 'ai') {
    try {
      const out = await enrichWithAI(listings, { useCache: q.fresh !== true });
      enriched = out.enriched;
      meta = { engine, ...out.meta };
    } catch (err) {
      enriched = listings.map(enrichWithRules);
      meta = { engine: 'rules', fallback: true, error: String(err.message || err) };
    }
  } else {
    enriched = listings.map(enrichWithRules);
    if (q.engine !== 'rules') meta.note = 'No API key found, so the rules baseline ran instead of the AI.';
  }
  enriched = applyOverrides(enriched, readJson(OVERRIDES, {}));
  send(res, 200, { event: EVENT, meta, ...serialize(compare(listings, enriched, q)) });
}

async function handleReview(req, res) {
  const r = await body(req);
  const listing = listings.find((l) => l.id === r.id);
  if (!listing) return send(res, 400, { error: 'Unknown listing' });
  const overrides = readJson(OVERRIDES, {});
  const entry = { reviewer: String(r.reviewer || 'team').slice(0, 40), at: new Date().toISOString(), note: String(r.note || '').slice(0, 200) };
  if (r.action === 'approve' || r.action === 'tier') entry.confidence = 'high';
  if (r.action === 'report') entry.confidence = 'low'; // a fan report always sends the listing back to human review
  if (r.tier && TIERS[r.tier]) entry.tier = r.tier;
  if (r.feesStatus === 'unverified') Object.assign(entry, { feesStatus: 'unverified', perTicketFees: 0, perTicketPercent: 0, perOrderFees: 0 });
  if (r.action === 'clear') delete overrides[r.id]; else overrides[r.id] = { ...(overrides[r.id] || {}), ...entry };
  writeFileSync(OVERRIDES, JSON.stringify(overrides, null, 2));
  writeFileSync(REVIEW_LOG, JSON.stringify({ id: r.id, action: r.action, ...entry }) + '\n', { flag: 'a' });
  send(res, 200, { ok: true });
}

async function handleAlert(req, res) {
  const a = await body(req);
  const alerts = readJson(ALERTS, []);
  alerts.push({ listingId: String(a.listingId), target: Number(a.target), at: new Date().toISOString(), status: 'SIMULATED — no notifications are sent' });
  writeFileSync(ALERTS, JSON.stringify(alerts, null, 2));
  send(res, 200, { ok: true });
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'POST' && url.pathname === '/api/compare') return await handleCompare(req, res);
    if (req.method === 'POST' && url.pathname === '/api/review') return await handleReview(req, res);
    if (req.method === 'POST' && url.pathname === '/api/alert') return await handleAlert(req, res);
    if (req.method === 'GET' && url.pathname === '/api/status') {
      return send(res, 200, { aiAvailable: aiAvailable(), model: MODEL, event: EVENT, tiers: TIERS, listingCount: listings.length, overrides: readJson(OVERRIDES, {}) });
    }
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (path.includes('..')) return send(res, 400, { error: 'Bad path' });
    const file = new URL(path, PUBLIC);
    if (!existsSync(file)) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain' });
    res.end(readFileSync(file));
  } catch (err) {
    send(res, 500, { error: String(err.message || err) });
  }
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`Port ${PORT} is already in use, so Snappy is probably already running: open http://localhost:${PORT}`);
    console.log(`To run a second copy instead, use: PORT=3001 npm start`);
    process.exit(0);
  }
  throw err;
}).listen(PORT, () => {
  console.log(`Snappy prototype running at http://localhost:${PORT}`);
  console.log(aiAvailable() ? `AI step: ${MODEL}` : 'AI step: OFF (no ANTHROPIC_API_KEY in .env) — rules baseline will be used');
});
