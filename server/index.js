import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRatesDataset, loadScrapeHistory, runFullScrape } from './scrapers/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 3001);
const INTERVAL_HOURS = Math.max(1, Number(process.env.SCRAPE_INTERVAL_HOURS || 24));
const INTERVAL_MS = INTERVAL_HOURS * 60 * 60 * 1000;

const app = express();
app.use(cors());
app.use(express.json());

let isScraping = false;
let nextScheduledRunAt = new Date(Date.now() + INTERVAL_MS).toISOString();

async function ensureDataset() {
  let dataset = await loadRatesDataset();
  if (!dataset) {
    console.log('[RupeeYield API] No dataset found — running initial deterministic scrape...');
    isScraping = true;
    try {
      dataset = await runFullScrape();
    } finally {
      isScraping = false;
    }
  }
  return dataset;
}

// ── API Endpoints (24h auto-refresh + manual on-demand refresh, 0% AI) ───────
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    isScraping,
    mode: 'auto-24h-and-manual',
    autoRefresh: true,
    intervalHours: INTERVAL_HOURS,
    nextScheduledRunAt,
  });
});

app.get('/api/rates', async (_req, res) => {
  try {
    const dataset = await ensureDataset();
    res.json({
      ...dataset,
      refreshMode: 'auto-24h-and-manual',
      intervalHours: INTERVAL_HOURS,
      nextScheduledRunAt,
      isScraping,
      aiUsed: false,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load deposit rates' });
  }
});

app.get('/api/institutions/:id', async (req, res) => {
  try {
    const dataset = await ensureDataset();
    const inst = dataset.institutions.find((i) => i.id === req.params.id);
    if (!inst) return res.status(404).json({ error: 'Institution not found' });
    res.json(inst);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load institution' });
  }
});

app.get('/api/scraper/status', async (_req, res) => {
  try {
    const [dataset, history] = await Promise.all([ensureDataset(), loadScrapeHistory()]);
    res.json({
      engine: dataset.engine,
      aiUsed: false,
      refreshMode: 'auto-24h-and-manual',
      intervalHours: INTERVAL_HOURS,
      nextScheduledRunAt,
      isScraping,
      lastUpdatedAt: dataset.lastUpdatedAt,
      lastRunDurationMs: dataset.lastRunDurationMs,
      summary: dataset.summary,
      recentChanges: dataset.recentChanges || [],
      institutions: dataset.institutions.map((i) => ({
        id: i.id,
        name: i.name,
        shortName: i.shortName,
        category: i.category,
        officialUrl: i.officialUrl,
        effectiveDate: i.effectiveDate,
        ...i.scrapeMeta,
      })),
      history,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load scraper status' });
  }
});

app.post('/api/scraper/run', async (req, res) => {
  if (isScraping) {
    return res.status(409).json({ error: 'A scrape run is already in progress.' });
  }
  const targetId = req.body?.id ? String(req.body.id) : null;
  isScraping = true;
  try {
    const dataset = await runFullScrape({ targetId });
    nextScheduledRunAt = new Date(Date.now() + INTERVAL_MS).toISOString();
    res.json({
      ok: true,
      targetId,
      lastUpdatedAt: dataset.lastUpdatedAt,
      lastRunDurationMs: dataset.lastRunDurationMs,
      nextScheduledRunAt,
      summary: dataset.summary,
      recentChanges: dataset.recentChanges,
      dataset,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Scrape failed' });
  } finally {
    isScraping = false;
  }
});

app.get('/api/export/csv', async (_req, res) => {
  try {
    const dataset = await ensureDataset();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      [
        'Institution',
        'Category',
        'Safety',
        'Tenure Label',
        'Min Days',
        'Max Days',
        'General Rate (%)',
        'Senior Rate (%)',
        'Super Senior Rate (%)',
        'Non-Callable Rate (%)',
        'Special',
        'Source Status',
        'Official URL',
      ].join(','),
    ];
    for (const inst of dataset.institutions) {
      for (const s of inst.fdSlabs || []) {
        rows.push(
          [
            esc(inst.name),
            esc(inst.category),
            esc(inst.safetyLabel),
            esc(s.tenureLabel),
            s.minDays,
            s.maxDays,
            s.generalRate ?? '',
            s.seniorRate ?? '',
            s.superSeniorRate ?? '',
            s.nonCallableRate ?? '',
            s.isSpecial ? 'Yes' : 'No',
            esc(inst.scrapeMeta?.status),
            esc(inst.officialUrl),
          ].join(',')
        );
      }
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="rupeeyield-india-deposit-rates.csv"');
    res.send(rows.join('\n'));
  } catch (err) {
    res.status(500).json({ error: err.message || 'CSV export failed' });
  }
});

// Serve built SPA in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Deterministic zero-AI auto-refresh every 24 hours
const autoRefreshTimer = setInterval(async () => {
  if (isScraping) return;
  console.log('[RupeeYield Auto-Refresh] Running scheduled 24h zero-AI refresh...');
  isScraping = true;
  try {
    await runFullScrape();
    nextScheduledRunAt = new Date(Date.now() + INTERVAL_MS).toISOString();
    console.log('[RupeeYield Auto-Refresh] Completed. Next run:', nextScheduledRunAt);
  } catch (err) {
    console.error('[RupeeYield Auto-Refresh] Failed:', err.message);
  } finally {
    isScraping = false;
  }
}, INTERVAL_MS);
autoRefreshTimer.unref();

app.listen(PORT, () => {
  console.log(`[RupeeYield] API & web server running on http://localhost:${PORT} (auto-refresh every ${INTERVAL_HOURS}h + manual refresh, 0% AI)`);
});
