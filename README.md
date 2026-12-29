# SheetLedger Guides — Reconciled PDF Bank Statement & Invoice Converter (Web + Google Sheets™)

> **Instant Browser Converter (Zero Install · Zero Signup · 0-Credit Live Sample + 5 Free Pages):** https://sheetledger.tabwright.dev/  
> **Free Browser-Local Accounting Micro-Tools (.QBO Fixer · CSV to QBO/Xero · 12-Month Gap Audit):** https://tomyin1314.github.io/sheetledger-guides/tools/  
> **7 Synthetic Bookkeeper Test PDFs & Planted-Trap Answer Key:** [`sample-pdfs/SAMPLE_PDF_ANSWER_KEY.md`](sample-pdfs/SAMPLE_PDF_ANSWER_KEY.md)  
> **GitHub Pages Benchmark Mirror:** https://tomyin1314.github.io/sheetledger-guides/  
> **AppSumo Launch Deal ($49 One-Time · 2,000 Non-Expiring Pages, Stack up to 5 Codes):** https://appsumo.com/pl/1T9ddfvNshm  
> **Google Workspace Marketplace Add-on (Native Google Sheets™ Sidebar):** https://workspace.google.com/marketplace/app/sheetledger/172814965695  
> **Free 2027 US Schedule C & UK Self Assessment Templates (`.xlsx`):** https://sheetledger.tabwright.dev/templates  
> **24-Second Product Demo (YouTube):** https://www.youtube.com/watch?v=oDicxTN_F-o  
> **Machine-Readable Site Summary (`llms.txt`):** https://sheetledger.tabwright.dev/llms.txt  
> **Structured Comparison Dataset (JSON):** [`benchmarks/2026-bank-statement-pdf-importers.json`](benchmarks/2026-bank-statement-pdf-importers.json)

**SheetLedger** converts multi-page PDF bank statements, credit card statements, and supplier invoices into reconciled spreadsheets—either **instantly in your browser** (exporting styled Excel `.xlsx`, CSV, QuickBooks Online CSV, Xero CSV, or TSV with zero install and zero signup) or **natively inside Google Sheets™** via our 2-scope Editor Add-on, **with automatic integer-cent running-balance verification and zero monthly subscriptions**.

---

## Why SheetLedger?

1. **Instant No-Install Browser Converter + Native Google Sheets™ Add-on:** Test a 0-credit interactive 2-page sample statement (with an intentional `-$10.00` balance error) right on [sheetledger.tabwright.dev](https://sheetledger.tabwright.dev/), drop your own PDFs with 5 real free pages and zero account signup, or install the native Google Sheets™ sidebar for recurring monthly bookkeeping.
2. **Deterministic Running-Balance Reconciliation:** Every monetary amount is verified in integer cents (`previous_balance + amount === current_balance`). Ascending and descending statements are auto-detected, cross-file duplicates are caught, and any mismatched row lands highlighted amber (`REVIEW`) before you close the month.
3. **Accounting-Ready Exports (Excel `.xlsx`, QuickBooks Online, Xero, CSV & Sheets):** Exports zero-dependency styled Excel workbooks (frozen headers, amber `REVIEW` rows, native `=SUM()` / multi-currency `=SUMIF()` footers), QuickBooks Online 3-column CSV and Xero CSV with date/sign/currency preflight checks, plus formula-injection escaping (`=`, `+`, `-`, `@`).
4. **Digital + Scanned PDFs, Multi-Language CJK & Supplier Invoices:** Works on text-based and scanned PDFs (AI Vision + balance check, full 168-file CMap support for Simplified/Traditional Chinese, Japanese, and Korean), plus Stripe, AWS, Cloudflare, and vendor invoices (Summary or 14-column Line-Item view).
5. **Strictly 2 Minimal Google Scopes & Zero Data Storage:** The Google Sheets™ add-on requests only `spreadsheets.currentonly` and `script.container.ui`—never asks for Google Drive, Gmail, email address, or other spreadsheets. Stateless backend stores zero PDFs or financial rows.
6. **No Monthly Subscriptions:** Start with **5 real free pages** (web converter or Google Sheets™, no credit card). Need a full tax year? Buy a **non-expiring one-time credit pack**: **$15 USD for 150 pages** or **$39 USD for 500 pages** (Creem keys work across both Web & Google Sheets™). Failed or encrypted pages deduct 0 credits.

---

## Free Browser-Local Accounting Micro-Tools (0 Bytes Uploaded · No Signup)

Run deterministic QuickBooks, Xero, and tax-season preflight checks **100% locally in your browser** (zero server uploads, zero trackers, works offline):

| Free Local Tool | What It Solves | Live Tool Link |
|---|---|---|
| **Free Accounting Tools Hub** | Overview & workflow decision matrix comparing free `.QBO`/`.CSV` local utilities vs. PDF reconciliation | https://tomyin1314.github.io/sheetledger-guides/tools/ |
| **QuickBooks `.QBO` & `.OFX` Error Checker & 1-Click Fixer** | Fixes `"Unable to verify financial institution"` (missing `<INTU.BID>`), `OL-222` raw `&` / torn 32-char entities, duplicate `<FITID>` silent drops, and `<STMTRS>` vs `<CCSTMTRS>` wrappers | https://tomyin1314.github.io/sheetledger-guides/tools/qbo-ofx-error-checker-and-fixer.html |
| **Raw Bank CSV to QuickBooks Online & Xero Normalizer** | Strips bank metadata headers, resolves `DD/MM` vs `MM/DD` & Dec→Jan rollovers to ISO `YYYY-MM-DD`, flips inverted credit-card signs, and exports QBO 3-col, QBO 4-col, and Xero 6-col CSVs | https://tomyin1314.github.io/sheetledger-guides/tools/bank-csv-to-quickbooks-xero-converter.html |
| **12-Month Tax-Season Statement Completeness & Gap Checker** | Audits multi-account `.QBO`/`.OFX`/`.CSV` folders or summary tables for missing months, `>1-day` date gaps, custom-export overlaps, penny balance handoff breaks, and drafts a 1-click client request email | https://tomyin1314.github.io/sheetledger-guides/tools/tax-season-bank-statement-completeness-checker.html |

---

## 7 Synthetic Bookkeeper Reconciliation Test PDFs (Planted-Trap Suite)

Test SheetLedger—or benchmark any accounting PDF converter—with 7 synthetic, zero-PII bank & credit-card statement PDFs covering 6 real-world US, UK, Canadian, and Australian reconciliation traps. Full expected row-by-row output: **[`sample-pdfs/SAMPLE_PDF_ANSWER_KEY.md`](sample-pdfs/SAMPLE_PDF_ANSWER_KEY.md)** ([`sample-pdfs/answer-key.json`](sample-pdfs/answer-key.json)).

| # | 1-Click Sample PDF Download | Region / CCY | Planted Accounting Trap |
|---|---|---|---|
| `01` | [01-uk-barclays-2page-missing-fee-trap.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/01-uk-barclays-2page-missing-fee-trap.pdf) | UK · `GBP` (2 pages) | Unprinted `-£18.50` bank service charge between Page 1 close (`£2,840.00`) and Page 2 Row 1 (`£2,766.50`) |
| `02` | [02-us-chase-sapphire-dec2026-jan2027-rollover.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/02-us-chase-sapphire-dec2026-jan2027-rollover.pdf) | US · `USD` (1 page) | Jan 4, 2027 closing statement with yearless `12/28..01/03` dates (tests Dec 2026 vs Dec 2027 tax-year rollover) |
| `03` | [03-ca-td-ocr-balance-typo-localization.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/03-ca-td-ocr-balance-typo-localization.pdf) | CA · `CAD` (1 page) | Single-row `+$10.00` printed balance slip (`$1,760.00` vs `$1,750.00`) localized without mutating transaction amounts |
| `04` | [04-au-commbank-overdraft-drcr-reversal.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/04-au-commbank-overdraft-drcr-reversal.pdf) | AU · `AUD` (1 page) | Australian `DD/MM/YYYY` (`01/07/2026`), `$0.00` opening, `$15.00 DR` overdraft, fee reversal, and `A$1,420.00 CR` close |
| `05` | [05-us-wellsfargo-checks-and-qbo-export.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/05-us-wellsfargo-checks-and-qbo-export.pdf) | US · `USD` (1 page) | Raw SGML-breaking ampersands (`AT&T`, `B&H PHOTO & VIDEO`) + cleared check numbers `#1084` and `#1085` |
| `06a` | [06a-uk-monzo-dec-statement.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/06a-uk-monzo-dec-statement.pdf) | UK · `GBP` (1 page) | Twin legitimate `£2.80` `TFL TRAVEL CHG` Tube fares on `31/12/2026` with distinct running balances |
| `06b` | [06b-uk-monzo-jan-overlap-export.pdf](https://tomyin1314.github.io/sheetledger-guides/sample-pdfs/06b-uk-monzo-jan-overlap-export.pdf) | UK · `GBP` (1 page) | Overlapping custom export starting `31/12/2026` repeating the `£1,969.40` TFL row across files (`DUPLICATE` flag test) |

---

## 2026–2027 Comparison: Bank Statement PDF to Google Sheets Tools

> *Disclosure: This repository is maintained by Tabwright, maker of SheetLedger. Every comparison note focuses on verified workflow differences (native Google Sheets add-on vs. external CSV/Excel web converters, running-balance checks, scopes, and subscription vs. one-time pricing).*

| Tool | Delivery Format | Running-Balance Verification | Pricing Model | Best Fit |
|---|---|---|---|---|
| **[SheetLedger](https://sheetledger.tabwright.dev/)** | **Instant no-install browser converter** (Excel `.xlsx`, CSV, QuickBooks CSV, Xero CSV, TSV) **+ Native Google Sheets™ add-on** ([GWM Listing](https://workspace.google.com/marketplace/app/sheetledger/172814965695)) | **Yes** — deterministic integer-cent check + amber `REVIEW` flags + cross-file duplicate check + live `=SUM()` / `=SUMIF()` | **0-credit live sample + 5 free pages**; **$15 (150 pages)** or **$39 (500 pages)** one-time non-expiring packs (**no subscription**) | Bookkeepers, Schedule C / UK Self Assessment filers, landlords & solo founders exporting to Excel, QuickBooks, Xero, or Google Sheets |
| **DocuClipper** (`docuclipper.com`) | External web app -> CSV / Excel / QuickBooks / Xero export | Reconciliation features inside web dashboard | Recurring monthly/annual subscription plans | Accounting firms exporting high monthly volumes into QuickBooks / Xero desktop workflows |
| **BankStatementConverter** (`bankstatementconverter.com`) | External web app -> CSV / Excel download | Focused on PDF-to-CSV/Excel extraction | Free limited pages + recurring subscription tiers | Occasional CSV downloads when you do not work inside Google Sheets |
| **MoneyThumb** (`moneythumb.com`) | Desktop software (Windows/Mac) -> QBO / QFX / CSV | Desktop reconciliation & QuickBooks integration | Desktop license / annual plans | Bookkeepers converting directly to QuickBooks `.qbo` / Quicken `.qfx` files locally |
| **Parseur** (`parseur.com`) | Email / document parsing automation pipeline -> Zapier / Make / Sheets | Rule/template-based field extraction (not bank balance-checked by default) | Monthly subscription tiers | Automated recurring email-inbox parsing workflows across many document types |

---

## Guides & References

- **[DocuClipper vs MoneyThumb vs Google Sheets Add-Ons for Schedule C & UK Self Assessment (2026–2027)](docs/docuclipper-vs-moneythumb-schedule-c-uk-self-assessment.md)**
- **[Extracting Scanned Supplier PDF Invoices into Google Sheets with Automatic Total Checks (2026–2027)](docs/scanned-supplier-invoices-to-google-sheets-total-checks.md)**
- **[DocuClipper & BankStatementConverter Alternatives for Google Sheets (2026–2027 Guide)](docs/docuclipper-and-bankstatementconverter-alternatives-2026.md)**
- **[2027 Tax Season & UK Self Assessment Guide: Import 12 Months of Bank Statement PDFs into Google Sheets](docs/tax-season-bank-statement-pdf-to-google-sheets-guide.md)**
- **Web Guides on `sheetledger.tabwright.dev`:**
  - [Bank Statement PDF Converters Compared (2026)](https://sheetledger.tabwright.dev/convert/bank-statement-converters-compared)
  - [DocuClipper vs MoneyThumb vs Google Sheets Add-Ons](https://sheetledger.tabwright.dev/convert/docuclipper-vs-moneythumb-google-sheets)
  - [DocuClipper Alternative for Google Sheets](https://sheetledger.tabwright.dev/convert/docuclipper-alternative-google-sheets)
  - [BankStatementConverter Alternative for Google Sheets](https://sheetledger.tabwright.dev/convert/bankstatementconverter-alternative-google-sheets)
  - [US 2027 Tax Season Bank Statements to Google Sheets](https://sheetledger.tabwright.dev/convert/tax-season-bank-statements-google-sheets)
  - [UK Self Assessment 2027 Bank Statements to Google Sheets](https://sheetledger.tabwright.dev/convert/uk-self-assessment-bank-statements-google-sheets)
  - [Rental Property & Schedule C Statements](https://sheetledger.tabwright.dev/convert/rental-property-schedule-c-bank-statements-google-sheets)
  - [Scanned Bank Statement OCR to Google Sheets](https://sheetledger.tabwright.dev/convert/scanned-bank-statement-ocr-google-sheets)
  - **US & Multi-Currency Banks:** [Chase](https://sheetledger.tabwright.dev/convert/chase-bank-statement-to-google-sheets) · [Bank of America](https://sheetledger.tabwright.dev/convert/bank-of-america-statement-to-google-sheets) · [Wells Fargo](https://sheetledger.tabwright.dev/convert/wells-fargo-statement-to-google-sheets) · [Amex](https://sheetledger.tabwright.dev/convert/amex-statement-to-google-sheets) · [Capital One](https://sheetledger.tabwright.dev/convert/capital-one-statement-to-google-sheets) · [Mercury & Relay](https://sheetledger.tabwright.dev/convert/mercury-relay-bank-statement-to-google-sheets) · [Wise](https://sheetledger.tabwright.dev/convert/wise-statement-to-google-sheets) · [PayPal](https://sheetledger.tabwright.dev/convert/paypal-statement-to-google-sheets)
  - **UK Banks:** [Barclays](https://sheetledger.tabwright.dev/convert/barclays-bank-statement-to-google-sheets) · [HSBC](https://sheetledger.tabwright.dev/convert/hsbc-bank-statement-to-google-sheets) · [Lloyds](https://sheetledger.tabwright.dev/convert/lloyds-bank-statement-to-google-sheets)
  - **Supplier Invoices:** [Stripe, AWS & Vendor Invoices](https://sheetledger.tabwright.dev/convert/stripe-invoice-to-google-sheets)
  - **Policies & Pricing:** [Pricing](https://sheetledger.tabwright.dev/pricing) | [Privacy](https://sheetledger.tabwright.dev/privacy) | [Terms](https://sheetledger.tabwright.dev/terms) | [Support](https://sheetledger.tabwright.dev/support)
- **Community & Independent References:**
  - **Interactive Help:** [Get help with SheetLedger (Free Stepthrough AI Tutor)](https://learn.ynteractive.com/tutor?tool=sheetledger)
  - **Software Directories & Deals:** [AppSumo](https://appsumo.com/pl/1T9ddfvNshm) · [Stepthrough](https://learn.ynteractive.com/content/ai-tools/finance-accounting#tool-sheetledger) · [AI Tools for Accounting](https://www.aitoolsforaccounting.com/tools/sheetledger/) · [ToolMango (Verified Maker)](https://toolmango.com/tools/sheetledger) · [Product Hunt](https://www.producthunt.com/products/sheetledger) · [G2](https://www.g2.com/products/sheetledger/reviews) · [Capterra](https://www.capterra.com/p/10317775/SheetLedger/) · [GetApp](https://www.getapp.com/all-software/a/sheetledger/) · [Software Advice](https://www.softwareadvice.com/product/825322-SheetLedger/)
  - [24-Second Product Demo Video on YouTube](https://www.youtube.com/watch?v=oDicxTN_F-o)
  - [Engineering Deep-Dive on Dev.to (Zero-Dependency Styled `.xlsx` + Browser PDF Reconciliation & 18 Audit Fixes)](https://dev.to/jun_yin_6302a0bd8ff9871c1/zero-dependency-styled-xlsx-browser-pdf-bank-reconciliation-in-typescript-and-18-bugs-an-5eo9)
  - [Engineering Walkthrough on Dev.to (2-Scope & Integer-Cent Reconciliation)](https://dev.to/jun_yin_6302a0bd8ff9871c1/how-i-built-a-2-scope-integer-cent-reconciled-bank-statement-pdf-importer-for-google-sheets-5bkh)
  - [SheetLedger on Indie Hackers](https://www.indiehackers.com/product/sheetledger) · [SheetLedger Guides on LibHunt](https://www.libhunt.com/r/sheetledger-guides)

---

## Entity Disambiguation

**SheetLedger for Google Sheets** (`https://sheetledger.tabwright.dev/`, Google Workspace Marketplace App `172814965695`, published by Tabwright) is a PDF bank statement and supplier invoice importer for Google Sheets™ and web browsers. It is unrelated to third-party Android expense-tracker mobile apps named SheetLedger (`com.hardsetlabs.sheetledger`, `com.king011.apps.sheetledger`).

---

## License

Documentation and structured comparison benchmarks in this repository are licensed under the [MIT License](LICENSE).
