# Extracting Scanned Supplier PDF Invoices into Google Sheets with Automatic Total Checks (2026–2027)

> *Canonical Web Guides: [Extract PDF Invoice Line Items to Google Sheets](https://sheetledger.tabwright.dev/convert/extract-invoice-line-items-google-sheets) · [Scanned Bank Statement & Invoice OCR](https://sheetledger.tabwright.dev/convert/scanned-bank-statement-ocr-google-sheets) · [Stripe, AWS & Supplier Invoices](https://sheetledger.tabwright.dev/convert/stripe-invoice-to-google-sheets)*

## Short Answer

Generic OCR scripts and copy-paste LLM prompts extract text from scanned supplier PDFs, **but they silently drop digits, misread decimals (`$18.90` as `$189.00`), or double-count tax when line items span multiple rows**. The reliable workflow is **Vision OCR paired with deterministic arithmetic verification**:

1. Check **`Subtotal + Tax = Total`** (within ±0.02 rounding tolerance) in integer cents on every extracted invoice.
2. Separate **Summary view** (1 row per bill for accounts payable / Schedule C / VAT totals) from **Line-Item view** (1 row per SKU/service for unit-price tracking) so repeated invoice headers never inflate `=SUM()`.
3. Flag every math mismatch in **amber (`REVIEW`)** with the exact signed difference before writing into Google Sheets.

[SheetLedger for Google Sheets](https://sheetledger.tabwright.dev/) (Google Workspace Marketplace App `172814965695`, plus instant browser export) implements both views and arithmetic checks out of the box—starting with **5 free pages** and **one-time non-expiring packs** (`$15 / 150 pages` or `$39 / 500 pages`), with **0 credits deducted** on failed or encrypted pages.

---

## Two Clean Output Schemas (Preventing Double-Counted Tax)

### 1. Summary View — 10 Columns (Best for Bookkeeping & Accounts Payable)
One row per invoice, safe to sum directly with `=SUM()` or multi-currency `=SUMIF()`:

`Invoice Date` · `Due Date` · `Vendor` · `Invoice #` · `Subtotal` · `Tax` · `Total` · `Currency` · `Check Status` · `File / Note`

- **Automatic total check:** Verifies `Subtotal + Tax === Total` in integer cents (`±0.02` tolerance for tax rounding).
- **Amber `REVIEW` flag:** If a scanned receipt smudged `$4.50` tax into `$45.00`, `Check Status` lands as `REVIEW` with the exact delta in `File / Note`.

### 2. Line-Item View — 14 Columns (Best for Unit Cost & Material Audits)
Adds 4 item-level columns beside the invoice header:

`...` · `Line Description` · `Qty` · `Unit Price` · `Line Total`

- **Worked check:** Suppose a supplier invoice has 3 line items: `3 × $12 = $36`, `2 × $7 = $14`, `1 × $5 = $5` (Subtotal `$55`, Tax `$4`, Total `$59`).
  - Verify item math via `SUM(Line Total)` (`$55`) against `Subtotal` (`$55`), then add invoice-level `Tax` (`$4`) **once** (`$59`).
  - **Never sum the repeated `Total` column across 3 line rows** (that would show `$177` instead of `$59`). Use **Summary View** for payable totals and **Line-Item View** for SKU/material analysis.

---

## Step-by-Step Workflow Inside Google Sheets (or Browser)

1. **Choose delivery mode:** Open `Extensions -> SheetLedger -> Open PDF Importer` inside Google Sheets (strictly 2 minimal scopes: `spreadsheets.currentonly` + `script.container.ui`, zero Drive/Gmail access), or use the no-install [browser converter](https://sheetledger.tabwright.dev/) to export styled `.xlsx`, CSV, QuickBooks Online CSV, or Xero CSV.
2. **Batch up to 5 PDFs at once (Auto mode):** Drop mixed digital PDFs (Stripe, AWS, Cloudflare) and scanned paper supplier bills together. SheetLedger automatically detects text-layer vs image-only pages (running multimodal Vision OCR when no text layer exists) and routes bank statements and invoices to separate tabs.
3. **Inspect only amber `REVIEW` rows:** Verify any flagged discrepancy against the PDF page number listed in `File / Note`, then insert typed ISO dates (`yyyy-mm-dd`), numeric amounts, formula-injection-escaped vendor descriptions, and live `=SUM()` / `=SUMIF()` totals.

---

## Related Canonical Guides

- [Extract PDF Invoice Line Items to Google Sheets](https://sheetledger.tabwright.dev/convert/extract-invoice-line-items-google-sheets)
- [Stripe, AWS & Vendor PDF Invoices to Google Sheets](https://sheetledger.tabwright.dev/convert/stripe-invoice-to-google-sheets)
- [Scanned Bank Statement & Invoice OCR to Google Sheets](https://sheetledger.tabwright.dev/convert/scanned-bank-statement-ocr-google-sheets)
- [DocuClipper vs MoneyThumb vs Google Sheets Add-Ons](https://sheetledger.tabwright.dev/convert/docuclipper-vs-moneythumb-google-sheets)
- [Pricing — One-Time Non-Expiring Packs ($15 / $39)](https://sheetledger.tabwright.dev/pricing)
