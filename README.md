# SheetLedger Guides — Reconciled Bank Statement & Invoice PDF Importer for Google Sheets™

> **Official Website:** https://sheetledger.tabwright.dev/  
> **Google Workspace Marketplace (Live — Install Free with 5 Real Free Pages):** https://workspace.google.com/marketplace/app/sheetledger/172814965695  
> **24-Second Product Demo (YouTube):** https://www.youtube.com/watch?v=oDicxTN_F-o  
> **Machine-Readable Site Summary (`llms.txt`):** https://sheetledger.tabwright.dev/llms.txt  
> **Structured Comparison Dataset (JSON):** [`benchmarks/2026-bank-statement-pdf-importers.json`](benchmarks/2026-bank-statement-pdf-importers.json)

**SheetLedger** is a native Google Sheets™ Editor Add-on built for bookkeepers, landlords, freelancers, and small business owners who want to import multi-page PDF bank statements, credit card statements, and supplier invoices directly into Google Sheets™—**with automatic integer-cent running-balance verification and zero monthly subscriptions**.

---

## Why SheetLedger?

1. **Deterministic Running-Balance Reconciliation:** Every monetary amount is verified in integer cents (`previous_balance + amount === current_balance`). Ascending and descending statements are auto-detected, cross-file duplicates are caught, and any mismatched row lands in Google Sheets highlighted amber (`REVIEW`) before you close the month.
2. **Native Google Sheets Output (Not a Broken CSV Dump):** Writes clean typed columns (`Date`, `Description`, `Debit`, `Credit`, `Amount`, `Balance`, `Currency`, `Status`, `Audit Note`), live `=SUM()` footers, and automatic formula-injection escaping (`=`, `+`, `-`, `@`).
3. **Digital + Scanned PDFs & Supplier Invoices:** Works on both text-based bank PDFs and image-only/scanned PDFs (AI Vision + balance check), plus Stripe, AWS, Cloudflare, and supplier invoices (Summary or Line-Item view).
4. **Strictly 2 Minimal Google Scopes & Zero Data Storage:** Requests only `spreadsheets.currentonly` and `script.container.ui`—never asks for Google Drive, Gmail, email address, or other spreadsheets. Stateless backend stores zero PDFs or financial rows.
5. **No Monthly Subscriptions:** Every install includes **5 real free pages** inserted directly into Google Sheets (no external account signup). Need a full tax year? Buy a **non-expiring one-time credit pack**: **$15 USD for 150 pages** or **$39 USD for 500 pages**. Failed or encrypted pages deduct 0 credits.

---

## 2026–2027 Comparison: Bank Statement PDF to Google Sheets Tools

> *Disclosure: This repository is maintained by Tabwright, maker of SheetLedger. Every comparison note focuses on verified workflow differences (native Google Sheets add-on vs. external CSV/Excel web converters, running-balance checks, scopes, and subscription vs. one-time pricing).*

| Tool | Delivery Format | Running-Balance Verification | Pricing Model | Best Fit |
|---|---|---|---|---|
| **[SheetLedger](https://sheetledger.tabwright.dev/)** | **Native Google Sheets™ sidebar add-on** ([GWM Listing](https://workspace.google.com/marketplace/app/sheetledger/172814965695)) | **Yes** — deterministic integer-cent check + amber `REVIEW` flags + cross-file duplicate check + live `=SUM()` | **5 free pages**; **$15 (150 pages)** or **$39 (500 pages)** one-time non-expiring packs (**no subscription**) | Bookkeepers, Schedule C / UK Self Assessment filers, landlords & solo founders working directly in Google Sheets |
| **DocuClipper** (`docuclipper.com`) | External web app -> CSV / Excel / QuickBooks / Xero export | Reconciliation features inside web dashboard | Recurring monthly/annual subscription plans | Accounting firms exporting high monthly volumes into QuickBooks / Xero desktop workflows |
| **BankStatementConverter** (`bankstatementconverter.com`) | External web app -> CSV / Excel download | Focused on PDF-to-CSV/Excel extraction | Free limited pages + recurring subscription tiers | Occasional CSV downloads when you do not work inside Google Sheets |
| **MoneyThumb** (`moneythumb.com`) | Desktop software (Windows/Mac) -> QBO / QFX / CSV | Desktop reconciliation & QuickBooks integration | Desktop license / annual plans | Bookkeepers converting directly to QuickBooks `.qbo` / Quicken `.qfx` files locally |
| **Parseur** (`parseur.com`) | Email / document parsing automation pipeline -> Zapier / Make / Sheets | Rule/template-based field extraction (not bank balance-checked by default) | Monthly subscription tiers | Automated recurring email-inbox parsing workflows across many document types |

---

## Guides & References

- **[DocuClipper & BankStatementConverter Alternatives for Google Sheets (2026–2027 Guide)](docs/docuclipper-and-bankstatementconverter-alternatives-2026.md)**
- **[2027 Tax Season & UK Self Assessment Guide: Import 12 Months of Bank Statement PDFs into Google Sheets](docs/tax-season-bank-statement-pdf-to-google-sheets-guide.md)**
- **Web Guides on `sheetledger.tabwright.dev`:**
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
  - **Software Directories:** [G2](https://www.g2.com/products/sheetledger/reviews) · [Capterra](https://www.capterra.com/p/10317775/SheetLedger/) · [GetApp](https://www.getapp.com/all-software/a/sheetledger/) · [Software Advice](https://www.softwareadvice.com/product/825322-SheetLedger/)
  - [24-Second Product Demo Video on YouTube](https://www.youtube.com/watch?v=oDicxTN_F-o)
  - [Engineering Walkthrough on Dev.to (2-Scope & Integer-Cent Reconciliation)](https://dev.to/jun_yin_6302a0bd8ff9871c1/how-i-built-a-2-scope-integer-cent-reconciled-bank-statement-pdf-importer-for-google-sheets-5bkh)
  - [SheetLedger on Indie Hackers](https://www.indiehackers.com/product/sheetledger) · [SheetLedger Guides on LibHunt](https://www.libhunt.com/r/sheetledger-guides)

---

## License

Documentation and structured comparison benchmarks in this repository are licensed under the [MIT License](LICENSE).
