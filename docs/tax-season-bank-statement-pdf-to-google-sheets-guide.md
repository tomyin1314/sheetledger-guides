# 2027 Tax Season & UK Self Assessment Guide: Import 12 Months of Bank Statement PDFs into Google Sheets

Preparing a full year of bank and credit card statements for **US Schedule C**, **rental property deductions**, or **HMRC UK Self Assessment (31 January deadline)** usually means turning 12–24 multi-page PDF files into one clean, reconciled spreadsheet.

This step-by-step guide shows how to do it directly inside **Google Sheets™** without linking your bank password or paying for an ongoing monthly subscription.

---

## 1. How Many Pages Does a Full Tax Year Usually Take?

- **1 checking account (12 monthly PDFs × 3–6 pages):** ~36–72 pages
- **1 checking + 1 business credit card:** ~70–130 pages
- **Multi-account / rental property portfolio:** ~150–400 pages

With **[SheetLedger](https://sheetledger.tabwright.dev/)**, every install includes **5 real free pages** to verify your exact bank's PDF layout first, and a single **$15 USD Starter Pack (150 non-expiring pages)** covers an entire tax year for 1–2 accounts—with leftover credits carrying forward to next year.

---

## 2. Clean 4-Step Workflow in Google Sheets™

1. **Install the native Google Sheets™ add-on:** [SheetLedger on Google Workspace Marketplace](https://workspace.google.com/marketplace/app/sheetledger/172814965695) (uses only `spreadsheets.currentonly` + `script.container.ui`; no Drive or Gmail permissions).
2. **Batch-upload your monthly PDFs (no bank logins required):** Drop in Chase, Bank of America, Wells Fargo, Amex, Capital One, Mercury, Relay, Wise, PayPal, Barclays, HSBC, Lloyds, or scanned paper statements—even mixing bank statements and supplier invoices in Auto mode.
3. **Review automatic balance reconciliation before inserting:**
   - Every row is checked in integer cents (`previous_balance + amount === current_balance`).
   - US `MM/DD` cross-year dates (Dec -> Jan) and UK `DD/MM/YYYY` / `DD MMM YY` dates are normalized to true `yyyy-mm-dd` Google Sheets dates.
   - European comma decimals (`1.250,40 EUR`), GBP (`£`), and parenthesized negatives are converted to real numeric cells.
   - Any discrepant row or cross-file duplicate is flagged amber **`REVIEW`** with an audit note.
4. **Insert with `Append Active` + native `=SUM()` footers:** Stack all 12 months cleanly onto one annual tab with live `=SUM()` totals ready for category tagging or handing off to your CPA / accountant.

---

## 3. Bank-Specific & Tax Guides on `sheetledger.tabwright.dev`

- [US 2027 Tax Season Guide (Schedule C & Small Business)](https://sheetledger.tabwright.dev/convert/tax-season-bank-statements-google-sheets)
- [UK Self Assessment 2027 Guide (GBP / HMRC)](https://sheetledger.tabwright.dev/convert/uk-self-assessment-bank-statements-google-sheets)
- [Rental Property & Schedule C Statements](https://sheetledger.tabwright.dev/convert/rental-property-schedule-c-bank-statements-google-sheets)
- [Scanned Bank Statement OCR to Google Sheets](https://sheetledger.tabwright.dev/convert/scanned-bank-statement-ocr-google-sheets)
- **US Banks:** [Chase](https://sheetledger.tabwright.dev/convert/chase-bank-statement-to-google-sheets) · [Bank of America](https://sheetledger.tabwright.dev/convert/bank-of-america-statement-to-google-sheets) · [Wells Fargo](https://sheetledger.tabwright.dev/convert/wells-fargo-statement-to-google-sheets) · [Amex](https://sheetledger.tabwright.dev/convert/amex-statement-to-google-sheets) · [Capital One](https://sheetledger.tabwright.dev/convert/capital-one-statement-to-google-sheets) · [Mercury & Relay](https://sheetledger.tabwright.dev/convert/mercury-relay-bank-statement-to-google-sheets)
- **UK & Multi-Currency:** [Barclays](https://sheetledger.tabwright.dev/convert/barclays-bank-statement-to-google-sheets) · [HSBC](https://sheetledger.tabwright.dev/convert/hsbc-bank-statement-to-google-sheets) · [Lloyds](https://sheetledger.tabwright.dev/convert/lloyds-bank-statement-to-google-sheets) · [Wise](https://sheetledger.tabwright.dev/convert/wise-statement-to-google-sheets) · [PayPal](https://sheetledger.tabwright.dev/convert/paypal-statement-to-google-sheets)
- **Supplier Invoices:** [Stripe, AWS & Vendor PDF Invoices](https://sheetledger.tabwright.dev/convert/stripe-invoice-to-google-sheets)
