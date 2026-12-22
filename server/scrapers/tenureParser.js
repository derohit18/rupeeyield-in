/**
 * Deterministic Indian bank tenure parser (ZERO AI / LLM).
 * Converts labels like "1 year 1 day to less than 2 years", "444 Days",
 * "Above 5 Years and upto 10 Years", or NBFC month ranges "31 - 60"
 * into normalized { minDays, maxDays } bounds.
 */

function unitToDays(num, unitRaw) {
  const n = Number(num);
  if (!Number.isFinite(n)) return null;
  const u = (unitRaw || '').toLowerCase();
  if (u.startsWith('yr') || u.startsWith('year')) return Math.round(n * 365);
  if (u.startsWith('mo') || u.startsWith('mth')) return Math.round(n * 30.4375);
  return Math.round(n);
}

function parsePoint(segment, defaultUnit = 'day') {
  if (!segment) return null;
  let s = segment
    .toLowerCase()
    .replace(/\bone\b/g, '1')
    .replace(/\btwo\b/g, '2')
    .replace(/\bthree\b/g, '3')
    .replace(/\bfour\b/g, '4')
    .replace(/\bfive\b/g, '5')
    .replace(/\bten\b/g, '10')
    .replace(/&/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let total = 0;
  let matched = false;
  const re = /(\d+(?:\.\d+)?)\s*(years?|yrs?|yr|months?|mths?|m|days?|d)\b/gi;
  let m;
  while ((m = re.exec(s)) !== null) {
    matched = true;
    total += unitToDays(m[1], m[2]);
  }
  if (matched) return total;

  // Bare number — use default unit
  const numOnly = s.match(/(\d+(?:\.\d+)?)/);
  if (numOnly) {
    return unitToDays(numOnly[1], defaultUnit);
  }
  return null;
}

export function parseTenureDays(label, defaultUnit = 'day') {
  const raw = String(label || '')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  if (!raw) return { minDays: 0, maxDays: 0 };

  const lower = raw.toLowerCase();
  if (/tax\s*sav/i.test(lower) && !/\d/.test(lower.replace(/80c/g, ''))) {
    return { minDays: 1825, maxDays: 1825 };
  }

  // Strip parenthetical clarifications unless the label has NO other duration info
  const hasOuterUnit = /\d+\s*(day|month|mth|year|yr)/i.test(raw.replace(/\([^)]*\)/g, ''));
  const cleaned = raw.replace(/\(([^)]*)\)/g, (_, inner) => {
    if (!hasOuterUnit && /\d+\s*(day|month|year|yr)/i.test(inner)) return ` ${inner} `;
    return ' ';
  });

  // Check for "Above X" / "> X" without upper bound
  if (/^(above|>)\s*[\d.]+\s*(years?|yrs?|months?|mths?)$/i.test(cleaned.trim())) {
    const p = parsePoint(cleaned, defaultUnit);
    return { minDays: (p ?? 1825) + 1, maxDays: 3650 };
  }

  // Check for "X and above" / "X &" without upper bound (e.g. "61 Months and above")
  if (/and\s+above$/i.test(cleaned.trim())) {
    const p = parsePoint(cleaned.replace(/and\s+above$/i, '').trim(), defaultUnit);
    if (p !== null) return { minDays: p, maxDays: 3650 };
  }

  // Split range by separator: " to ", " - ", " upto ", " up to ", " through ", " < "
  const parts = cleaned
    .split(/\s+(?:to|up\s*to|upto|and\s+up\s*to|and\s+upto|till|through)\s+|\s*-\s*|\s*<=\s*|\s*<\s*/i)
    .map((p) => p.replace(/^(above|more than|greater than|below|less than|from)\s+/i, '').trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const rightText = parts[parts.length - 1];
    // Infer default unit for left side from right side if left has no unit
    let inferredUnit = defaultUnit;
    if (/year|yr/i.test(rightText)) inferredUnit = 'year';
    else if (/month|mth/i.test(rightText)) inferredUnit = 'month';
    else if (/day/i.test(rightText)) inferredUnit = 'day';

    const leftHasUnit = /(year|yr|month|mth|day)/i.test(parts[0]);
    const leftNum = Number((parts[0].match(/(\d+(?:\.\d+)?)/) || [])[1]);
    const safeLeftUnit =
      leftHasUnit
        ? defaultUnit
        : inferredUnit === 'year' && leftNum > 20
          ? 'day'
          : inferredUnit === 'month' && leftNum > 120
            ? 'day'
            : inferredUnit;
    const min = parsePoint(parts[0], safeLeftUnit);
    const max = parsePoint(rightText, defaultUnit);

    if (min !== null && max !== null) {
      const hi = max < min ? min : max;
      return { minDays: Math.max(0, min), maxDays: Math.max(min, hi) };
    }
  }

  // Single tenure like "444 Days", "555 Days", "1 Year", "36"
  const single = parsePoint(cleaned, defaultUnit);
  if (single !== null) {
    return { minDays: single, maxDays: single };
  }
  return { minDays: 0, maxDays: 0 };
}

export function detectSpecialFlag(label) {
  const s = String(label || '').trim();
  const isSpecial =
    /(golden goal|square drive|amrit|vrishti|samriddhi|green|ind secure|platina|special|utsav|tax sav|444\s*day|400\s*day|500\s*day|555\s*day|666\s*day|680\s*day|700\s*day|1777\s*day|1204\s*day|303\s*day|35\s*month|55\s*month)/i.test(
      s
    );
  return isSpecial;
}
