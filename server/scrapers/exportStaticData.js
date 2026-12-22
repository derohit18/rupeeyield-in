import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'data');
const OUT_DIR = path.join(ROOT, 'public', 'data');

await fs.mkdir(OUT_DIR, { recursive: true });

const ratesRaw = await fs.readFile(path.join(DATA_DIR, 'rates.json'), 'utf8');
const dataset = JSON.parse(ratesRaw);

let history = [];
try {
  history = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'scrape-history.json'), 'utf8'));
} catch {
  history = [];
}

const statusPayload = {
  isScraping: false,
  autoRefresh: true,
  intervalHours: 24,
  mode: 'github-actions-daily',
  lastUpdatedAt: dataset.lastUpdatedAt,
  lastRunDurationMs: dataset.lastRunDurationMs,
  summary: dataset.summary,
  institutions: (dataset.institutions || []).map((i) => ({
    id: i.id,
    name: i.name,
    shortName: i.shortName,
    category: i.category,
    officialUrl: i.officialUrl,
    ...i.scrapeMeta,
  })),
  history,
};

await fs.writeFile(path.join(OUT_DIR, 'rates.json'), JSON.stringify(dataset));
await fs.writeFile(path.join(OUT_DIR, 'scraper-status.json'), JSON.stringify(statusPayload));

console.log(
  `[RupeeYield] Exported static GitHub Pages data -> public/data/ (${dataset.summary?.liveCount ?? 0}/${dataset.summary?.totalInstitutions ?? 0} live)`
);
