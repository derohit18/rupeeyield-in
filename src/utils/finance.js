// Pure deterministic Indian FD / RD / Post-Tax return calculation utilities

export const TENURE_BUCKETS = [
  { id: 'best', label: 'Best Overall', shortLabel: 'Best', minDays: 0, maxDays: 99999 },
  { id: 'short', label: '7–90 Days', shortLabel: '≤ 90d', minDays: 1, maxDays: 90 },
  { id: '6m', label: '6 Months', shortLabel: '6m', targetDays: 182 },
  { id: '1y', label: '1 Year', shortLabel: '1Y', targetDays: 365 },
  { id: 'special', label: '400–555 Days', shortLabel: 'Special', minDays: 380, maxDays: 720, preferSpecial: true },
  { id: '2y', label: '2 Years', shortLabel: '2Y', targetDays: 730 },
  { id: '3y', label: '3 Years', shortLabel: '3Y', targetDays: 1095 },
  { id: '5y', label: '5Y Tax Saver', shortLabel: '5Y', targetDays: 1825 },
  { id: '10y', label: '5–10 Years', shortLabel: '5–10Y', minDays: 1826, maxDays: 3700 },
];

export const CATEGORIES = [
  { id: 'ALL', label: 'All Institutions' },
  { id: 'PSU', label: 'PSU Banks' },
  { id: 'Private', label: 'Private Banks' },
  { id: 'SFB', label: 'Small Finance' },
  { id: 'NBFC', label: 'NBFC & HFC' },
  { id: 'Govt', label: 'Post Office' },
];

export function getRateForTier(slab, tier) {
  if (!slab) return null;
  if (tier === 'superSenior') {
    return slab.superSeniorRate ?? slab.seniorRate ?? slab.generalRate ?? null;
  }
  if (tier === 'senior') {
    return slab.seniorRate ?? slab.generalRate ?? null;
  }
  return slab.generalRate ?? null;
}

export function getMatchedFdSlab(institution, bucketId, tier) {
  const slabs = institution?.fdSlabs || [];
  if (!slabs.length) return null;

  const bucket = TENURE_BUCKETS.find((b) => b.id === bucketId) || TENURE_BUCKETS[0];

  if (bucket.id === 'best') {
    let best = slabs[0];
    let bestRate = getRateForTier(best, tier) ?? -1;
    for (const s of slabs) {
      const r = getRateForTier(s, tier) ?? -1;
      if (r > bestRate) {
        best = s;
        bestRate = r;
      }
    }
    return best;
  }

  if (bucket.targetDays) {
    const exact = slabs.filter((s) => s.minDays <= bucket.targetDays && s.maxDays >= bucket.targetDays);
    if (exact.length > 0) {
      return exact.reduce((a, b) =>
        (getRateForTier(a, tier) ?? -1) >= (getRateForTier(b, tier) ?? -1) ? a : b
      );
    }
    // Nearest slab fallback
    let nearest = slabs[0];
    let minDist = Infinity;
    for (const s of slabs) {
      const mid = (s.minDays + s.maxDays) / 2;
      const d = Math.abs(mid - bucket.targetDays);
      if (d < minDist) {
        minDist = d;
        nearest = s;
      }
    }
    return nearest;
  }

  const inRange = slabs.filter(
    (s) => s.maxDays >= bucket.minDays && s.minDays <= bucket.maxDays
  );
  if (inRange.length === 0) return null;
  if (bucket.preferSpecial) {
    const specials = inRange.filter((s) => s.isSpecial);
    if (specials.length > 0) {
      return specials.reduce((a, b) =>
        (getRateForTier(a, tier) ?? -1) >= (getRateForTier(b, tier) ?? -1) ? a : b
      );
    }
  }
  return inRange.reduce((a, b) =>
    (getRateForTier(a, tier) ?? -1) >= (getRateForTier(b, tier) ?? -1) ? a : b
  );
}

/**
 * Indian FD Calculator — supports Cumulative (quarterly compounding),
 * Non-cumulative Monthly (discounted), Quarterly, and Yearly payouts.
 */
export function calculateFD({ principal, annualRate, tenureMonths, payout = 'cumulative', taxSlab = 0 }) {
  const P = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(annualRate) || 0) / 100;
  const years = Math.max(0, Number(tenureMonths) || 0) / 12;

  let maturityAmount = P;
  let grossInterest = 0;
  let periodicPayout = 0;

  if (payout === 'cumulative') {
    // Standard Indian bank compounding = quarterly (n = 4)
    maturityAmount = P * Math.pow(1 + r / 4, 4 * years);
    grossInterest = maturityAmount - P;
  } else if (payout === 'quarterly') {
    periodicPayout = (P * r) / 4;
    grossInterest = P * r * years;
    maturityAmount = P + grossInterest;
  } else if (payout === 'monthly') {
    // Standard Indian bank monthly discounted rate approximation from quarterly rate
    const monthlyRate = Math.pow(1 + r / 4, 1 / 3) - 1;
    periodicPayout = P * monthlyRate;
    grossInterest = periodicPayout * tenureMonths;
    maturityAmount = P + grossInterest;
  } else if (payout === 'yearly') {
    const ear = Math.pow(1 + r / 4, 4) - 1;
    periodicPayout = P * ear;
    grossInterest = periodicPayout * years;
    maturityAmount = P + grossInterest;
  }

  const taxAmount = grossInterest * (Math.max(0, Number(taxSlab) || 0) / 100);
  const netInterest = grossInterest - taxAmount;
  const netMaturity = P + netInterest;
  const effectivePostTaxYield =
    P > 0 && years > 0 ? (Math.pow(netMaturity / P, 1 / years) - 1) * 100 : 0;
  const annualYield = (Math.pow(1 + r / 4, 4) - 1) * 100;

  return {
    principal: P,
    grossInterest,
    taxAmount,
    netInterest,
    maturityAmount,
    netMaturity,
    periodicPayout,
    annualYield,
    effectivePostTaxYield,
  };
}

/**
 * Indian RD Calculator — quarterly compounding standard used by PSU/Private banks.
 */
export function calculateRD({ monthlyDeposit, annualRate, tenureMonths, taxSlab = 0 }) {
  const R = Math.max(0, Number(monthlyDeposit) || 0);
  const r = Math.max(0, Number(annualRate) || 0) / 100;
  const n = Math.max(1, Math.round(Number(tenureMonths) || 12));

  // Each monthly installment compounds quarterly for its remaining duration
  let maturityAmount = 0;
  for (let i = 0; i < n; i++) {
    const monthsRemaining = n - i;
    const quarters = monthsRemaining / 3;
    maturityAmount += R * Math.pow(1 + r / 4, quarters);
  }
  const totalDeposited = R * n;
  const grossInterest = maturityAmount - totalDeposited;
  const taxAmount = grossInterest * (Math.max(0, Number(taxSlab) || 0) / 100);
  const netInterest = grossInterest - taxAmount;

  return {
    totalDeposited,
    grossInterest,
    taxAmount,
    netInterest,
    maturityAmount,
    netMaturity: totalDeposited + netInterest,
  };
}

export function formatINR(amount, maxDecimals = 0) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: maxDecimals,
  }).format(Number(amount) || 0);
}

export function formatRate(rate) {
  if (rate === null || rate === undefined || Number.isNaN(Number(rate))) return '—';
  return `${Number(rate).toFixed(2)}%`;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBnDigits(n) {
  return String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function formatRelativeTime(iso, isBn = false) {
  if (!iso) return isBn ? 'কখনো নয়' : 'Never';
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return isBn ? 'এইমাত্র' : 'Just now';
  if (min < 60) return isBn ? `${toBnDigits(min)} মিনিট আগে` : `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return isBn ? `${toBnDigits(hrs)} ঘণ্টা আগে` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isBn ? `${toBnDigits(days)} দিন আগে` : `${days}d ago`;
}

export function downloadRatesCsv(institutions = []) {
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
  for (const inst of institutions) {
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
          esc(inst.scrapeMeta?.status || 'snapshot'),
          esc(inst.officialUrl),
        ].join(',')
      );
    }
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rupeeyield-rates-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
