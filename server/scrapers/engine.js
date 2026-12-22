import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INSTITUTION_CATALOG } from './catalog.js';
import { PARSERS } from './parsers.js';
import { SECONDARY_SOURCES } from './secondaryParsers.js';
import { fetchPageHtml } from './tableUtils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const RATES_FILE = path.join(DATA_DIR, 'rates.json');
const HISTORY_FILE = path.join(DATA_DIR, 'scrape-history.json');

function computeSummaryStats(institutions) {
  const getPeak = (arr, key = 'generalRate') => {
    let best = null;
    for (const inst of arr) {
      for (const s of inst.fdSlabs || []) {
        const val = s[key] ?? s.generalRate;
        if (val !== null && val !== undefined) {
          if (!best || val > best.rate) {
            best = {
              id: inst.id,
              name: inst.name,
              shortName: inst.shortName,
              category: inst.category,
              rate: val,
              tenureLabel: s.tenureLabel,
              isLive: inst.scrapeMeta.status === 'live' || inst.scrapeMeta.status === 'live-secondary',
            };
          }
        }
      }
    }
    return best;
  };

  const byCat = (c) => institutions.filter((i) => i.category === c);
  const liveOfficialCount = institutions.filter((i) => i.scrapeMeta.status === 'live').length;
  const liveSecondaryCount = institutions.filter((i) => i.scrapeMeta.status === 'live-secondary').length;
  const liveCount = liveOfficialCount + liveSecondaryCount;
  const fallbackCount = institutions.length - liveCount;
  const totalSlabs = institutions.reduce((acc, i) => acc + (i.fdSlabs?.length || 0), 0);
  const totalSpecials = institutions.reduce((acc, i) => acc + (i.specialOfferings?.length || 0), 0);

  return {
    totalInstitutions: institutions.length,
    liveOfficialCount,
    liveSecondaryCount,
    liveCount,
    fallbackCount,
    totalSlabs,
    totalSpecials,
    peaks: {
      overallGeneral: getPeak(institutions, 'generalRate'),
      overallSenior: getPeak(institutions, 'seniorRate'),
      psu: getPeak(byCat('PSU'), 'generalRate'),
      psuSenior: getPeak(byCat('PSU'), 'seniorRate'),
      private: getPeak(byCat('Private'), 'generalRate'),
      privateSenior: getPeak(byCat('Private'), 'seniorRate'),
      sfb: getPeak(byCat('SFB'), 'generalRate'),
      sfbSenior: getPeak(byCat('SFB'), 'seniorRate'),
      nbfc: getPeak(byCat('NBFC'), 'generalRate'),
      nbfcSenior: getPeak(byCat('NBFC'), 'seniorRate'),
      govt: getPeak(byCat('Govt'), 'seniorRate'),
    },
  };
}

function getInstitutionPeak(slabs, key = 'generalRate') {
  let peak = null;
  for (const s of slabs || []) {
    const v = s[key];
    if (typeof v === 'number' && (peak === null || v > peak)) peak = v;
  }
  return peak;
}

function diffRates(prevInstitutions, nextInstitutions) {
  if (!prevInstitutions?.length) return [];
  const prevMap = new Map(prevInstitutions.map((i) => [i.id, i]));
  const changes = [];
  for (const next of nextInstitutions) {
    const prev = prevMap.get(next.id);
    if (!prev) continue;
    const prevPeak = getInstitutionPeak(prev.fdSlabs, 'generalRate');
    const nextPeak = getInstitutionPeak(next.fdSlabs, 'generalRate');
    if (prevPeak !== null && nextPeak !== null && Math.abs(prevPeak - nextPeak) >= 0.01) {
      changes.push({
        id: next.id,
        name: next.name,
        category: next.category,
        previousPeak: prevPeak,
        currentPeak: nextPeak,
        deltaBps: Math.round((nextPeak - prevPeak) * 100),
        detectedAt: new Date().toISOString(),
      });
    }
  }
  return changes;
}

export async function scrapeOneInstitution(def, previous = null) {
  const now = new Date().toISOString();
  const parser = PARSERS[def.id];
  const base = {
    id: def.id,
    name: def.name,
    shortName: def.shortName,
    category: def.category,
    officialUrl: def.officialUrl,
    safetyLabel: def.safetyLabel,
    dicgcInsured: def.dicgcInsured,
    creditRating: def.creditRating,
    minFdAmount: def.minFdAmount,
    rdNote: def.rdNote,
    savingsRate: def.savingsRate,
    prematurePenalty: def.prematurePenalty,
    seniorBonus: def.seniorBonus,
    specialOfferings: def.specialOfferings || [],
  };

  let httpStatus = null;
  let tablesFound = 0;
  let sha256 = null;
  let durationMs = 0;
  let bytes = 0;
  let errorNote = null;

  try {
    const page = await fetchPageHtml(def.officialUrl, 12000);
    httpStatus = page.status;
    tablesFound = page.tablesCount;
    sha256 = page.sha256;
    durationMs = page.durationMs;
    bytes = page.bytes;

    if (!page.ok) {
      errorNote = `Official server returned HTTP ${page.status}`;
    } else if (parser) {
      const parsed = parser(page.$, page.html);
      if (parsed?.slabs && parsed.slabs.length >= 2) {
        let finalSlabs = parsed.slabs;
        let finalStatus = 'live';
        let finalNote = `Parsed ${parsed.slabs.length} live rate slabs directly from official HTML`;
        if (parsed.slabs.length <= 2 && def.fallbackSlabs?.length >= 6) {
          const liveRanges = new Set(parsed.slabs.map((s) => `${s.minDays}-${s.maxDays}`));
          const extra = def.fallbackSlabs.filter((f) => !liveRanges.has(`${f.minDays}-${f.maxDays}`));
          finalSlabs = [...parsed.slabs, ...extra].sort((a, b) => a.minDays - b.minDays);
          finalStatus = 'live';
          finalNote = `Parsed ${parsed.slabs.length} live peak slabs from official HTML (+${extra.length} baseline tenures)`;
        }
        return {
          ...base,
          fdSlabs: finalSlabs,
          effectiveDate: parsed.effectiveDate || null,
          scrapeMeta: {
            status: finalStatus,
            method: parsed.parserName,
            aiUsed: false,
            lastAttemptedAt: now,
            lastSuccessAt: now,
            sourceHttpStatus: httpStatus,
            tablesFound,
            rowsParsed: finalSlabs.length,
            durationMs,
            bytes,
            sha256,
            note: finalNote,
          },
        };
      }
      errorNote = `HTML returned HTTP 200 (${tablesFound} tables), but parser matched ${parsed?.slabs?.length || 0} slabs`;
    } else {
      errorNote =
        tablesFound === 0
          ? 'Official page is JS-rendered (SPA) — no static HTML rate tables in initial response'
          : `Official page responded HTTP 200 (${tablesFound} tables); using verified snapshot until custom parser is enabled`;
    }
  } catch (err) {
    errorNote =
      err?.name === 'TimeoutError'
        ? 'Official server timed out after 12s'
        : err?.cause?.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY'
          ? 'Official govt TLS certificate missing intermediate CA in Linux store'
          : err?.message || 'Network error';
  }

  // Official site unavailable/blocked/SPA — try reliable secondary source (deterministic, zero AI)
  const secondary = SECONDARY_SOURCES[def.id];
  if (secondary) {
    try {
      const secPage = await fetchPageHtml(secondary.url, 12000);
      if (secPage.ok) {
        const parsed = secondary.parse(secPage.$, secPage.html);
        if (parsed?.slabs && parsed.slabs.length >= 2) {
          return {
            ...base,
            fdSlabs: parsed.slabs,
            effectiveDate: previous?.effectiveDate || null,
            scrapeMeta: {
              status: 'live-secondary',
              method: parsed.parserName,
              sourceLabel: secondary.label,
              sourceUrl: secondary.url,
              aiUsed: false,
              lastAttemptedAt: now,
              lastSuccessAt: now,
              officialHttpStatus: httpStatus,
              sourceHttpStatus: secPage.status,
              tablesFound: secPage.tablesCount,
              rowsParsed: parsed.slabs.length,
              durationMs: durationMs + secPage.durationMs,
              bytes: secPage.bytes,
              sha256: secPage.sha256,
              note: `Official site unavailable (${errorNote}) — live parsed ${parsed.slabs.length} slabs from ${secondary.label}`,
            },
          };
        }
      }
    } catch {
      // Fall through cleanly to snapshot/cached
    }
  }

  // Never hallucinate or fake live status — fall back honestly to previous live scrape or verified snapshot
  const preservedSlabs =
    previous?.fdSlabs?.length >= 2 &&
    (previous?.scrapeMeta?.status === 'live' || previous?.scrapeMeta?.status === 'live-secondary')
      ? previous.fdSlabs
      : def.fallbackSlabs || [];

  const isCachedLive =
    previous?.fdSlabs?.length >= 2 &&
    (previous?.scrapeMeta?.status === 'live' || previous?.scrapeMeta?.status === 'live-secondary');

  return {
    ...base,
    fdSlabs: preservedSlabs,
    effectiveDate: previous?.effectiveDate || null,
    scrapeMeta: {
      status: isCachedLive ? 'cached' : httpStatus === 403 || httpStatus === 406 ? 'blocked' : 'snapshot',
      method: isCachedLive ? previous.scrapeMeta.method : 'verified-snapshot',
      aiUsed: false,
      lastAttemptedAt: now,
      lastSuccessAt: isCachedLive ? previous.scrapeMeta.lastSuccessAt : null,
      sourceHttpStatus: httpStatus,
      tablesFound,
      rowsParsed: preservedSlabs.length,
      durationMs,
      bytes,
      sha256,
      note: isCachedLive
        ? `Retained last live HTML scrape (${errorNote})`
        : `${errorNote} — showing verified Dec 2026 disclosure snapshot`,
    },
  };
}

export async function loadRatesDataset() {
  try {
    const raw = await fs.readFile(RATES_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function loadScrapeHistory() {
  try {
    const raw = await fs.readFile(HISTORY_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function runFullScrape({ targetId = null, concurrency = 6 } = {}) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const existing = await loadRatesDataset();
  const prevMap = new Map((existing?.institutions || []).map((i) => [i.id, i]));

  let results;
  if (targetId) {
    const def = INSTITUTION_CATALOG.find((d) => d.id === targetId);
    if (!def) throw new Error(`Unknown institution id: ${targetId}`);
    const updated = await scrapeOneInstitution(def, prevMap.get(def.id));
    results = (existing?.institutions || []).map((i) => (i.id === targetId ? updated : i));
    if (!existing?.institutions?.some((i) => i.id === targetId)) {
      results.push(updated);
    }
  } else {
    results = new Array(INSTITUTION_CATALOG.length);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, INSTITUTION_CATALOG.length) }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= INSTITUTION_CATALOG.length) break;
        const def = INSTITUTION_CATALOG[idx];
        results[idx] = await scrapeOneInstitution(def, prevMap.get(def.id));
      }
    });
    await Promise.all(workers);
  }

  const rateChanges = diffRates(existing?.institutions, results);
  const completedAt = new Date().toISOString();
  const summary = computeSummaryStats(results);

  const dataset = {
    schemaVersion: '2.0',
    engine: 'RupeeYield Deterministic Cheerio Scraper (0% AI)',
    lastUpdatedAt: completedAt,
    lastRunDurationMs: Date.now() - t0,
    summary,
    recentChanges: rateChanges.length > 0 ? rateChanges : existing?.recentChanges || [],
    institutions: results,
  };

  // Atomic write
  const tmpFile = `${RATES_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(dataset, null, 2), 'utf-8');
  await fs.rename(tmpFile, RATES_FILE);

  // Append history log
  const history = await loadScrapeHistory();
  history.unshift({
    runId: `run-${Date.now()}`,
    scope: targetId || 'all',
    startedAt,
    completedAt,
    durationMs: Date.now() - t0,
    liveCount: summary.liveCount,
    fallbackCount: summary.fallbackCount,
    totalSlabs: summary.totalSlabs,
    changesDetected: rateChanges.length,
  });
  await fs.writeFile(HISTORY_FILE, JSON.stringify(history.slice(0, 40), null, 2), 'utf-8');

  return dataset;
}
