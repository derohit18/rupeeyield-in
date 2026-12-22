import { parseRate, cleanText, getTableRows } from './tableUtils.js';
import { parseTenureDays, detectSpecialFlag } from './tenureParser.js';

/**
 * Reliable secondary-source deterministic parsers (ZERO AI / LLM).
 * Used ONLY when a bank's official website blocks automated HTTP requests
 * (403/406), times out, lacks an intermediate TLS CA, or is a JS-only SPA.
 * Always marked honestly as status: 'live-secondary' with exact source URL.
 */

function makeSlab(tenureLabel, generalRate, seniorRate = null, extras = {}) {
  const label = cleanText(tenureLabel).replace(/\s*\*\s*$/, '');
  const { minDays, maxDays } = extras.days || parseTenureDays(label, extras.defaultUnit || 'day');
  const g = typeof generalRate === 'number' ? generalRate : parseRate(generalRate);
  const s = typeof seniorRate === 'number' ? seniorRate : parseRate(seniorRate);
  if (g === null && s === null) return null;
  if (maxDays === 0 && !/(tax|scss|ppf|ssy|nsc|kvp|mis|rd|savings)/i.test(label)) return null;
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

function parseGenericBankBazaarTable($, srBonus = 0.5, tableIdx = 0) {
  const slabs = [];
  const t = $('table').eq(tableIdx);
  for (const r of getTableRows($, t)) {
    if (r.length < 2) continue;
    if (/^(tenure|maturity|period|deposit)/i.test(r[0])) continue;
    const g = parseRate(r[1]);
    if (g === null) continue;
    const s = r.length >= 3 ? parseRate(r[2]) ?? +(g + srBonus).toFixed(2) : +(g + srBonus).toFixed(2);
    const sl = makeSlab(r[0], g, s);
    if (sl) slabs.push(sl);
  }
  return slabs;
}

function parsePaisabazaarHighlights($, srBonus = 0.5, tableMatcher = null) {
  const slabs = [];
  $('table').each((_, t) => {
    if (slabs.length > 0) return;
    const txt = cleanText($(t).text());
    if (tableMatcher && !tableMatcher(txt)) return;
    const rows = getTableRows($, t);
    if (!/highest slab/i.test(txt)) return;
    for (const r of rows) {
      if (r.length < 2) continue;
      if (/highest slab/i.test(r[0])) continue;
      if (/^for\s+/i.test(r[0])) {
        const label = r[0].replace(/^for\s+/i, '').trim();
        const g = parseRate(r[1]);
        if (g !== null) {
          const sl = makeSlab(label, g, +(g + srBonus).toFixed(2), {
            isSpecial: /3\s*years?|5\s*years?/i.test(label) && g >= 7.7,
          });
          if (sl) slabs.push(sl);
        }
      }
    }
  });
  return slabs;
}

function parseRateScanBankTable($, { parserName, specialRe = /(333|444|555|680|777|amrit|sapta|green|tax\s*sav)/i }) {
  const slabs = [];
  const nonCallableByTenure = new Map();
  const t0 = $('table').eq(0);
  let effectiveDate = null;

  const headerText = cleanText(t0.find('tr').eq(0).text());
  const hasSuperSr = /super\s*sr/i.test(headerText);
  const idxApplies = hasSuperSr ? 4 : 3;
  const idxEff = hasSuperSr ? 5 : 4;
  const rows = t0.find('tr').toArray().slice(1);

  // Pass 1: collect non-callable / Uttam rates keyed by normalized tenure
  for (const tr of rows) {
    const tds = $(tr).find('td');
    if (tds.length <= idxApplies) continue;
    const isNc = tds.eq(0).find('.dep-nc').length > 0;
    const schemeName = cleanText(tds.eq(0).find('.bank-short').text());
    const appliesTo = cleanText(tds.eq(idxApplies).text());
    const isUttam = /uttam/i.test(schemeName);
    if (!isNc && !isUttam) continue;
    if (!/(below\s*₹?\s*3\s*crore|₹?\s*1,00,01,000|above\s*₹?\s*1\s*crore|₹?\s*1\s*crore\s*and\s*above)/i.test(appliesTo)) continue;
    const tenureRaw = cleanText(tds.eq(0).find('.tnr').text());
    const gNc = parseRate(tds.eq(1).text());
    if (tenureRaw && gNc !== null) {
      nonCallableByTenure.set(tenureRaw.toLowerCase(), gNc);
    }
  }

  // Pass 2: collect retail callable slabs (< ₹3 crore or Any amount, excluding ₹1 Cr+ non-callable tiers)
  for (const tr of rows) {
    const tds = $(tr).find('td');
    if (tds.length <= idxEff) continue;
    const isNc = tds.eq(0).find('.dep-nc').length > 0;
    const schemeName = cleanText(tds.eq(0).find('.bank-short').text());
    if (isNc || /uttam/i.test(schemeName)) continue;

    const appliesTo = cleanText(tds.eq(idxApplies).text());
    if (!/(below\s*₹?\s*3\s*crore|any\s+amount)/i.test(appliesTo)) continue;
    if (/(above\s*₹?\s*1\s*crore|₹?\s*1,00,01,000)/i.test(appliesTo)) continue;

    const tenureRaw = cleanText(tds.eq(0).find('.tnr').text());
    const g = parseRate(tds.eq(1).text());
    const s = parseRate(tds.eq(2).text());
    const ssr = hasSuperSr ? parseRate(tds.eq(3).text()) : null;
    if (!tenureRaw || g === null) continue;

    const effText = cleanText(tds.eq(idxEff).text());
    const dateMatch = effText.match(/(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/);
    if (dateMatch && !effectiveDate) effectiveDate = dateMatch[1];

    const label =
      schemeName && !tenureRaw.toLowerCase().includes(schemeName.toLowerCase().slice(0, 10))
        ? `${schemeName} (${tenureRaw})`
        : tenureRaw;
    const isExclusion = /\bexcept\b|\babove\s+3000\s+days\b/i.test(label);
    const isSpecial = !isExclusion && specialRe.test(label);
    const ncRate = nonCallableByTenure.get(tenureRaw.toLowerCase()) ?? null;
    const sl = makeSlab(label, g, s ?? +(g + 0.5).toFixed(2), {
      superSeniorRate: ssr,
      isSpecial,
      nonCallableRate: ncRate,
      days: parseTenureDays(tenureRaw),
    });
    if (sl) slabs.push(sl);
  }

  return { slabs, effectiveDate, parserName };
}

export const SECONDARY_SOURCES = {
  sbi: {
    url: 'https://ratescan.in/bank/sbi/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, { parserName: 'ratescan-sbi-v1' });
    },
  },
  pnb: {
    url: 'https://ratescan.in/bank/pnb/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, { parserName: 'ratescan-pnb-v1' });
    },
  },
  bob: {
    url: 'https://ratescan.in/bank/bob/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, {
        parserName: 'ratescan-bob-v1',
        specialRe: /(333|444|555|680|777|golden|square|tiranga|green|tax\s*sav)/i,
      });
    },
  },
  bom: {
    url: 'https://www.bankbazaar.com/fixed-deposit/bank-of-maharashtra-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      const slabs = [];
      // T0: Regular retail FD slabs (no Sr column -> official +0.50% senior bonus)
      for (const r of getTableRows($, $('table').eq(0))) {
        if (r.length < 2 || /^(period|tenure|deposit)/i.test(r[0])) continue;
        const g = parseRate(r[1]);
        if (g === null) continue;
        const cleanLabel = cleanText(r[0]).replace(/Above(?=\d)/i, 'Above ');
        const sl = makeSlab(cleanLabel, g, +(g + 0.5).toFixed(2));
        if (sl) slabs.push(sl);
      }
      // T1: Special schemes (400 Days, 1777 days Green Deposit — note rates may omit '%')
      for (const r of getTableRows($, $('table').eq(1))) {
        if (r.length < 2 || /^(period|tenure|deposit)/i.test(r[0])) continue;
        const rawRate = String(r[1] || '').includes('%') ? r[1] : `${cleanText(r[1])}%`;
        const g = parseRate(rawRate);
        if (g === null) continue;
        const label = cleanText(r[0]);
        const is400 = /400/i.test(label);
        const sl = makeSlab(label, g, +(g + 0.5).toFixed(2), {
          superSeniorRate: is400 ? +(g + 0.75).toFixed(2) : null,
          isSpecial: true,
        });
        if (sl) slabs.push(sl);
      }
      return { slabs, parserName: 'bankbazaar-bom-v1' };
    },
  },
  psb: {
    url: 'https://ratescan.in/bank/psb/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, {
        parserName: 'ratescan-psb-v1',
        specialRe: /(333|400|444|555|666|777|999|dhan|green|tax\s*sav)/i,
      });
    },
  },
  ucobank: {
    url: 'https://ratescan.in/bank/uco/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, {
        parserName: 'ratescan-uco-v1',
        specialRe: /(333|444|535|555|1000|2000|3000|green|tax\s*sav)/i,
      });
    },
  },
  union: {
    url: 'https://www.bankbazaar.com/fixed-deposit/union-bank-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      return {
        slabs: parseGenericBankBazaarTable($, 0.5, 0),
        parserName: 'bankbazaar-union-v1',
      };
    },
  },
  indianbank: {
    url: 'https://www.bankbazaar.com/fixed-deposit/indian-bank-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      return {
        slabs: parseGenericBankBazaarTable($, 0.5, 0),
        parserName: 'bankbazaar-indianbank-v1',
      };
    },
  },
  canara: {
    url: 'https://www.bankbazaar.com/fixed-deposit/canara-bank-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      return {
        slabs: parseGenericBankBazaarTable($, 0.5, 0),
        parserName: 'bankbazaar-canara-v1',
      };
    },
  },
  iob: {
    url: 'https://www.bankbazaar.com/fixed-deposit/iob-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      return {
        slabs: parseGenericBankBazaarTable($, 0.5, 0),
        parserName: 'bankbazaar-iob-v1',
      };
    },
  },
  au: {
    url: 'https://www.bankbazaar.com/fixed-deposit/au-small-finance-bank-fixed-deposit-rate.html',
    label: 'BankBazaar',
    parse($) {
      return {
        slabs: parseGenericBankBazaarTable($, 0.5, 0),
        parserName: 'bankbazaar-au-v1',
      };
    },
  },
  boi: {
    url: 'https://www.paisabazaar.com/fixed-deposit/bank-of-india-fd-rates/',
    label: 'Paisabazaar',
    parse($) {
      const slabs = [];
      const t1 = $('table').eq(1);
      for (const r of getTableRows($, t1)) {
        if (r.length < 3 || /^(tenure|regular|interest)/i.test(r[0])) continue;
        const g = parseRate(r[1]);
        const s = parseRate(r[2]);
        const ssr = r.length >= 4 ? parseRate(r[3]) : null;
        if (g === null) continue;
        const sl = makeSlab(r[0], g, s ?? +(g + 0.5).toFixed(2), { superSeniorRate: ssr });
        if (sl) slabs.push(sl);
      }
      return { slabs, parserName: 'paisabazaar-boi-v1' };
    },
  },
  kotak: {
    url: 'https://www.paisabazaar.com/fixed-deposit/kotak-mahindra-bank-fd-rates/',
    label: 'Paisabazaar',
    parse($) {
      const slabs = parsePaisabazaarHighlights($, 0.5, (txt) => /highest slab/i.test(txt));
      return { slabs, parserName: 'paisabazaar-kotak-v1' };
    },
  },
  shriram: {
    url: 'https://www.paisabazaar.com/fixed-deposit/corporate-fixed-deposit/',
    label: 'Paisabazaar',
    parse($) {
      // Shriram Finance is Table 1 (verify by checking 8.25% & 36 to 60 months)
      const slabs = parsePaisabazaarHighlights(
        $,
        0.5,
        (txt) => /8\.25%/i.test(txt) && /36\s*to\s*60\s*months/i.test(txt)
      );
      return { slabs, parserName: 'paisabazaar-shriram-v1' };
    },
  },
  pnbhousing: {
    url: 'https://www.paisabazaar.com/fixed-deposit/corporate-fixed-deposit/',
    label: 'Paisabazaar',
    parse($) {
      // PNB Housing is the table with 7.70% (for 60 months)
      const slabs = parsePaisabazaarHighlights(
        $,
        0.25,
        (txt) => /7\.70%/i.test(txt) && /60\s*months/i.test(txt)
      );
      return { slabs, parserName: 'paisabazaar-pnbhfc-v1' };
    },
  },
  indiapost: {
    url: 'https://ratescan.in/post-office-savings-schemes/',
    label: 'RateScan.in',
    parse($) {
      const slabs = [];
      const t0 = $('table').eq(0);
      for (const r of getTableRows($, t0)) {
        if (r.length < 3 || /^scheme$/i.test(r[0])) continue;
        // Clean trailing audience description attached to scheme title
        const rawScheme = r[0]
          .replace(/(Age\s+60\+|Girl\s+child|Any\s+resident\s+Indian).*/i, '')
          .trim();
        const rate = parseRate(r[1]);
        const tenure = r[2];
        if (rate === null) continue;
        const isScss = /SCSS|Senior Citizen/i.test(rawScheme);
        const isSavings = /Post Office Savings$/i.test(rawScheme);
        if (isSavings) continue;
        const label = `${rawScheme} (${tenure})`;
        const sl = makeSlab(
          label,
          isScss ? null : rate,
          rate,
          {
            isSpecial: /(SCSS|SSY|NSC|KVP|PPF|5\s*Years)/i.test(label),
            days: isScss
              ? { minDays: 1825, maxDays: 1825 }
              : /SSY|Sukanya/i.test(rawScheme)
                ? { minDays: 7665, maxDays: 7665 }
                : /KVP|Kisan/i.test(rawScheme)
                  ? { minDays: 3498, maxDays: 3498 }
                  : /PPF/i.test(rawScheme)
                    ? { minDays: 5475, maxDays: 5475 }
                    : parseTenureDays(tenure),
          }
        );
        if (sl) slabs.push(sl);
      }
      return { slabs, parserName: 'ratescan-indiapost-v1' };
    },
  },
  centralbank: {
    url: 'https://ratescan.in/bank/central/fixed-deposit-interest-rates/',
    label: 'RateScan.in',
    parse($) {
      return parseRateScanBankTable($, { parserName: 'ratescan-centralbank-v1' });
    },
  },
};
