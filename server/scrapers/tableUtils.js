import crypto from 'node:crypto';
import * as cheerio from 'cheerio';

export const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9',
  'Cache-Control': 'no-cache',
};

export function parseRate(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).replace(/,/g, '').trim();
  if (!s || /^(-+|xx|na|n\/a|nil|no\s*slab)$/i.test(s)) return null;
  const m = s.match(/(\d{1,2}(?:\.\d{1,2})?)/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (!Number.isFinite(v) || v < 1.0 || v > 15.0) return null;
  return Math.round(v * 100) / 100;
}

export function cleanText(str) {
  return String(str || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractEffectiveDate(text) {
  const s = cleanText(text);
  const patterns = [
    /(?:w\.?e\.?f\.?|effective(?:\s+from)?)\s*[:\-]?\s*(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}[,\s]+\d{4})/i,
    /(?:w\.?e\.?f\.?|effective(?:\s+from)?)\s*[:\-]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i,
    /(?:w\.?e\.?f\.?|effective(?:\s+from)?)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) return m[1].trim();
  }
  return null;
}

export async function fetchPageHtml(url, timeoutMs = 12000) {
  const started = Date.now();
  const res = await fetch(url, {
    headers: DEFAULT_HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const html = await res.text();
  const sha256 = crypto.createHash('sha256').update(html).digest('hex').slice(0, 16);
  const $ = cheerio.load(html);
  return {
    ok: res.ok,
    status: res.status,
    html,
    $,
    bytes: html.length,
    durationMs: Date.now() - started,
    tablesCount: $('table').length,
    sha256,
  };
}

export function getTableRows($, tableEl) {
  const rows = [];
  $(tableEl)
    .find('tr')
    .each((_, tr) => {
      const cells = $(tr)
        .find('th, td')
        .map((__, c) => cleanText($(c).text()))
        .get();
      if (cells.some(Boolean)) rows.push(cells);
    });
  return rows;
}
