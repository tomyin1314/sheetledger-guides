/**
 * SheetLedger Free Local Micro-Tool #3
 * 12-Month Tax-Season Bank Statement Completeness, Date-Gap & Balance-Handoff Checker Engine
 *
 * 100% browser-local & Node.js isomorphic ES module (zero external dependencies, zero network calls).
 */

import { parseOfxDocument, deterministicHexHash } from './qbo-fixer-engine.mjs';
import {
  parseDelimitedRecords,
  parseMoneyToCents,
  normalizeBankDate,
  inferDateOrder,
  normalizeBankCsv,
  escapeCsvCell,
  guardFormulaInjection,
} from './csv-normalizer-engine.mjs';

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function parseIsoToUtcMs(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt.getTime();
}

function utcMsToIso(ms) {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function addDaysIso(iso, days) {
  const ms = parseIsoToUtcMs(iso);
  if (ms === null) return '';
  return utcMsToIso(ms + days * 86400000);
}

function diffDaysInclusive(startIso, endIso) {
  const a = parseIsoToUtcMs(startIso);
  const b = parseIsoToUtcMs(endIso);
  if (a === null || b === null || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

export function formatCentsSigned(cents, currency = 'USD') {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return 'N/A';
  const sign = cents < 0 ? '-' : cents > 0 ? '+' : '';
  const abs = (Math.abs(cents) / 100).toFixed(2);
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sign}${sym}${abs}`;
}

export function formatCentsPlain(cents, currency = 'USD') {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return 'N/A';
  const sign = cents < 0 ? '-' : '';
  const abs = (Math.abs(cents) / 100).toFixed(2);
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sign}${sym}${abs}`;
}

function ofxDigitsToIso(raw) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(raw ?? '').trim());
  if (!m) {
    const norm = normalizeBankDate(raw, { statementYear: 2026 });
    return norm.valid ? norm.iso : '';
  }
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  return parseIsoToUtcMs(iso) !== null ? iso : '';
}

/**
 * Extract statement period & opening/closing balances locally from a dropped .QBO, .OFX, or .CSV file.
 */
export function extractStatementSummaryFromFile({ fileName = 'statement.csv', content = '' }) {
  const raw = String(content ?? '');
  const contentHash = deterministicHexHash(raw.trim());
  const lowerName = fileName.toLowerCase();

  // 1. .QBO / .OFX extraction
  if (lowerName.endsWith('.qbo') || lowerName.endsWith('.ofx') || /<\s*OFX\s*>/i.test(raw)) {
    const parsed = parseOfxDocument(raw);
    const txDates = parsed.transactions
      .map((t) => ofxDigitsToIso(t.fields.DTPOSTED))
      .filter(Boolean)
      .sort();

    const periodStart = ofxDigitsToIso(parsed.meta.dtStart?.value) || txDates[0] || '';
    const periodEnd =
      ofxDigitsToIso(parsed.meta.dtEnd?.value) || txDates[txDates.length - 1] || periodStart;

    let netCents = 0;
    for (const trn of parsed.transactions) {
      const c = parseMoneyToCents(trn.fields.TRNAMT);
      if (c !== null) netCents += c;
    }
    const closingBalanceCents = parseMoneyToCents(parsed.meta.balAmt?.value);
    const openingBalanceCents =
      closingBalanceCents !== null ? closingBalanceCents - netCents : null;

    const acctId = parsed.meta.acctId?.value?.trim() || fileName.replace(/\.[^.]+$/, '');
    const currency = (parsed.meta.curDef?.value || 'USD').trim().toUpperCase();

    return {
      account: acctId,
      periodStart,
      periodEnd,
      openingBalanceCents,
      closingBalanceCents,
      currency,
      sourceFile: fileName,
      contentHash,
    };
  }

  // 2. .CSV extraction
  const norm = normalizeBankCsv(raw);
  const dates = norm.rows.map((r) => r.date).filter(Boolean).sort();
  const headText = raw.slice(0, 1200);

  // Check preamble for explicit Account & Period & Opening/Closing balance
  const acctMatch =
    headText.match(/Account(?:\s*Summary|\s*Name)?\s*[:;,]\s*([^\r\n;,]+)/i)?.[1]?.trim() ||
    fileName.replace(/[-_]?\d{4}[-_]?\d{0,2}\.[^.]+$/i, '').replace(/\.[^.]+$/, '');

  let periodStart = dates[0] || '';
  let periodEnd = dates[dates.length - 1] || '';
  const periodMatch = headText.match(
    /Period\s*[:;,]\s*([0-9./-]{8,10})\s*(?:to|through|-)\s*([0-9./-]{8,10})/i
  );
  if (periodMatch) {
    const order = norm.meta.resolvedDateOrder;
    const p1 = normalizeBankDate(periodMatch[1], { dateOrder: order });
    const p2 = normalizeBankDate(periodMatch[2], { dateOrder: order });
    if (p1.valid) periodStart = p1.iso;
    if (p2.valid) periodEnd = p2.iso;
  }

  let openingBalanceCents = null;
  let closingBalanceCents = null;

  // Check explicit Opening Balance row or running balances
  const recs = parseDelimitedRecords(raw);
  for (const rec of recs.rows.slice(0, 8)) {
    const joined = rec.cells.join(' ');
    if (/\b(?:opening|beginning)\s*balance\b/i.test(joined)) {
      for (let i = rec.cells.length - 1; i >= 0; i--) {
        const val = parseMoneyToCents(rec.cells[i]);
        if (val !== null) {
          openingBalanceCents = val;
          break;
        }
      }
    }
  }

  const rowsWithBal = norm.rows.filter((r) => r.balanceCents !== null);
  if (rowsWithBal.length > 0) {
    const seq = norm.balanceCheck.order === 'DESC' ? [...norm.rows].reverse() : norm.rows;
    const first = seq.find((r) => r.balanceCents !== null);
    const last = [...seq].reverse().find((r) => r.balanceCents !== null);
    if (openingBalanceCents === null && first) {
      openingBalanceCents = first.balanceCents - first.amountCents;
    }
    if (last) {
      closingBalanceCents = last.balanceCents;
    }
  } else if (openingBalanceCents !== null) {
    const sum = norm.rows.reduce((s, r) => s + r.amountCents, 0);
    closingBalanceCents = openingBalanceCents + sum;
  }

  return {
    account: acctMatch || 'Primary Account',
    periodStart,
    periodEnd,
    openingBalanceCents,
    closingBalanceCents,
    currency: norm.meta.currencies[0] || 'USD',
    sourceFile: fileName,
    contentHash,
  };
}

/**
 * Parse quick monthly statement table pasted as TSV or CSV:
 * Columns: Account, Period Start, Period End, Opening Balance, Closing Balance, Currency
 */
export function parseStatementTableText(tableText, options = {}) {
  const parsed = parseDelimitedRecords(tableText);
  if (parsed.rows.length === 0) return [];

  const firstCells = parsed.rows[0].cells.map((c) => c.trim().toLowerCase());
  const hasHeader =
    firstCells.some((c) => c.includes('account')) ||
    firstCells.some((c) => c.includes('start') || c.includes('open'));

  const dataRows = hasHeader ? parsed.rows.slice(1) : parsed.rows;
  const allDateTokens = dataRows.flatMap((r) => [r.cells[1] ?? '', r.cells[2] ?? '']);
  const dateOrder = inferDateOrder(allDateTokens, { dateOrder: options.dateOrder || 'AUTO' });
  const targetYear = Number(options.taxYear) || 2026;

  const entries = [];
  for (const rec of dataRows) {
    const [rawAcct, rawStart, rawEnd, rawOpen, rawClose, rawCur, rawFile] = rec.cells;
    const account = (rawAcct ?? '').trim();
    if (!account && !(rawStart ?? '').trim()) continue;

    const currency = ((rawCur ?? '').trim().toUpperCase() || 'USD').slice(0, 3);
    const sRes = normalizeBankDate(rawStart, {
      dateOrder,
      statementYear: targetYear,
    });
    const eRes = normalizeBankDate(rawEnd, {
      dateOrder,
      statementYear: targetYear,
    });

    entries.push({
      lineNumber: rec.lineNumber,
      account: account || 'Primary Account',
      periodStart: sRes.valid ? sRes.iso : '',
      periodEnd: eRes.valid ? eRes.iso : '',
      openingBalanceCents: parseMoneyToCents(rawOpen),
      closingBalanceCents: parseMoneyToCents(rawClose),
      currency,
      sourceFile: (rawFile ?? '').trim() || `Row ${rec.lineNumber}`,
    });
  }
  return entries;
}

function buildFiscalMonths(taxYear, fiscalStartMonth = 1) {
  const startMo = Math.min(12, Math.max(1, Number(fiscalStartMonth) || 1));
  const months = [];
  for (let i = 0; i < 12; i++) {
    const m0 = (startMo - 1 + i) % 12;
    const y = taxYear + Math.floor((startMo - 1 + i) / 12);
    const monthNum = m0 + 1;
    const lastDay = new Date(Date.UTC(y, monthNum, 0)).getUTCDate();
    const startIso = `${y}-${String(monthNum).padStart(2, '0')}-01`;
    const endIso = `${y}-${String(monthNum).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    months.push({
      index: i,
      year: y,
      month: monthNum,
      key: `${y}-${String(monthNum).padStart(2, '0')}`,
      label: startMo === 1 ? MONTH_SHORT[m0] : `${MONTH_SHORT[m0]} '${String(y).slice(-2)}`,
      fullLabel: `${MONTH_SHORT[m0]} ${y}`,
      startIso,
      endIso,
      totalDays: lastDay,
    });
  }
  return months;
}

/**
 * Audit 12-month completeness across multiple bank/card accounts.
 *
 * Detects:
 *   - MISSING: uncovered months in target 12-month tax/fiscal window
 *   - DATE_GAP: gaps > 1 calendar day between consecutive statements
 *   - OVERLAP: overlapping statement date ranges
 *   - DUPLICATE: exact duplicate statements/files
 *   - BALANCE_MISMATCH: penny-level balance handoff breaks (prev.closing !== curr.opening)
 */
export function auditStatementCompleteness(rawEntries, options = {}) {
  const taxYear = Number(options.taxYear) || 2026;
  const fiscalStartMonth = Number(options.fiscalStartMonth) || 1;
  const fiscalMonths = buildFiscalMonths(taxYear, fiscalStartMonth);
  const windowStartIso = fiscalMonths[0].startIso;
  const windowEndIso = fiscalMonths[11].endIso;

  const byAccount = new Map();
  for (const item of rawEntries || []) {
    const openCents =
      item.openingBalanceCents !== undefined
        ? item.openingBalanceCents
        : parseMoneyToCents(item.openingBalance);
    const closeCents =
      item.closingBalanceCents !== undefined
        ? item.closingBalanceCents
        : parseMoneyToCents(item.closingBalance);

    const startNorm = parseIsoToUtcMs(item.periodStart) !== null
      ? item.periodStart
      : normalizeBankDate(item.periodStart, { statementYear: taxYear }).iso;
    const endNorm = parseIsoToUtcMs(item.periodEnd) !== null
      ? item.periodEnd
      : normalizeBankDate(item.periodEnd, { statementYear: taxYear }).iso;

    const acctName = String(item.account ?? 'Primary Account').trim() || 'Primary Account';
    if (!byAccount.has(acctName)) byAccount.set(acctName, []);
    byAccount.get(acctName).push({
      account: acctName,
      periodStart: startNorm,
      periodEnd: endNorm,
      openingBalanceCents: openCents,
      closingBalanceCents: closeCents,
      currency: String(item.currency ?? 'USD').trim().toUpperCase() || 'USD',
      sourceFile: item.sourceFile || '',
      contentHash: item.contentHash || '',
    });
  }

  const accountReports = [];
  const allFindings = [];

  for (const [account, items] of byAccount.entries()) {
    const currency = items[0]?.currency || 'USD';
    const findings = [];

    const validItems = [];
    for (const it of items) {
      const sMs = parseIsoToUtcMs(it.periodStart);
      const eMs = parseIsoToUtcMs(it.periodEnd);
      if (sMs === null || eMs === null || eMs < sMs) {
        findings.push({
          account,
          currency,
          type: 'INVALID_PERIOD',
          severity: 'ERROR',
          period: `${it.periodStart || '?'} to ${it.periodEnd || '?'}`,
          monthKeys: [],
          diffCents: null,
          message: `Invalid or inverted statement period (${it.periodStart || 'missing'} to ${it.periodEnd || 'missing'}).`,
        });
        continue;
      }
      validItems.push({ ...it, startMs: sMs, endMs: eMs });
    }

    validItems.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

    // 1. Detect exact DUPLICATE statements and separate unique statements
    const uniqueStatements = [];
    const seenSignatures = new Map();
    for (const stmt of validItems) {
      const sig = `${stmt.periodStart}|${stmt.periodEnd}|${stmt.openingBalanceCents ?? 'N'}|${stmt.closingBalanceCents ?? 'N'}`;
      const hashKey = stmt.contentHash ? `HASH:${stmt.contentHash}` : '';
      if (seenSignatures.has(sig) || (hashKey && seenSignatures.has(hashKey))) {
        const orig = seenSignatures.get(sig) || seenSignatures.get(hashKey);
        const touchMonths = fiscalMonths
          .filter((m) => stmt.periodStart <= m.endIso && stmt.periodEnd >= m.startIso)
          .map((m) => m.key);
        findings.push({
          account,
          currency,
          type: 'DUPLICATE',
          severity: 'WARN',
          period: `${stmt.periodStart} to ${stmt.periodEnd}`,
          monthKeys: touchMonths,
          diffCents: 0,
          message: `Exact duplicate statement (${stmt.periodStart} to ${stmt.periodEnd}${stmt.sourceFile ? `, ${stmt.sourceFile}` : ''} duplicates ${orig.sourceFile || 'earlier entry'}).`,
        });
      } else {
        seenSignatures.set(sig, stmt);
        if (hashKey) seenSignatures.set(hashKey, stmt);
        uniqueStatements.push(stmt);
      }
    }

    // 2. Consecutive statement checks: OVERLAP, DATE_GAP (> 1 day), and BALANCE_MISMATCH
    for (let i = 1; i < uniqueStatements.length; i++) {
      const prev = uniqueStatements[i - 1];
      const curr = uniqueStatements[i];

      if (curr.startMs <= prev.endMs) {
        const overlapStart = curr.periodStart;
        const overlapEnd = curr.endMs < prev.endMs ? curr.periodEnd : prev.periodEnd;
        const overlapDays = diffDaysInclusive(overlapStart, overlapEnd);
        const touchMonths = fiscalMonths
          .filter((m) => overlapStart <= m.endIso && overlapEnd >= m.startIso)
          .map((m) => m.key);
        findings.push({
          account,
          currency,
          type: 'OVERLAP',
          severity: 'ERROR',
          period: `${overlapStart} to ${overlapEnd}`,
          monthKeys: touchMonths,
          diffCents: null,
          overlapDays,
          message: `Overlapping statement dates: ${curr.periodStart}..${curr.periodEnd} overlaps ${prev.periodStart}..${prev.periodEnd} by ${overlapDays} day(s) (${overlapStart} to ${overlapEnd}). Risk of double-booked transactions!`,
        });
      } else {
        const dayDelta = Math.round((curr.startMs - prev.endMs) / 86400000);
        if (dayDelta > 1) {
          const gapStart = addDaysIso(prev.periodEnd, 1);
          const gapEnd = addDaysIso(curr.periodStart, -1);
          const missingDays = diffDaysInclusive(gapStart, gapEnd);
          const touchMonths = fiscalMonths
            .filter((m) => gapStart <= m.endIso && gapEnd >= m.startIso)
            .map((m) => m.key);
          findings.push({
            account,
            currency,
            type: 'DATE_GAP',
            severity: 'ERROR',
            period: `${gapStart} to ${gapEnd}`,
            gapStart,
            gapEnd,
            missingDays,
            monthKeys: touchMonths,
            diffCents: null,
            message: `Date gap of ${missingDays} uncovered day(s) (${gapStart} to ${gapEnd}) between ${prev.periodEnd} and ${curr.periodStart}.`,
          });
        }
      }

      // Penny-level balance handoff check
      if (prev.closingBalanceCents !== null && curr.openingBalanceCents !== null) {
        const diffCents = curr.openingBalanceCents - prev.closingBalanceCents;
        if (diffCents !== 0) {
          const touchMonths = fiscalMonths
            .filter((m) => curr.periodStart <= m.endIso && curr.periodStart >= m.startIso)
            .map((m) => m.key);
          findings.push({
            account,
            currency,
            type: 'BALANCE_MISMATCH',
            severity: 'ERROR',
            period: `${prev.periodEnd} -> ${curr.periodStart}`,
            expectedCents: prev.closingBalanceCents,
            actualCents: curr.openingBalanceCents,
            diffCents,
            monthKeys: touchMonths,
            message: `Balance handoff break (${formatCentsSigned(diffCents, currency)}): prior closing balance ${formatCentsPlain(prev.closingBalanceCents, currency)} (${prev.periodEnd}) != next opening balance ${formatCentsPlain(curr.openingBalanceCents, currency)} (${curr.periodStart}).`,
          });
        }
      }
    }

    // 3. Build 12-month coverage matrix (day-level bitmap per fiscal month)
    const issueMonths = new Set(
      findings
        .filter((f) => f.type === 'OVERLAP' || f.type === 'BALANCE_MISMATCH' || f.type === 'DUPLICATE')
        .flatMap((f) => f.monthKeys || [])
    );

    const monthsMatrix = [];
    const missingMonths = [];
    let coveredMonthsCount = 0;

    for (const fm of fiscalMonths) {
      const mStartMs = parseIsoToUtcMs(fm.startIso);
      let coveredDays = 0;
      for (let d = 0; d < fm.totalDays; d++) {
        const dayMs = mStartMs + d * 86400000;
        const hit = uniqueStatements.some((st) => dayMs >= st.startMs && dayMs <= st.endMs);
        if (hit) coveredDays += 1;
      }

      let status = 'COMPLETE';
      if (coveredDays === 0) {
        status = 'MISSING';
        missingMonths.push(fm);
      } else if (coveredDays < fm.totalDays) {
        status = 'PARTIAL';
      } else if (issueMonths.has(fm.key)) {
        status = 'ISSUE';
      }

      if (coveredDays === fm.totalDays) {
        coveredMonthsCount += 1;
      }

      monthsMatrix.push({
        key: fm.key,
        label: fm.label,
        fullLabel: fm.fullLabel,
        coveredDays,
        totalDays: fm.totalDays,
        status,
      });
    }

    for (const mm of missingMonths) {
      findings.push({
        account,
        currency,
        type: 'MISSING',
        severity: 'ERROR',
        period: `${mm.startIso} to ${mm.endIso}`,
        monthLabel: mm.fullLabel,
        monthKeys: [mm.key],
        diffCents: null,
        message: `Missing monthly statement for ${mm.fullLabel} (${mm.startIso} to ${mm.endIso}).`,
      });
    }

    allFindings.push(...findings);

    const firstStmt = uniqueStatements[0] || null;
    const lastStmt = uniqueStatements[uniqueStatements.length - 1] || null;

    accountReports.push({
      account,
      currency,
      statementCount: uniqueStatements.length,
      coveredMonthsCount,
      missingMonthsCount: missingMonths.length,
      yearOpeningBalanceCents: firstStmt?.openingBalanceCents ?? null,
      yearClosingBalanceCents: lastStmt?.closingBalanceCents ?? null,
      isClean:
        missingMonths.length === 0 &&
        monthsMatrix.every((m) => m.status === 'COMPLETE') &&
        findings.length === 0,
      monthsMatrix,
      findings,
      statements: uniqueStatements,
    });
  }

  const counts = {
    MISSING: allFindings.filter((f) => f.type === 'MISSING').length,
    DATE_GAP: allFindings.filter((f) => f.type === 'DATE_GAP').length,
    OVERLAP: allFindings.filter((f) => f.type === 'OVERLAP').length,
    DUPLICATE: allFindings.filter((f) => f.type === 'DUPLICATE').length,
    BALANCE_MISMATCH: allFindings.filter((f) => f.type === 'BALANCE_MISMATCH').length,
  };

  const result = {
    taxYear,
    fiscalStartMonth,
    windowStartIso,
    windowEndIso,
    monthHeaders: fiscalMonths.map((m) => ({ key: m.key, label: m.label, fullLabel: m.fullLabel })),
    accountCount: accountReports.length,
    totalFindings: allFindings.length,
    counts,
    isAllClean: accountReports.length > 0 && accountReports.every((a) => a.isClean),
    accounts: accountReports,
    findings: allFindings,
  };

  return {
    ...result,
    clientRequestEmail: buildClientRequestEmail(result, options),
    auditCsv: exportCompletenessAuditCsv(result),
  };
}

/**
 * Generates a polite, copy-pasteable bookkeeper / CPA email requesting exact missing statements
 * and clarifying balance handoff breaks.
 */
export function buildClientRequestEmail(auditResult, options = {}) {
  const clientName = options.clientName || 'there';
  const yearLabel =
    auditResult.fiscalStartMonth === 1
      ? `${auditResult.taxYear} Tax Year`
      : `Fiscal Period (${auditResult.windowStartIso} to ${auditResult.windowEndIso})`;

  const actionableAccounts = auditResult.accounts.filter((a) => !a.isClean);
  if (actionableAccounts.length === 0) {
    return `Subject: ${yearLabel} Bank & Credit Card Statements — Complete & Verified\n\nHi ${clientName},\n\nWe verified all 12 months of statements for ${yearLabel}. Every month is accounted for with zero date gaps and 100% matching opening-to-closing balance handoffs. No additional statements are needed.\n\nBest regards,`;
  }

  const lines = [
    `Subject: Action Needed: Missing ${yearLabel} Bank / Card Statements for Reconciliation`,
    '',
    `Hi ${clientName},`,
    '',
    `While running our pre-reconciliation completeness check for ${yearLabel} (${auditResult.windowStartIso} through ${auditResult.windowEndIso}), we flagged the following statement gaps or balance handoff items that we need before closing the books:`,
    '',
  ];

  for (const acct of actionableAccounts) {
    lines.push(`• ${acct.account} (${acct.currency}):`);
    const missing = acct.findings.filter((f) => f.type === 'MISSING');
    const gaps = acct.findings.filter((f) => f.type === 'DATE_GAP');
    const breaks = acct.findings.filter((f) => f.type === 'BALANCE_MISMATCH');
    const overlaps = acct.findings.filter((f) => f.type === 'OVERLAP');

    if (missing.length > 0) {
      lines.push(
        `  - Missing full month(s): ${missing.map((m) => m.monthLabel).join(', ')} (please send official PDF or CSV/QBO statements).`
      );
    }
    for (const g of gaps) {
      lines.push(`  - Uncovered date range: ${g.gapStart} to ${g.gapEnd} (${g.missingDays} days).`);
    }
    for (const b of breaks) {
      lines.push(
        `  - Balance handoff discrepancy (${formatCentsSigned(b.diffCents, acct.currency)}): ${b.period} moved from ${formatCentsPlain(b.expectedCents, acct.currency)} closing to ${formatCentsPlain(b.actualCents, acct.currency)} opening.`
      );
    }
    for (const o of overlaps) {
      lines.push(
        `  - Overlapping export (${o.period}): please confirm whether this was a custom date-range download so we avoid double-counting.`
      );
    }
    lines.push('');
  }

  lines.push(
    'PDF statements or direct bank exports (.QBO / .CSV) both work great. Thank you for helping us keep your tax workpapers accurate!',
    '',
    'Best regards,'
  );

  return lines.join('\n');
}

/**
 * Generates an RFC-4180 Audit CSV Report suitable for Excel / Google Sheets workpapers.
 */
export function exportCompletenessAuditCsv(auditResult) {
  const header =
    'Account,Currency,Check Type,Severity,Period,Balance Diff,Status / Details';
  const rows = [];

  for (const acct of auditResult.accounts) {
    if (acct.findings.length === 0) {
      rows.push(
        [
          escapeCsvCell(guardFormulaInjection(acct.account)),
          acct.currency,
          '12_MONTH_COVERAGE',
          'PASS',
          `${auditResult.windowStartIso} to ${auditResult.windowEndIso}`,
          '0.00',
          escapeCsvCell(
            `All 12 months verified (${acct.statementCount} statements, zero gaps, exact penny balance handoffs)`
          ),
        ].join(',')
      );
      continue;
    }

    for (const f of acct.findings) {
      const diffStr =
        f.diffCents !== null && f.diffCents !== undefined
          ? (f.diffCents / 100).toFixed(2)
          : '';
      rows.push(
        [
          escapeCsvCell(guardFormulaInjection(acct.account)),
          acct.currency,
          f.type,
          f.severity,
          escapeCsvCell(f.period),
          diffStr,
          escapeCsvCell(guardFormulaInjection(f.message)),
        ].join(',')
      );
    }
  }

  return [header, ...rows].join('\r\n');
}

export const COMPLETENESS_SAMPLE_FIXTURE = {
  label: '2026 Tax-Year Multi-Account Sample (Planted Apr Gap, -$18.95 Sep Break & Dec Missing)',
  taxYear: 2026,
  fiscalStartMonth: 1,
  tableText: [
    'Account,Period Start,Period End,Opening Balance,Closing Balance,Currency',
    'Chase Business Checking · 4821,2026-01-01,2026-01-31,14200.00,16850.25,USD',
    'Chase Business Checking · 4821,2026-02-01,2026-02-28,16850.25,15910.40,USD',
    'Chase Business Checking · 4821,2026-03-01,2026-03-31,15910.40,18420.00,USD',
    'Chase Business Checking · 4821,2026-05-01,2026-05-31,19105.50,21340.10,USD',
    'Chase Business Checking · 4821,2026-06-01,2026-06-30,21340.10,20890.00,USD',
    'Chase Business Checking · 4821,2026-07-01,2026-07-31,20890.00,23115.75,USD',
    'Chase Business Checking · 4821,2026-08-01,2026-08-31,23115.75,24810.40,USD',
    'Chase Business Checking · 4821,2026-09-01,2026-09-30,24791.45,26400.00,USD',
    'Chase Business Checking · 4821,2026-10-01,2026-10-31,26400.00,27950.80,USD',
    'Chase Business Checking · 4821,2026-11-01,2026-11-30,27950.80,29120.30,USD',
    'Chase Business Checking · 4821,2026-12-01,2026-12-31,29120.30,31480.95,USD',
    'Amex Business Gold · 9014,2026-01-01,2026-01-31,-1240.00,-1890.50,USD',
    'Amex Business Gold · 9014,2026-02-01,2026-02-28,-1890.50,-940.20,USD',
    'Amex Business Gold · 9014,2026-03-01,2026-03-31,-940.20,-2150.00,USD',
    'Amex Business Gold · 9014,2026-04-01,2026-04-30,-2150.00,-1620.75,USD',
    'Amex Business Gold · 9014,2026-05-01,2026-05-31,-1620.75,-1980.10,USD',
    'Amex Business Gold · 9014,2026-06-01,2026-06-30,-1980.10,-1410.00,USD',
    'Amex Business Gold · 9014,2026-07-01,2026-07-31,-1410.00,-2310.40,USD',
    'Amex Business Gold · 9014,2026-07-01,2026-07-31,-1410.00,-2310.40,USD',
    'Amex Business Gold · 9014,2026-08-01,2026-08-31,-2310.40,-1750.00,USD',
    'Amex Business Gold · 9014,2026-09-01,2026-09-30,-1750.00,-2090.60,USD',
    'Amex Business Gold · 9014,2026-10-01,2026-10-31,-2090.60,-2640.00,USD',
    'Amex Business Gold · 9014,2026-10-25,2026-11-30,-2640.00,-1885.30,USD',
  ].join('\n'),
};
