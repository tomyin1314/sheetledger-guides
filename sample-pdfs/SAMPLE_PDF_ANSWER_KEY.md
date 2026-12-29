# SheetLedger Bookkeeper B2B Sample PDF Suite — Answer Key

> **100% Synthetic Ethical Test Data:** Every page of every PDF carries the explicit header and footer banner `SYNTHETIC DEMO STATEMENT — FOR BOOKKEEPER RECONCILIATION TESTING`. Zero real bank accounts, sort codes, routing numbers, or client PII are used.

- **Verification Status:** **`6 / 6` Scenarios PASSED (`100%`)** via real binary PDF round-trip (`pdf-lib` → `pdfjs-dist` → `local-en-extractor.mjs` → `@sheetledger/core`)
- **Total Binary PDFs:** `7` files (`8` total pages across `6` US / UK / CA / AU bookkeeping scenarios)
- **Machine-Readable Expected Output (JSON):** [`answer-key.json`](./answer-key.json)
- **Free Browser-Local Accounting Micro-Tools (.QBO Fixer · CSV Normalizer · 12-Month Gap Audit):** https://tomyin1314.github.io/sheetledger-guides/tools/
- **SheetLedger Guides Home:** https://tomyin1314.github.io/sheetledger-guides/
- **Live Web Workbench (5 Free Pages, No Signup):** https://sheetledger.tabwright.dev
- **Google Sheets™ Add-on:** https://workspace.google.com/marketplace/app/sheetledger/172814965695

---

## 1. Binary PDF Inventory (1-Click Download)

| # | PDF File | Region / CCY | Pages | Size (Bytes) | SHA-256 (first 16) | Primary Bookkeeping Trap Tested |
|---|---|---|---:|---:|---|---|
| 1 | [`01-uk-barclays-2page-missing-fee-trap.pdf`](./01-uk-barclays-2page-missing-fee-trap.pdf) | `GBP` | 2 | 8,553 | `710d9a2f139c619e` | Page 1 reconciles 5 clean GBP rows (£2,500.00 -> £2,840.00), but Page 2 Row 1 drops by an extra -£18.50 unprinted bank service charge. |
| 2 | [`02-us-chase-sapphire-dec2026-jan2027-rollover.pdf`](./02-us-chase-sapphire-dec2026-jan2027-rollover.pdf) | `USD` | 1 | 6,111 | `6db3defd3afbc825` | Closing 2027-01-04 (statementYear: 2027) without explicit periodStart and short MM/DD dates (12/28..01/03). Generic converters mis-stamp Dec 2026 charges into Dec 2027. |
| 3 | [`03-ca-td-ocr-balance-typo-localization.pdf`](./03-ca-td-ocr-balance-typo-localization.pdf) | `CAD` | 1 | 6,033 | `74300acf370350bf` | Row 2 printed balance has a +$10.00 OCR/print slip ($1,760.00 instead of $1,750.00), while Row 3 (-$50.00 -> $1,700.00) reconciles back on track. |
| 4 | [`04-au-commbank-overdraft-drcr-reversal.pdf`](./04-au-commbank-overdraft-drcr-reversal.pdf) | `AUD` | 1 | 6,167 | `700268c9029cbd72` | Australian DD/MM/YYYY dates (01/07/2026..15/07/2026), $0.00 opening balance, $15.00 DR overdraft, fee reversal to $0.00, and ATO BAS GST refund closing at A$1,420.00 CR. |
| 5 | [`05-us-wellsfargo-checks-and-qbo-export.pdf`](./05-us-wellsfargo-checks-and-qbo-export.pdf) | `USD` | 1 | 6,025 | `243fb95c4c55efc6` | Contains AT&T BUSINESS FIBER, B&H PHOTO & VIDEO (raw ampersands that crash naive .QBO SGML exporters), plus CHECK #1084 and CHECK #1085. |
| 6 | [`06a-uk-monzo-dec-statement.pdf`](./06a-uk-monzo-dec-statement.pdf) | `GBP` | 1 | 5,782 | `83f2daa25af63b03` | Contains twin legitimate £2.80 TFL TRAVEL CHG rows on 31/12/2026 (morning & evening commute) with distinct running balances (£1,972.20 and £1,969.40). |
| 7 | [`06b-uk-monzo-jan-overlap-export.pdf`](./06b-uk-monzo-jan-overlap-export.pdf) | `GBP` | 1 | 5,805 | `70f343b79423f217` | Overlapping custom PDF export starting 31/12/2026 that repeats the £1,969.40 TFL TRAVEL CHG row before January 2027 activity. |

---

## 2. Scenario-by-Scenario Expected Reconciliation Output

### Scenario 1: `01-uk-barclays-2page-missing-fee-trap.pdf` (UK · `GBP`)

- **Planted Accounting Trap:** Unprinted -£18.50 bank service charge between Page 1 closing row (£2,840.00) and Page 2 first row (£2,766.50 after £55.00 debit).
- **Expected SheetLedger Proof:** Row 6 (2026-12-22, Page 2 Row 1) flagged REVIEW with "Diff: -18.50 (expected 2785.00, got 2766.50)" and summaryReconciled = false.
- **Header Reconciliation:** Opening `£2,500.00` → Closing `£3,121.50` | `summaryReconciled: false` (`summaryDiff: +18.50`)
- **Row Status Breakdown:** `OK: 7`, `REVIEW: 1`, `DUPLICATE: 0`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 1 | `2026-12-03` | BACS /CR/ CLIENT RETAINER - BRISTOL STUDIO | `1200.00` | `3700.00` | **`OK`** | p.1 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 1 | `2026-12-07` | HMRC PAYE & NIC DIRECT DEBIT | `-640.00` | `3060.00` | **`OK`** | p.1 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 1 | `2026-12-11` | XERO UK SUBSCRIPTION DD | `-36.00` | `3024.00` | **`OK`** | p.1 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 1 | `2026-12-15` | FASTER PAYMENT /CR/ BATH HERITAGE TRUST | `450.00` | `3474.00` | **`OK`** | p.1 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 1 | `2026-12-19` | PREMIER PRINT & SIGNAGE LTD | `-634.00` | `2840.00` | **`OK`** | p.1 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 2 | `2026-12-22` | BT BUSINESS FIBER DIRECT DEBIT | `-55.00` | `2766.50` | **`REVIEW`** | p.2 · Diff: -18.50 (expected 2785.00, got 2766.50) |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 2 | `2026-12-28` | FASTER PAYMENT /CR/ OXFORD SURVEYORS LTD | `480.00` | `3246.50` | **`OK`** | p.2 |
| `01-uk-barclays-2page-missing-fee-trap.pdf` | 2 | `2026-12-30` | ROYAL MAIL BUSINESS PARCELS | `-125.00` | `3121.50` | **`OK`** | p.2 |

### Scenario 2: `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` (US · `USD`)

- **Planted Accounting Trap:** January 4, 2027 statement closing date (statementYear: 2027) with yearless short MM/DD dates (12/28, 12/30, 12/31, 01/02, 01/03) and no explicit periodStart.
- **Expected SheetLedger Proof:** Stamps Dec rows as 2026-12-28..2026-12-31 and Jan rows as 2027-01-02..2027-01-03 (0% +11-month 2027-12-31 tax-year corruption), 5/5 OK.
- **Header Reconciliation:** Opening `($1,250.00)` → Closing `($1,386.38)` | `summaryReconciled: true` (`summaryDiff: 0.00`)
- **Row Status Breakdown:** `OK: 5`, `REVIEW: 0`, `DUPLICATE: 0`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` | 1 | `2026-12-28` | AWS CLOUD SERVICES *US-EAST | `-320.00` | `-1570.00` | **`OK`** | p.1 |
| `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` | 1 | `2026-12-30` | ADOBE CREATIVE CLOUD ANNUAL | `-599.88` | `-2169.88` | **`OK`** | p.1 |
| `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` | 1 | `2026-12-31` | CHASE AUTOPAY THANK YOU | `1250.00` | `-919.88` | **`OK`** | p.1 |
| `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` | 1 | `2027-01-02` | UNITED AIRLINES #0162489103 | `-418.50` | `-1338.38` | **`OK`** | p.1 |
| `02-us-chase-sapphire-dec2026-jan2027-rollover.pdf` | 1 | `2027-01-03` | GITHUB INC SUBSCRIPTION | `-48.00` | `-1386.38` | **`OK`** | p.1 |

### Scenario 3: `03-ca-td-ocr-balance-typo-localization.pdf` (CA · `CAD`)

- **Planted Accounting Trap:** Row 2 (2026-11-09, -$150.00) has a simulated +$10.00 OCR/print slip in its printed running balance ($1,760.00 instead of $1,750.00), while Row 3 (-$50.00 -> $1,700.00) lands back on true balance.
- **Expected SheetLedger Proof:** Localizes exact single-row balance misread ("Likely printed balance misread (expected 1750.00, read 1760.00). Next balance reconciles.") without mutating raw PDF numbers, while summaryReconciled = true proves all 5 transaction amounts are clean.
- **Header Reconciliation:** Opening `$2,000.00` → Closing `$1,930.00` | `summaryReconciled: true` (`summaryDiff: 0.00`)
- **Row Status Breakdown:** `OK: 3`, `REVIEW: 2`, `DUPLICATE: 0`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `03-ca-td-ocr-balance-typo-localization.pdf` | 1 | `2026-11-03` | SHOPIFY OTTAWA SUBSCRIPTION | `-100.00` | `1900.00` | **`OK`** | p.1 |
| `03-ca-td-ocr-balance-typo-localization.pdf` | 1 | `2026-11-09` | BELL CANADA BUSINESS FIBER | `-150.00` | `1760.00` | **`REVIEW`** | p.1 · Diff: +10.00 (expected 1750.00, got 1760.00); Likely printed balance misread (expected 1750.00, read 1760.00). Next balance reconciles. |
| `03-ca-td-ocr-balance-typo-localization.pdf` | 1 | `2026-11-14` | CANADA POST COMMERCIAL PARCEL | `-50.00` | `1700.00` | **`REVIEW`** | p.1 · Diff: -10.00 (expected 1710.00, got 1700.00); Offset matches previous balance discrepancy — check preceding row first. |
| `03-ca-td-ocr-balance-typo-localization.pdf` | 1 | `2026-11-19` | INTERAC E-TRANSFER /CR/ MAPLE LEAF STUDIO | `650.00` | `2350.00` | **`OK`** | p.1 |
| `03-ca-td-ocr-balance-typo-localization.pdf` | 1 | `2026-11-25` | CRA GST/HST REMITTANCE | `-420.00` | `1930.00` | **`OK`** | p.1 |

### Scenario 4: `04-au-commbank-overdraft-drcr-reversal.pdf` (AU · `AUD`)

- **Planted Accounting Trap:** Australian DD/MM/YYYY dates starting 01/07/2026 (ambiguous slash day<=12), $0.00 opening balance, $15.00 DR overdraft, fee reversal back to $0.00, and A$ CR closing balance.
- **Expected SheetLedger Proof:** All 5 rows parse as July 2026 (2026-07-01..2026-07-15), $15.00 DR parses to -1500 cents, 5/5 status = OK, summaryReconciled = true.
- **Header Reconciliation:** Opening `$0.00` → Closing `A$1,420.00 CR` | `summaryReconciled: true` (`summaryDiff: 0.00`)
- **Row Status Breakdown:** `OK: 5`, `REVIEW: 0`, `DUPLICATE: 0`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `04-au-commbank-overdraft-drcr-reversal.pdf` | 1 | `2026-07-01` | MONTHLY ACCOUNT FEE | `-15.00` | `-15.00` | **`OK`** | p.1 |
| `04-au-commbank-overdraft-drcr-reversal.pdf` | 1 | `2026-07-03` | MONTHLY ACCOUNT FEE REVERSAL | `15.00` | `0.00` | **`OK`** | p.1 |
| `04-au-commbank-overdraft-drcr-reversal.pdf` | 1 | `2026-07-08` | ATO BAS GST REFUND EFT | `620.00` | `620.00` | **`OK`** | p.1 |
| `04-au-commbank-overdraft-drcr-reversal.pdf` | 1 | `2026-07-11` | TELSTRA BUSINESS NBN DIRECT DEBIT | `-110.00` | `510.00` | **`OK`** | p.1 |
| `04-au-commbank-overdraft-drcr-reversal.pdf` | 1 | `2026-07-15` | OSKO /CR/ SYDNEY HARBOUR DESIGN PTY | `910.00` | `1420.00` | **`OK`** | p.1 |

### Scenario 5: `05-us-wellsfargo-checks-and-qbo-export.pdf` (US · `USD`)

- **Planted Accounting Trap:** Merchant names with raw SGML-breaking ampersands (AT&T BUSINESS FIBER, B&H PHOTO & VIDEO, CITY PERMITS & LICENSING) plus cleared checks CHECK #1084 and CHECK #1085.
- **Expected SheetLedger Proof:** 5/5 OK; .QBO Web Connect escapes every & as &amp;, emits <TRNTYPE>CHECK and <CHECKNUM>1084/1085; Xero 6-column CSV populates column 6 Check Number.
- **Header Reconciliation:** Opening `$3,500.00` → Closing `$5,260.15` | `summaryReconciled: true` (`summaryDiff: 0.00`)
- **Row Status Breakdown:** `OK: 5`, `REVIEW: 0`, `DUPLICATE: 0`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `05-us-wellsfargo-checks-and-qbo-export.pdf` | 1 | `2026-11-03` | STRIPE MERCHANT SETTLEMENT DEPOSIT | `3200.00` | `6700.00` | **`OK`** | p.1 |
| `05-us-wellsfargo-checks-and-qbo-export.pdf` | 1 | `2026-11-07` | AT&T BUSINESS FIBER | `-185.85` | `6514.15` | **`OK`** | p.1 |
| `05-us-wellsfargo-checks-and-qbo-export.pdf` | 1 | `2026-11-12` | B&H PHOTO & VIDEO | `-649.00` | `5865.15` | **`OK`** | p.1 |
| `05-us-wellsfargo-checks-and-qbo-export.pdf` | 1 | `2026-11-18` | CHECK #1084 - PACIFIC JANITORIAL LLC | `-425.00` | `5440.15` | **`OK`** | p.1 |
| `05-us-wellsfargo-checks-and-qbo-export.pdf` | 1 | `2026-11-24` | CHECK #1085 - CITY PERMITS & LICENSING | `-180.00` | `5260.15` | **`OK`** | p.1 |

### Scenario 6: `06a-uk-monzo-dec-statement.pdf` + `06b-uk-monzo-jan-overlap-export.pdf` (UK · `GBP`)

- **Planted Accounting Trap:** 06a has two genuine £2.80 TFL TRAVEL CHG Tube fares on 31/12/2026; 06b is an overlapping custom export (31/12/2026–15/01/2027) repeating the £1,969.40 TFL row.
- **Expected SheetLedger Proof:** markCrossFileBankDuplicates preserves BOTH same-day £2.80 Tube fares in 06a as OK while flagging only the overlapping cross-file row in 06b as DUPLICATE (7 unique rows exported with skipDuplicates=true).
- **Header Reconciliation:** Opening `£1,200.00 (06a) / £1,972.20 (06b)` → Closing `£1,969.40 (06a) / £3,070.80 (06b)` | `summaryReconciled: true` (`summaryDiff: 0.00`)
- **Row Status Breakdown:** `OK: 7`, `REVIEW: 0`, `DUPLICATE: 1`

| File | Page | ISO Date | Description | Amount | Printed Balance | Status | Audit Note |
|---|---:|---|---|---:|---:|---|---|
| `06a-uk-monzo-dec-statement.pdf` | 1 | `2026-12-18` | FASTER PAYMENT /CR/ SHOREDITCH DESIGN LTD | `850.00` | `2050.00` | **`OK`** | p.1 |
| `06a-uk-monzo-dec-statement.pdf` | 1 | `2026-12-24` | FIGMA ORGANIZATION PLAN | `-75.00` | `1975.00` | **`OK`** | p.1 |
| `06a-uk-monzo-dec-statement.pdf` | 1 | `2026-12-31` | TFL TRAVEL CHG | `-2.80` | `1972.20` | **`OK`** | p.1 |
| `06a-uk-monzo-dec-statement.pdf` | 1 | `2026-12-31` | TFL TRAVEL CHG | `-2.80` | `1969.40` | **`OK`** | p.1 |
| `06b-uk-monzo-jan-overlap-export.pdf` | 1 | `2026-12-31` | TFL TRAVEL CHG | `-2.80` | `1969.40` | **`DUPLICATE`** | p.1; Duplicate across files |
| `06b-uk-monzo-jan-overlap-export.pdf` | 1 | `2027-01-02` | PRET A MANGER FARRINGDON | `-14.60` | `1954.80` | **`OK`** | p.1 |
| `06b-uk-monzo-jan-overlap-export.pdf` | 1 | `2027-01-05` | FASTER PAYMENT /CR/ CAMDEN MEDIA LTD | `1150.00` | `3104.80` | **`OK`** | p.1 |
| `06b-uk-monzo-jan-overlap-export.pdf` | 1 | `2027-01-09` | COMPANIES HOUSE CONFIRMATION FEE | `-34.00` | `3070.80` | **`OK`** | p.1 |

---

## 3. How to Test These PDFs in 60 Seconds

1. Download any of the 7 synthetic PDFs from the table above (for example, [`01-uk-barclays-2page-missing-fee-trap.pdf`](./01-uk-barclays-2page-missing-fee-trap.pdf) or both [`06a-uk-monzo-dec-statement.pdf`](./06a-uk-monzo-dec-statement.pdf) and [`06b-uk-monzo-jan-overlap-export.pdf`](./06b-uk-monzo-jan-overlap-export.pdf)).
2. Drop them into **[SheetLedger Web Converter](https://sheetledger.tabwright.dev/)** (5 free pages, zero signup) or any competing PDF bank statement converter.
3. Verify the extracted ISO dates, integer-cent running-balance `REVIEW` flags, cross-file `DUPLICATE` detection, and `.QBO` / Xero exports against the tables above or [`answer-key.json`](./answer-key.json).
4. Need to fix broken `.QBO`/`.OFX` downloads, normalize raw bank CSVs, or check 12-month statement gaps locally? Open the **[Free Browser-Local Accounting Micro-Tools Suite](https://tomyin1314.github.io/sheetledger-guides/tools/)**.
