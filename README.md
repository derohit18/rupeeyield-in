# RupeeYield IN (বাংলা / EN)

A zero-AI Indian deposit rate tracker comparing FD, RD, savings, and special-tenure offerings across **32 major Indian institutions**:
- **12 PSU Banks** (all Indian public sector banks: SBI, BoB, PNB, BoM, P&SB, Union Bank, Indian Bank, BOI, Canara, IOB, Central Bank of India, UCO Bank)
- **9 Private Sector Banks**
- **4 Small Finance Banks**
- **6 NBFCs & HFCs**
- **India Post Small Savings**

Default view: **Bengali (বাংলা)** business-newspaper style, **Govt. (PSU) Banks**, **Fixed Deposits (FD)**, with an `EN` / `বাংলা` toggle and light/dark theme.

## How It Stays Updated (Zero AI)
- Every rate is parsed deterministically using native `fetch()` + `cheerio` HTML table parsers + regex tenure normalization + SHA-256 hashing (**no LLM/AI calls**).
- Official websites are always tried first; when a bank blocks datacenter requests, times out, or renders purely via JS/SPA, reliable secondary sources (`BankBazaar`, `Paisabazaar`, `RateScan.in`) or verified snapshots are used and clearly labeled.

## Hosting on GitHub Pages (Free)
This repo includes [`.github/workflows/pages.yml`](.github/workflows/pages.yml):
1. Open **Settings → Pages** in this GitHub repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. The workflow runs automatically on every push to `main`, daily at **6:00 AM IST** (`30 0 * * *` UTC), and manually anytime via **Actions → Scrape & Deploy to GitHub Pages → Run workflow**.

## Running Locally (Live Express Mode)
```bash
npm install
npm run scrape   # Fetch fresh rates from all 32 sources
npm run build    # Build React frontend into dist/
npm start        # Serve UI + API on http://localhost:3001 (auto-refreshes every 24h & on open)
```

To test the static GitHub Pages build locally:
```bash
npm run build:pages
npx vite preview
```

## Disclaimer
This site is intended solely for a quick glance at popular deposit schemes. Always verify final interest rates, compounding frequency, and terms on the official website of the respective bank or institution before investing.
