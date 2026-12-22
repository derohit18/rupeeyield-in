import { runFullScrape } from './engine.js';

const targetId = process.argv[2] || null;
console.log(`\n[RupeeYield] Starting deterministic zero-AI scrape (${targetId || 'all 32 institutions'})...\n`);

const data = await runFullScrape({ targetId });

console.log(
  'ID'.padEnd(13) +
    'CAT'.padEnd(9) +
    'STATUS'.padEnd(10) +
    'HTTP'.padEnd(6) +
    'SLABS'.padEnd(7) +
    'PEAK(GEN)'.padEnd(11) +
    'PEAK(SR)'.padEnd(10) +
    'NOTE'
);
console.log('-'.repeat(100));

for (const inst of data.institutions) {
  const genPeak = Math.max(...inst.fdSlabs.map((s) => s.generalRate ?? -1));
  const srPeak = Math.max(...inst.fdSlabs.map((s) => s.seniorRate ?? -1));
  console.log(
    inst.id.padEnd(13) +
      inst.category.padEnd(9) +
      inst.scrapeMeta.status.toUpperCase().padEnd(10) +
      String(inst.scrapeMeta.sourceHttpStatus ?? '—').padEnd(6) +
      String(inst.fdSlabs.length).padEnd(7) +
      (genPeak > 0 ? `${genPeak.toFixed(2)}%` : '—').padEnd(11) +
      (srPeak > 0 ? `${srPeak.toFixed(2)}%` : '—').padEnd(10) +
      (inst.scrapeMeta.note || '').slice(0, 52)
  );
}

console.log(
  `\nDone in ${data.lastRunDurationMs}ms | Live: ${data.summary.liveCount} | Snapshot/Blocked: ${data.summary.fallbackCount} | Total Slabs: ${data.summary.totalSlabs}\n`
);
