import { parseRate, cleanText, extractEffectiveDate, getTableRows } from './tableUtils.js';
import { parseTenureDays, detectSpecialFlag } from './tenureParser.js';

/**
 * Bank-specific deterministic HTML table parsers (ZERO AI / LLM).
 * Each function receives Cheerio ($) + raw html and returns:
 * { slabs: Array, effectiveDate?: string|null, extra?: object, parserName: string }
 */

function makeSlab(tenureLabel, generalRate, seniorRate = null, extras = {}) {
  const label = cleanText(tenureLabel).replace(/\s*\*\s*$/, '');
  const { minDays, maxDays } = extras.days || parseTenureDays(label, extras.defaultUnit || 'day');
  const g = typeof generalRate === 'number' ? generalRate : parseRate(generalRate);
  const s = typeof seniorRate === 'number' ? seniorRate : parseRate(seniorRate);
  if (g === null && s === null) return null;
  if (maxDays === 0 && !/tax\s*sav/i.test(label)) return null;
  return {
    tenureLabel: label,
    minDays,
    maxDays,
    generalRate: g,
    seniorRate: s ?? g,
    superSeniorRate: extras.superSeniorRate ?? null,
    nonCallableRate: extras.nonCallableRate ?? null,
    isSpecial: extras.isSpecial ?? detectSpecialFlag(label),
  };
}

export const PARSERS = {
  sbi($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const bodyText = t0.parent().text() + ' ' + $('table').eq(1).text();
    const effectiveDate = extractEffectiveDate(bodyText);
    for (const r of getTableRows($, t0)) {
      if (r.length < 3) continue;
      if (/^tenors?$/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'sbi-html-table-v1' };
  },

  bob($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate(t0.parent().parent().text());
    for (const r of getTableRows($, t0)) {
      if (r.length < 3 || /^tenors?$/i.test(r[0])) continue;
      const superSr = r.length >= 4 ? parseRate(r[3]) : null;
      const sl = makeSlab(r[0], r[1], r[2], { superSeniorRate: superSr });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'bob-html-table-v1' };
  },

  pnb($) {
    const slabs = [];
    let effectiveDate = null;
    $('table').each((_, t) => {
      if (slabs.length > 0) return;
      const txt = cleanText($(t).text());
      if (/Domestic\/NRO/i.test(txt) && /Fixed Deposit Scheme/i.test(txt) && /7 to 14/i.test(txt)) {
        effectiveDate = extractEffectiveDate(txt);
        const rows = getTableRows($, t);
        for (const r of rows) {
          // Format: Sl.No | Period | Public | Senior | Super Senior
          if (r.length >= 5 && /^\d+$/.test(r[0])) {
            const sl = makeSlab(r[1], r[2], r[3], {
              superSeniorRate: parseRate(r[4]),
            });
            if (sl) slabs.push(sl);
          }
        }
      }
    });
    return { slabs, effectiveDate, parserName: 'pnb-html-table-v1' };
  },

  bom($) {
    const slabs = [];
    let effectiveDate = null;
    // Special schemes from Table 0 & 1
    const t1Rows = getTableRows($, $('table').eq(1));
    if (t1Rows.length >= 4) {
      effectiveDate = extractEffectiveDate(t1Rows[0].join(' '));
      const pub = parseRate(t1Rows.find((r) => /public/i.test(r[0]))?.[2]);
      const sr = parseRate(t1Rows.find((r) => /^senior/i.test(r[0]))?.[2]);
      const ssr = parseRate(t1Rows.find((r) => /super senior/i.test(r[0]))?.[2]);
      if (pub) {
        slabs.push(
          makeSlab('400 Days Special Retail TD', pub, sr ?? +(pub + 0.5).toFixed(2), {
            superSeniorRate: ssr ?? +(pub + 0.75).toFixed(2),
            isSpecial: true,
          })
        );
      }
    }
    // Green deposit from Table 0
    for (const r of getTableRows($, $('table').eq(0))) {
      if (/1777/i.test(r[0])) {
        const g = parseRate(r[1]);
        if (g) slabs.push(makeSlab(r[0], g, +(g + 0.5).toFixed(2), { isSpecial: true }));
      }
    }
    // Regular retail table (< 3 Cr) in Table 2
    for (const r of getTableRows($, $('table').eq(2))) {
      if (r.length < 2 || /^(amount|duration)/i.test(r[0])) continue;
      const g = parseRate(r[1]);
      if (g !== null) {
        const sl = makeSlab(r[0], g, +(g + 0.5).toFixed(2));
        if (sl) slabs.push(sl);
      }
    }
    return { slabs: slabs.filter(Boolean), effectiveDate, parserName: 'bom-html-table-v1' };
  },

  psb($) {
    const slabs = [];
    const t1 = $('table').eq(1);
    const effectiveDate = extractEffectiveDate(t1.parent().text());
    for (const r of getTableRows($, t1)) {
      if (r.length < 2 || /^maturity/i.test(r[0])) continue;
      const g = parseRate(r[1]);
      if (g !== null) {
        const sl = makeSlab(r[0], g, +(g + 0.5).toFixed(2));
        if (sl) slabs.push(sl);
      }
    }
    return { slabs, effectiveDate, parserName: 'psb-html-table-v1' };
  },

  hdfc($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate(t0.parent().text());
    for (const r of getTableRows($, t0)) {
      if (r.length < 3) continue;
      if (/tenure|interest rate/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'hdfc-html-table-v1' };
  },

  icici($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate(t0.parent().text());
    for (const r of getTableRows($, t0)) {
      // Columns: [Callable Gen, Callable Sr, Tenure, Non-Callable Gen, Non-Callable Sr]
      if (r.length < 5) continue;
      if (/with premature|general citizen/i.test(r[0])) continue;
      const sl = makeSlab(r[2], r[0], r[1], {
        nonCallableRate: parseRate(r[3]),
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'icici-html-table-v1' };
  },

  idfc($) {
    const slabs = [];
    let effectiveDate = null;
    const t0 = $('table').eq(0);
    for (const r of getTableRows($, t0)) {
      if (!effectiveDate) {
        const d = extractEffectiveDate(r.join(' '));
        if (d) effectiveDate = d;
      }
      if (r.length < 3 || /^(tenure|general|interest|note)/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'idfc-html-table-v1' };
  },

  indusind($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate($('body').text().slice(0, 6000));
    for (const r of getTableRows($, t0)) {
      if (r.length < 3 || /^tenure$/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'indusind-html-table-v1' };
  },

  idbi($) {
    const slabs = [];
    let effectiveDate = null;
    const t7 = $('table').eq(7);
    effectiveDate = extractEffectiveDate(t7.text());
    const t8 = $('table').eq(8);
    for (const r of getTableRows($, t8)) {
      if (r.length < 3 || /^(maturity|interest)/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'idbi-html-table-v1' };
  },

  rbl($) {
    const slabs = [];
    const t1 = $('table').eq(1);
    const effectiveDate = extractEffectiveDate(t1.parent().text());
    for (const r of getTableRows($, t1)) {
      // Columns: [Period, Gen Rate, Gen EAY, Sr Rate, Sr EAY, Super Sr Rate?, ...]
      if (r.length < 4 || /^(period|deposits|general)/i.test(r[0])) continue;
      const superSr = r.length >= 6 ? parseRate(r[5]) : null;
      const sl = makeSlab(r[0], r[1], r[3], { superSeniorRate: superSr });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'rbl-html-table-v1' };
  },

  bandhan($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate($('body').text().slice(0, 8000));
    for (const r of getTableRows($, t0)) {
      if (r.length < 3 || /^maturity/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[2]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'bandhan-html-table-v1' };
  },

  ujjivan($) {
    const slabs = [];
    const t1 = $('table').eq(1);
    const platinaRows = getTableRows($, $('table').eq(0));
    const platinaMap = new Map();
    for (const pr of platinaRows) {
      if (pr.length >= 2 && !/^tenure/i.test(pr[0])) {
        const rate = parseRate(pr[1]);
        if (rate) platinaMap.set(pr[0].toLowerCase().replace(/\s+/g, ''), rate);
      }
    }
    let srPremium = 0.50;
    for (const r of getTableRows($, t1)) {
      if (/additional.*senior/i.test(r[0])) {
        const p = parseRate(r[1]);
        if (p) srPremium = p;
        continue;
      }
      if (r.length < 2 || /^tenure/i.test(r[0])) continue;
      const g = parseRate(r[1]);
      if (g === null) continue;
      const key = r[0].toLowerCase().replace(/\s+/g, '');
      const nonCallable = platinaMap.get(key) ?? null;
      const sl = makeSlab(r[0], g, +(g + srPremium).toFixed(2), {
        nonCallableRate: nonCallable,
        isSpecial: g >= 8.0 || detectSpecialFlag(r[0]),
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate: null, parserName: 'ujjivan-html-table-v1' };
  },

  bajaj($) {
    const slabs = [];
    const genRows = getTableRows($, $('table').eq(0));
    const srRows = getTableRows($, $('table').eq(1));
    const srMap = new Map();
    for (const r of srRows) {
      if (r.length >= 2 && /^\d/.test(r[0])) {
        const key = r[0].replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, '');
        srMap.set(key, parseRate(r[1]));
      }
    }
    for (const r of genRows) {
      if (r.length < 2 || !/^\d/.test(r[0])) continue;
      const key = r[0].replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, '');
      const g = parseRate(r[1]);
      const s = srMap.get(key) ?? (g ? +(g + 0.40).toFixed(2) : null);
      const sl = makeSlab(`${r[0]} Months`, g, s, {
        defaultUnit: 'month',
        isSpecial: g >= 8.0,
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate: null, parserName: 'bajaj-html-table-v1' };
  },

  sundaram($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const effectiveDate = extractEffectiveDate($('body').text().slice(0, 8000));
    for (const r of getTableRows($, t0)) {
      // Columns: [Tenor in Months, Sr Annual, Sr Monthly, Sr Quarterly, Others Annual, ...]
      if (r.length < 5 || !/^\d+$/.test(r[0])) continue;
      const sr = parseRate(r[1]);
      const g = parseRate(r[4]);
      const sl = makeSlab(`${r[0]} Months`, g, sr, {
        defaultUnit: 'month',
        isSpecial: Number(r[0]) === 36,
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'sundaram-html-table-v1' };
  },

  mahindra($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    const seen = new Set();
    for (const r of getTableRows($, t0)) {
      if (r.length < 4 || !/^\d+$/.test(r[0])) continue;
      const months = r[0];
      if (seen.has(months)) continue;
      const g = parseRate(r[3]);
      if (g === null) continue;
      seen.add(months);
      const sl = makeSlab(`${months} Months`, g, +(g + 0.25).toFixed(2), {
        defaultUnit: 'month',
        isSpecial: g >= 8.0,
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate: null, parserName: 'mahindra-html-table-v1' };
  },

  axis($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    for (const r of getTableRows($, t0)) {
      if (r.length < 4 || /^(domestic|maturity|less than)/i.test(r[0])) continue;
      const sl = makeSlab(r[0], r[1], r[3]);
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate: null, parserName: 'axis-html-table-v1' };
  },

  equitas($, html) {
    const slabs = [];
    const m = String(html || '').match(/"feesAndCommissionsSpecification":"([^"]+)"/);
    if (m) {
      const text = m[1].replace(/\\n/g, '\n');
      const bonusMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*p\.a\.\s*extra\s*for\s*Senior/i);
      const srBonus = bonusMatch ? parseFloat(bonusMatch[1]) : 0.5;
      for (const line of text.split('\n')) {
        const clean = line.trim();
        if (!clean || /^FD Interest/i.test(clean)) continue;
        const lm = clean.match(/^(.+?)\s*-\s*(\d{1,2}\.\d{1,2})\s*%$/);
        if (!lm) continue;
        const label = lm[1].trim();
        const g = parseFloat(lm[2]);
        const sl = makeSlab(label, g, +(g + srBonus).toFixed(2), {
          isSpecial: /888|maxima|444|777/i.test(label) || g >= 7.8,
        });
        if (sl) slabs.push(sl);
      }
    }
    return { slabs, effectiveDate: null, parserName: 'equitas-jsonld-v1' };
  },

  lichfl($, html) {
    const slabs = [];
    // Next.js RSC stream contains escaped HTML tables for Cumulative & Non-Cumulative deposits
    const unescaped = String(html || '')
      .replace(/\\\\u003c/g, '<')
      .replace(/\\\\u003e/g, '>')
      .replace(/\\u003c/g, '<')
      .replace(/\\u003e/g, '>')
      .replace(/\\"/g, '"')
      .replace(/\\n/g, ' ');
    const re = /<tr>\s*<td>([^<]+)<\/td>\s*<td>(\d{1,2}\.\d{1,2}%)<\/td>\s*<td>(\d{1,2}\.\d{1,2}%)<\/td>\s*<\/tr>/gi;
    const seen = new Set();
    let match;
    while ((match = re.exec(unescaped)) !== null) {
      const label = cleanText(match[1].replace(/<[^>]+>/g, ''));
      if (seen.has(label) || slabs.length >= 6) continue;
      const g = parseRate(match[2]);
      if (g === null) continue;
      seen.add(label);
      const sl = makeSlab(label, g, +(g + 0.25).toFixed(2), {
        isSpecial: g >= 7.9,
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate: null, parserName: 'lichfl-rsc-table-v1' };
  },

  suryoday($) {
    const slabs = [];
    const t0 = $('table').eq(0);
    for (const r of getTableRows($, t0)) {
      if (r.length < 3) continue;
      if (/^domestic fixed deposit/i.test(r[0])) {
        const g = parseRate(r[1]);
        const s = parseRate(r[2]);
        if (g) {
          slabs.push(
            makeSlab('Peak Domestic FD (Live Headline)', g, s ?? +(g + 0.25).toFixed(2), {
              days: { minDays: 731, maxDays: 1095 },
              isSpecial: true,
            })
          );
        }
      } else if (/^tax saver/i.test(r[0])) {
        const g = parseRate(r[1]);
        const s = parseRate(r[2]);
        if (g) {
          slabs.push(
            makeSlab('Tax Saver Fixed Deposit (5 Years)', g, s ?? +(g + 0.25).toFixed(2), {
              days: { minDays: 1825, maxDays: 1825 },
              isSpecial: true,
            })
          );
        }
      }
    }
    return { slabs: slabs.filter(Boolean), effectiveDate: null, parserName: 'suryoday-html-table-v1' };
  },

  ucobank($) {
    const slabs = [];
    // T1 holds Domestic Term Deposits (< Rs.3 Crore) for General Customers
    const t1 = $('table').eq(1);
    const bodyText = $('body').text().replace(/\s+/g, ' ');
    // Grab FD-specific effective date near Table 1 (falls back to first w.e.f. on page after savings date)
    const fdHeaderMatch = bodyText.match(/Domestic\s+Term\s+Deposits[^.]{0,120}?w\.e\.f\.?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i);
    const allDates = bodyText.match(/w\.e\.f\.?\s*\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/gi) || [];
    const effectiveDate = fdHeaderMatch
      ? extractEffectiveDate(fdHeaderMatch[0])
      : allDates[1]
        ? extractEffectiveDate(allDates[1])
        : extractEffectiveDate(bodyText.slice(0, 6000));

    // Official T2 additional senior citizen interest: +0.25% up to 1Y, +0.50% above 1Y
    let srUpTo1Y = 0.25;
    let srAbove1Y = 0.50;
    for (const r of getTableRows($, $('table').eq(2))) {
      if (/^senior\s+citizen$/i.test(r[0]) && r.length >= 3) {
        srUpTo1Y = parseRate(r[1]) ?? srUpTo1Y;
        srAbove1Y = parseRate(r[2]) ?? srAbove1Y;
      }
    }

    for (const r of getTableRows($, t1)) {
      if (r.length < 2) continue;
      if (/^(maturity|rate\s*%)/i.test(r[0])) continue;
      const g = parseRate(r[1]);
      if (g === null) continue;
      const label = cleanText(r[0]);
      // Fix 'Above 1 year-443 days' and 'Above 2 years - 999 days' / 'Above 5 years - 1999 days' cleanly
      let customDays = null;
      if (/^above\s+1\s+year[-\s]+443\s+days$/i.test(label)) customDays = { minDays: 366, maxDays: 443 };
      else if (/^444\s+days$/i.test(label)) customDays = { minDays: 444, maxDays: 444 };
      else if (/^535\s+days$/i.test(label)) customDays = { minDays: 535, maxDays: 535 };
      else if (/^above\s+2\s+years\s*[–-]\s*999\s+days$/i.test(label)) customDays = { minDays: 731, maxDays: 999 };
      else if (/^1000\s+days/i.test(label)) customDays = { minDays: 1000, maxDays: 1000 };
      else if (/^above\s+5\s+years\s*[–-]\s*1999\s+days$/i.test(label)) customDays = { minDays: 1826, maxDays: 1999 };
      else if (/^2000\s+days/i.test(label)) customDays = { minDays: 2000, maxDays: 2000 };
      else if (/^3000\s+days/i.test(label)) customDays = { minDays: 3000, maxDays: 3000 };
      else if (/^above\s+3000\s+days$/i.test(label)) customDays = { minDays: 3001, maxDays: 3650 };

      const parsedDays = customDays || parseTenureDays(label);
      const bonus = parsedDays.maxDays <= 365 ? srUpTo1Y : srAbove1Y;
      const isSpecial = /(444|535|green\s+deposit)/i.test(label);
      const sl = makeSlab(label, g, +(g + bonus).toFixed(2), {
        days: parsedDays,
        isSpecial,
      });
      if (sl) slabs.push(sl);
    }
    return { slabs, effectiveDate, parserName: 'uco-html-table-v1' };
  },
};
