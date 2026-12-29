/**
 * SheetLedger Free Local Micro-Tool #2
 * Raw Bank CSV to QuickBooks Online (3-Col & 4-Col) & Xero (6-Col) Normalizer / Preflight Engine
 *
 * 100% browser-local & Node.js isomorphic ES module (zero external dependencies, zero network calls).
 */

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const DMY_CURRENCIES = new Set([
  'GBP', 'EUR', 'AUD', 'NZD', 'INR', 'SGD', 'HKD', 'MYR', 'ZAR', 'AED',
]);

export function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function formatIso(year, month, day) {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function expandTwoDigitYear(y) {
  if (y >= 100) return y;
  return y >= 70 ? 1900 + y : 2000 + y;
}

/**
 * Auto-detect CSV delimiter (',', ';', '\t') outside quoted strings.
 */
export function detectCsvDelimiter(rawText) {
  const sample = String(rawText ?? '').replace(/^\uFEFF/, '').slice(0, 8192);
  const candidates = [',', ';', '\t'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const lines = [];
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < sample.length; i++) {
      const ch = sample[i];
      if (ch === '"') {
        if (inQuotes && sample[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count += 1;
      } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
        if (ch === '\r' && sample[i + 1] === '\n') i += 1;
        if (count > 0) lines.push(count);
        count = 0;
      }
    }
    if (count > 0) lines.push(count);
    if (lines.length === 0) continue;

    // Score consistency across multi-column rows (>= 2 delimiters -> >= 3 columns)
    const freq = new Map();
    for (const c of lines) {
      if (c >= 2) freq.set(c, (freq.get(c) || 0) + 1);
    }
    let modeCount = 0;
    let modeCols = 0;
    for (const [cols, f] of freq.entries()) {
      if (f > modeCount || (f === modeCount && cols > modeCols)) {
        modeCount = f;
        modeCols = cols;
      }
    }
    const score = modeCount * 10 + modeCols;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

/**
 * Full RFC-4180 CSV parser supporting UTF-8 BOM stripping, custom delimiter,
 * and quoted multiline fields.
 */
export function parseDelimitedRecords(rawInput, explicitDelimiter) {
  const clean = String(rawInput ?? '').replace(/^\uFEFF/, '');
  const delimiter = explicitDelimiter || detectCsvDelimiter(clean);

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let rowStartLine = 1;
  let currentLine = 1;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\r') {
          if (clean[i + 1] === '\n') i += 1;
          currentLine += 1;
          field += '\n';
        } else if (ch === '\n') {
          currentLine += 1;
          field += '\n';
        } else {
          field += ch;
        }
      }
    } else if (ch === '"' && field.trim() === '') {
      field = '';
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push({ lineNumber: rowStartLine, cells: row });
      }
      row = [];
      field = '';
      currentLine += 1;
      rowStartLine = currentLine;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) {
      rows.push({ lineNumber: rowStartLine, cells: row });
    }
  }

  return { delimiter, rows, unclosedQuote: inQuotes };
}

/**
 * Parse messy bank money formats to exact integer cents:
 * - Accounting parens: ($45.10), $(1,234.56), (1.234,56 €)
 * - Leading/trailing DR/CR: DR £18.50, 18.50 DR, CR 250.00, 250.00 CR
 * - Trailing minus: 120.00-, 1,234.56 -
 * - EU comma decimals: 1.234,56, -45,90 €, 1 234,56 $
 * - Sub-dollar leading-dot cents: .50, $.75, -.99
 */
export function parseMoneyToCents(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) : null;
  }

  let s = String(raw)
    .normalize('NFKC')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00A0\u202F]/g, ' ')
    .trim();

  if (!s || /^[-–—]+$/.test(s) || /^n\/?a$/i.test(s)) return null;

  let isNegative = false;
  let explicitCr = false;

  // Leading DR / CR
  const leadDrCr = /^(DR|CR)\.?\s+(.+)$/i.exec(s);
  if (leadDrCr) {
    if (leadDrCr[1].toUpperCase() === 'DR') isNegative = true;
    else explicitCr = true;
    s = leadDrCr[2].trim();
  }

  // Trailing DR / CR
  const trailDrCr = /^(.+?)\s*(DR|CR)\.?$/i.exec(s);
  if (trailDrCr && /\d/.test(trailDrCr[1])) {
    if (trailDrCr[2].toUpperCase() === 'DR') isNegative = true;
    else explicitCr = true;
    s = trailDrCr[1].trim();
  }

  // Currency-outside or plain parentheses: $(1,234.56), ($45.10), (1.234,56 €)
  const currOutParens = /^([^\d()+-]*)\((.+)\)([^\d()+-]*)$/.exec(s);
  if (currOutParens && /\d/.test(currOutParens[2])) {
    isNegative = true;
    s = `${currOutParens[1]} ${currOutParens[2]} ${currOutParens[3]}`.trim();
  }

  // Strip currency codes & symbols
  s = s
    .replace(/\b(?:USD|GBP|EUR|CAD|AUD|NZD|CHF|SGD|HKD|JPY|INR|ZAR|AED)\b/gi, '')
    .replace(/(?:US|CA|AU|NZ|HK|SG)\$/gi, '')
    .replace(/[$€£¥₹]/g, '')
    .trim();

  // Trailing minus ("120.00-", "1,234.56 -")
  if (/^.+-\s*$/.test(s)) {
    isNegative = true;
    s = s.replace(/-\s*$/, '').trim();
  }

  // Leading sign
  if (s.startsWith('-')) {
    isNegative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  if (isNegative && explicitCr) return null;

  // Repair PDF kerning spaces adjacent to separators ("1, 234.56" -> "1,234.56", "45 . 20" -> "45.20")
  s = s
    .replace(/(\d)\s*,\s*(\d{3}\b)/g, '$1,$2')
    .replace(/(\d)\s*\.\s*(\d{1,2}\b)/g, '$1.$2');

  // Leading dot cents (".50" -> "0.50")
  if (/^\.\d{1,2}$/.test(s)) {
    s = `0${s}`;
  }

  if (!/\d/.test(s) || /[A-Za-z]/.test(s)) return null;

  // Determine decimal separator (US '.' vs EU ',')
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');

  let normalizedNum = '';
  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      // EU: 1.234,56
      normalizedNum = s.replace(/[.\s']/g, '').replace(',', '.');
    } else {
      // US: 1,234.56
      normalizedNum = s.replace(/[,\s']/g, '');
    }
  } else if (lastComma !== -1) {
    const afterComma = s.length - lastComma - 1;
    const commaCount = (s.match(/,/g) || []).length;
    if (commaCount === 1 && (afterComma === 1 || afterComma === 2)) {
      // EU comma decimal: 45,90 or 1 234,56
      normalizedNum = s.replace(/[\s']/g, '').replace(',', '.');
    } else if (/^\d{1,3}(?:,\d{3})+$/.test(s)) {
      // Integer thousands: 1,250
      normalizedNum = s.replace(/,/g, '');
    } else {
      return null;
    }
  } else {
    normalizedNum = s.replace(/[\s']/g, '');
  }

  if (!/^\d+(?:\.\d{1,4})?$/.test(normalizedNum)) return null;
  const parts = normalizedNum.split('.');
  const whole = Number(parts[0]);
  const fracStr = (parts[1] || '').padEnd(2, '0');
  let cents = whole * 100 + Number(fracStr.slice(0, 2));
  if (fracStr.length > 2 && Number(fracStr[2]) >= 5) {
    cents += 1;
  }

  return isNegative && cents !== 0 ? -cents : cents;
}

/**
 * Auto-detect header row while skipping top bank metadata preamble lines.
 */
export function detectHeaderAndColumns(records) {
  const HEADER_SYNONYMS = {
    date: /^(?:tx\s*date|trans(?:action)?\s*date|posting\s*date|post\s*date|value\s*date|book(?:ing)?\s*date|effective\s*date|\*?date)$/i,
    description: /^(?:description|transaction\s*description|narrative|details|transaction\s*details|particulars|(?:merchant|memo|name|payee)\s*\/?\s*description|description\s*\/?\s*(?:memo|payee)|merchant)$/i,
    payee: /^(?:payee|merchant\s*name|counterparty|beneficiary|vendor|name)$/i,
    memo: /^(?:memo|notes?|extended\s*details|additional\s*info)$/i,
    amount: /^(?:\*?amount|amount\s*\([^)]+\)|transaction\s*amount|net\s*amount|value|amt)$/i,
    debit: /^(?:debit|debit\s*amount|withdrawal|withdrawals?|money\s*out|paid\s*out|outflow|spent|charge|charges)$/i,
    credit: /^(?:credit|credit\s*amount|deposit|deposits?|money\s*in|paid\s*in|inflow|received|payment\s*\/?\s*credit)$/i,
    type: /^(?:type|transaction\s*type|dr\s*\/?\s*cr|debit\s*\/?\s*credit|indicator)$/i,
    balance: /^(?:balance|running\s*balance|ledger\s*balance|closing\s*balance|account\s*balance)$/i,
    checkNumber: /^(?:check\s*(?:number|no\.?|#)?|cheque\s*(?:number|no\.?|#)?|chk\s*#?)$/i,
    reference: /^(?:reference|ref\.?|transaction\s*id|fitid|id)$/i,
    currency: /^(?:currency|ccy|iso\s*currency)$/i,
  };

  let bestRowIdx = 0;
  let bestScore = -1;
  let bestMap = null;

  const scanLimit = Math.min(records.length, 25);
  for (let r = 0; r < scanLimit; r++) {
    const cells = records[r].cells.map((c) => c.replace(/\s+/g, ' ').trim());
    if (cells.length < 2) continue;

    const map = {};
    let score = 0;
    cells.forEach((cell, idx) => {
      const clean = cell.replace(/^[:*\s]+|[:\s]+$/g, '');
      for (const [role, regex] of Object.entries(HEADER_SYNONYMS)) {
        if (map[role] === undefined && (regex.test(cell) || regex.test(clean))) {
          map[role] = idx;
          if (role === 'date') score += 5;
          else if (role === 'amount' || role === 'debit' || role === 'credit') score += 4;
          else if (role === 'description' || role === 'payee') score += 3;
          else score += 1;
          break;
        }
      }
    });

    const hasDate = map.date !== undefined;
    const hasMoney = map.amount !== undefined || map.debit !== undefined || map.credit !== undefined;
    if (hasDate && hasMoney && score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
      bestMap = map;
    }
  }

  // Fallback positional mapping (3-column Date,Description,Amount) if headerless
  if (!bestMap) {
    return {
      hasHeader: false,
      headerRecordIndex: -1,
      preambleRecords: [],
      columns: { date: 0, description: 1, amount: 2 },
    };
  }

  if (bestMap.description === undefined && bestMap.payee !== undefined) {
    bestMap.description = bestMap.payee;
  }

  return {
    hasHeader: true,
    headerRecordIndex: bestRowIdx,
    preambleRecords: records.slice(0, bestRowIdx),
    columns: bestMap,
  };
}

/**
 * Infer DMY vs MDY across an array of raw date tokens + preamble + currency.
 */
export function inferDateOrder(rawDateTokens, options = {}) {
  if (options.dateOrder === 'DMY' || options.dateOrder === 'MDY') {
    return options.dateOrder;
  }
  let dmyVotes = 0;
  let mdyVotes = 0;

  for (const raw of rawDateTokens) {
    const s = String(raw ?? '').trim();
    const m = /^(\d{1,2})\s*[./-]\s*(\d{1,2})(?:\s*[./-]\s*(\d{2,4}))?$/.exec(s);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && a <= 31 && b >= 1 && b <= 12) dmyVotes += 1;
    else if (b > 12 && b <= 31 && a >= 1 && a <= 12) mdyVotes += 1;
  }

  if (dmyVotes > mdyVotes) return 'DMY';
  if (mdyVotes > dmyVotes) return 'MDY';
  if (options.currency && DMY_CURRENCIES.has(String(options.currency).toUpperCase())) {
    return 'DMY';
  }
  if (options.delimiter === ';') {
    return 'DMY';
  }
  return 'MDY';
}

function detectDecJanRollover(rawDateTokens) {
  let hasDec = false;
  let hasJan = false;
  for (const raw of rawDateTokens) {
    const s = String(raw ?? '').trim();
    if (/\bdec(?:ember)?\b/i.test(s)) hasDec = true;
    if (/\bjan(?:uary)?\b/i.test(s)) hasJan = true;
    const m = /^(\d{1,2})\s*[./-]\s*(\d{1,2})$/.exec(s);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a === 12 || b === 12) hasDec = true;
      if (a === 1 || b === 1) hasJan = true;
    }
  }
  return hasDec && hasJan;
}

/**
 * Normalize messy bank date token into strict ISO YYYY-MM-DD.
 */
export function normalizeBankDate(raw, options = {}) {
  let s = String(raw ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:\s*[AP]M)?$/i, '')
    .trim();
  if (!s) return { valid: false, iso: '' };

  const statementYear = Number(options.statementYear) || 2026;
  const dateOrder = options.dateOrder || 'MDY';
  const hasRollover = Boolean(options.hasDecJanRollover);

  const resolveYearless = (month) => {
    // When a January-closing statement rolls over from Dec -> Jan (e.g. statementYear=2027),
    // Q4 months (Oct-Dec) belong to statementYear - 1!
    if (hasRollover && month >= 10) {
      return statementYear - 1;
    }
    return statementYear;
  };

  // Strip English ordinal day suffixes ("30th Dec 2026", "Dec 29th, 2026", "1st Jan")
  s = s
    .replace(/^(\d{1,2})(?:st|nd|rd|th)\b(?=\s*[-/ ]\s*[A-Za-z])/i, '$1')
    .replace(/^([A-Za-z]+\.?[\s-]+)(\d{1,2})(?:st|nd|rd|th)\b/i, '$1$2');

  // 1. ISO / Year-first: YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const ymd = /^(\d{4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})$/.exec(s);
  if (ymd) {
    const iso = formatIso(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
    return iso ? { valid: true, iso } : { valid: false, iso: '' };
  }

  // 2. Numeric with year: MM/DD/YYYY, DD/MM/YYYY, DD.MM.YYYY, DD-MM-YY
  const dmyOrMdy = /^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2,4})$/.exec(s);
  if (dmyOrMdy) {
    const a = Number(dmyOrMdy[1]);
    const b = Number(dmyOrMdy[2]);
    const y = expandTwoDigitYear(Number(dmyOrMdy[3]));
    const asMdy = formatIso(y, a, b);
    const asDmy = formatIso(y, b, a);
    if (asMdy && !asDmy) return { valid: true, iso: asMdy };
    if (asDmy && !asMdy) return { valid: true, iso: asDmy };
    if (asMdy && asDmy) {
      return { valid: true, iso: dateOrder === 'DMY' ? asDmy : asMdy };
    }
    return { valid: false, iso: '' };
  }

  // 3. Yearless numeric: MM/DD or DD/MM or DD.MM
  const shortSlash = /^(\d{1,2})\s*[./-]\s*(\d{1,2})$/.exec(s);
  if (shortSlash) {
    const a = Number(shortSlash[1]);
    const b = Number(shortSlash[2]);
    const asMdy = formatIso(resolveYearless(a), a, b);
    const asDmy = formatIso(resolveYearless(b), b, a);
    if (asMdy && !asDmy) return { valid: true, iso: asMdy };
    if (asDmy && !asMdy) return { valid: true, iso: asDmy };
    if (asMdy && asDmy) {
      return { valid: true, iso: dateOrder === 'DMY' ? asDmy : asMdy };
    }
    return { valid: false, iso: '' };
  }

  // 4. Day-Month-Year or yearless Day-Month ("30 Dec 2026", "29-Dec-26", "29 Dec")
  const dayMon = /^(\d{1,2})[\s-]+([A-Za-z]+)\.?(?:[\s,-]+(\d{2,4}))?$/.exec(s);
  if (dayMon && MONTHS[dayMon[2].toLowerCase()]) {
    const d = Number(dayMon[1]);
    const m = MONTHS[dayMon[2].toLowerCase()];
    const y = dayMon[3] ? expandTwoDigitYear(Number(dayMon[3])) : resolveYearless(m);
    const iso = formatIso(y, m, d);
    return iso ? { valid: true, iso } : { valid: false, iso: '' };
  }

  // 5. Month-Day-Year or yearless Month-Day ("Dec 29, 2026", "Dec 29")
  const monDay = /^([A-Za-z]+)\.?[\s-]+(\d{1,2})(?:[\s,-]+(\d{2,4}))?$/.exec(s);
  if (monDay && MONTHS[monDay[1].toLowerCase()]) {
    const m = MONTHS[monDay[1].toLowerCase()];
    const d = Number(monDay[2]);
    const y = monDay[3] ? expandTwoDigitYear(Number(monDay[3])) : resolveYearless(m);
    const iso = formatIso(y, m, d);
    return iso ? { valid: true, iso } : { valid: false, iso: '' };
  }

  return { valid: false, iso: '' };
}

export function extractCheckNumber(text) {
  const m = /\b(?:CHECK|CHK|CHEQUE)\s*(?:NO\.?|#)?\s*0*(\d{2,10})\b/i.exec(String(text ?? ''));
  return m ? m[1] : '';
}

export function collapseSingleLine(text) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Spreadsheet formula-injection protection:
 * Prefixes text starting with '=', '+', '-', '@' with a leading apostrophe ("'").
 */
export function guardFormulaInjection(text) {
  const clean = collapseSingleLine(text);
  if (!clean) return '';
  if (/^[=+\-@]/.test(clean)) {
    return `'${clean}`;
  }
  return clean;
}

export function escapeCsvCell(val) {
  const s = collapseSingleLine(val);
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function isBalanceMarkerOrSummaryRow(desc, hasAnyMoneyCell) {
  const d = collapseSingleLine(desc);
  if (/^(?:total|totals|ending\s*balance|closing\s*balance|summary)\b/i.test(d)) return true;
  if (!hasAnyMoneyCell && /\b(?:opening\s*balance|beginning\s*balance|balance\s*(?:brought|carried)\s*forward)\b/i.test(d)) {
    return true;
  }
  return false;
}

function verifyRunningBalances(rows) {
  const withBal = rows.filter((r) => r.balanceCents !== null && r.amountCents !== null);
  if (withBal.length < 2) {
    return {
      available: false,
      order: 'UNKNOWN',
      polarity: 'ASSET',
      verifiedSteps: 0,
      mismatchCount: 0,
      mismatches: [],
    };
  }

  // Test 4 combinations: (ASC | DESC) x (ASSET +1 | LIABILITY -1)
  const combos = [
    { order: 'ASC', polaritySign: 1 },
    { order: 'DESC', polaritySign: 1 },
    { order: 'ASC', polaritySign: -1 },
    { order: 'DESC', polaritySign: -1 },
  ];

  let best = null;
  for (const combo of combos) {
    const seq = combo.order === 'ASC' ? rows : [...rows].reverse();
    let anchorBal = null;
    let pendingDelta = 0;
    let canVerify = false;
    let verifiedSteps = 0;
    const mismatches = [];

    for (const row of seq) {
      if (row.amountCents === null) {
        canVerify = false;
        continue;
      }
      pendingDelta += combo.polaritySign * row.amountCents;
      if (row.balanceCents !== null) {
        if (canVerify && anchorBal !== null) {
          const expected = anchorBal + pendingDelta;
          if (expected === row.balanceCents) {
            verifiedSteps += 1;
          } else {
            mismatches.push({
              lineNumber: row.lineNumber,
              date: row.date,
              description: row.rawDescription,
              expectedBalanceCents: expected,
              actualBalanceCents: row.balanceCents,
              diffCents: row.balanceCents - expected,
            });
          }
        }
        anchorBal = row.balanceCents;
        pendingDelta = 0;
        canVerify = true;
      }
    }

    const score = verifiedSteps * 10 - mismatches.length * 5;
    if (!best || score > best.score) {
      best = {
        ...combo,
        score,
        verifiedSteps,
        mismatches,
      };
    }
  }

  return {
    available: true,
    order: best.order,
    polarity: best.polaritySign === 1 ? 'ASSET' : 'LIABILITY',
    verifiedSteps: best.verifiedSteps,
    mismatchCount: best.mismatches.length,
    mismatches: best.mismatches,
  };
}

/**
 * Normalizes a messy bank/card CSV and produces QuickBooks Online 3-col,
 * QuickBooks Online 4-col, and Xero Official 6-col CSV exports + preflight diagnostics.
 *
 * @param {string} rawCsvText
 * @param {object} [options]
 * @param {'AUTO'|'MDY'|'DMY'} [options.dateOrder='AUTO']
 * @param {number} [options.statementYear=2026]
 * @param {boolean} [options.invertSigns=false]
 * @param {string} [options.currencyFilter='ALL']
 * @param {string} [options.delimiter]
 * @param {object} [options.columnOverrides]
 */
export function normalizeBankCsv(rawCsvText, options = {}) {
  const hadBom = String(rawCsvText ?? '').startsWith('\uFEFF');
  const parsed = parseDelimitedRecords(rawCsvText, options.delimiter);
  const headerInfo = detectHeaderAndColumns(parsed.rows);
  const cols = { ...headerInfo.columns, ...(options.columnOverrides || {}) };

  const dataRecords = headerInfo.hasHeader
    ? parsed.rows.slice(headerInfo.headerRecordIndex + 1)
    : parsed.rows;

  const preambleText = headerInfo.preambleRecords
    .map((r) => r.cells.join(' '))
    .join('\n');

  const preambleCurrency =
    preambleText.match(/\b(USD|GBP|EUR|CAD|AUD|NZD|SGD|HKD)\b/i)?.[1]?.toUpperCase() || '';

  const rawDateTokens = [
    ...Array.from(preambleText.matchAll(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g), (m) => m[0]),
    ...dataRecords.map((r) => r.cells[cols.date] ?? ''),
  ];

  const resolvedDateOrder = inferDateOrder(rawDateTokens, {
    dateOrder: options.dateOrder || 'AUTO',
    currency: preambleCurrency,
    delimiter: parsed.delimiter,
  });
  const hasDecJanRollover = detectDecJanRollover(dataRecords.map((r) => r.cells[cols.date] ?? ''));
  const statementYear = Number(options.statementYear) || 2026;
  const invertSigns = Boolean(options.invertSigns);

  const normalizedRows = [];
  const rejectedRows = [];
  const skippedMarkerRows = [];
  const currenciesFound = new Set();
  if (preambleCurrency) currenciesFound.add(preambleCurrency);

  let formulaEscapedCount = 0;
  let collapsedMultilineCount = 0;

  for (const rec of dataRecords) {
    const getCell = (idx) => (idx !== undefined && idx >= 0 ? rec.cells[idx] ?? '' : '');
    const rawDate = getCell(cols.date);
    const rawDesc = getCell(cols.description);
    const rawPayee = getCell(cols.payee);
    const rawMemo = getCell(cols.memo);
    const rawAmt = getCell(cols.amount);
    const rawDebit = getCell(cols.debit);
    const rawCredit = getCell(cols.credit);
    const rawType = getCell(cols.type).trim().toUpperCase();
    const rawBal = getCell(cols.balance);
    const rawChk = getCell(cols.checkNumber);
    const rawRef = getCell(cols.reference);
    const rowCurrency = collapseSingleLine(getCell(cols.currency)).toUpperCase() || preambleCurrency || 'USD';

    if (/[\r\n]/.test(rawDesc) || /[\r\n]/.test(rawPayee) || /[\r\n]/.test(rawMemo)) {
      collapsedMultilineCount += 1;
    }

    const combinedDescParts = [
      collapseSingleLine(rawDesc),
      cols.memo !== undefined && cols.memo !== cols.description ? collapseSingleLine(rawMemo) : '',
    ].filter(Boolean);
    const cleanDesc = combinedDescParts.join(' - ') || collapseSingleLine(rawPayee) || 'Transaction';

    const hasMoneyText =
      rawAmt.trim() !== '' || rawDebit.trim() !== '' || rawCredit.trim() !== '';
    if (isBalanceMarkerOrSummaryRow(cleanDesc, hasMoneyText)) {
      skippedMarkerRows.push({ lineNumber: rec.lineNumber, description: cleanDesc });
      continue;
    }

    // Resolve signed integer cents from single Amount OR split Debit/Credit
    let amountCents = null;
    if (cols.debit !== undefined || cols.credit !== undefined) {
      const dCents = parseMoneyToCents(rawDebit);
      const cCents = parseMoneyToCents(rawCredit);
      if (dCents !== null || cCents !== null) {
        const debitAbs = dCents !== null ? Math.abs(dCents) : 0;
        const creditAbs = cCents !== null ? Math.abs(cCents) : 0;
        amountCents = creditAbs - debitAbs;
      }
    }
    if (amountCents === null && cols.amount !== undefined) {
      amountCents = parseMoneyToCents(rawAmt);
      if (amountCents !== null && amountCents > 0 && /^(?:DR|DEBIT|OUT|SPENT|CHARGE)$/i.test(rawType)) {
        amountCents = -amountCents;
      }
    }

    const dateRes = normalizeBankDate(rawDate, {
      dateOrder: resolvedDateOrder,
      statementYear,
      hasDecJanRollover,
    });

    if (!dateRes.valid || amountCents === null) {
      // Skip completely blank/footer lines without date & money
      if (!rawDate.trim() && !hasMoneyText) continue;
      rejectedRows.push({
        lineNumber: rec.lineNumber,
        rawDate: collapseSingleLine(rawDate),
        rawAmount: collapseSingleLine(rawAmt || `${rawDebit}/${rawCredit}`),
        description: cleanDesc,
        reason: !dateRes.valid ? 'INVALID_DATE' : 'INVALID_AMOUNT',
      });
      continue;
    }

    if (invertSigns && amountCents !== 0) {
      amountCents = -amountCents;
    }

    const balanceCents = cols.balance !== undefined ? parseMoneyToCents(rawBal) : null;
    const rawPayeeClean = collapseSingleLine(rawPayee || rawDesc).slice(0, 80);
    const checkNumRaw = collapseSingleLine(rawChk).replace(/^#/, '') || extractCheckNumber(cleanDesc);
    const refRaw = collapseSingleLine(rawRef);

    const safeDesc = guardFormulaInjection(cleanDesc);
    const safePayee = guardFormulaInjection(rawPayeeClean).slice(0, 80);
    const safeRef = guardFormulaInjection(refRaw);
    const safeCheck = guardFormulaInjection(checkNumRaw);

    if (
      safeDesc !== cleanDesc ||
      safePayee !== rawPayeeClean.slice(0, 80) ||
      safeRef !== refRaw ||
      safeCheck !== checkNumRaw
    ) {
      formulaEscapedCount += 1;
    }

    currenciesFound.add(rowCurrency);

    normalizedRows.push({
      lineNumber: rec.lineNumber,
      date: dateRes.iso,
      amountCents,
      amountFormatted: (amountCents / 100).toFixed(2),
      creditFormatted: amountCents >= 0 ? (amountCents / 100).toFixed(2) : '',
      debitFormatted: amountCents < 0 ? (Math.abs(amountCents) / 100).toFixed(2) : '',
      rawDescription: cleanDesc,
      description: safeDesc,
      payee: safePayee,
      reference: safeRef,
      checkNumber: safeCheck,
      balanceCents: balanceCents !== null && invertSigns ? -balanceCents : balanceCents,
      currency: rowCurrency,
    });
  }

  const currencyFilter = (options.currencyFilter || 'ALL').toUpperCase();
  const exportRows =
    currencyFilter !== 'ALL'
      ? normalizedRows.filter((r) => r.currency === currencyFilter)
      : normalizedRows;

  // Compute balance checksum on non-inverted raw rows (or inverted appropriately)
  const rawBalanceRows = normalizedRows.map((r) => ({
    ...r,
    amountCents: invertSigns ? -r.amountCents : r.amountCents,
    balanceCents: r.balanceCents !== null && invertSigns ? -r.balanceCents : r.balanceCents,
  }));
  const balanceCheck = verifyRunningBalances(rawBalanceRows);

  // Heuristic: warn if positive expenses look like an un-inverted credit card statement
  const positiveExpenseLookalikes = exportRows.filter(
    (r) =>
      r.amountCents > 0 &&
      /\b(?:AWS|UBER|STARBUCKS|OFFICE|HOTEL|AIRLINES|PHOTO|WIRELESS|SUBSCRIPTION|GROCERY|FUEL)\b/i.test(
        r.rawDescription
      )
  );
  const negativePaymentLookalikes = exportRows.filter(
    (r) =>
      r.amountCents < 0 &&
      /\b(?:AUTOPAY|PAYMENT\s*-?\s*THANK\s*YOU|DIRECT\s*DEBIT\s*PAYMENT)\b/i.test(
        r.rawDescription
      )
  );
  const suspectCardSignInversion =
    !invertSigns && (positiveExpenseLookalikes.length >= 2 || negativePaymentLookalikes.length >= 1);

  const warnings = [];
  if (parsed.unclosedQuote) {
    warnings.push('Unclosed double-quote detected in source CSV; verify final row.');
  }
  if (currenciesFound.size > 1 && currencyFilter === 'ALL') {
    warnings.push(
      `Multiple currencies detected (${[...currenciesFound].join(', ')}). Filter one currency per QuickBooks/Xero upload.`
    );
  }
  if (suspectCardSignInversion) {
    warnings.push(
      'Credit-card purchases appear positive (+) while card payments appear negative (-). Enable "Invert Credit-Card Signs" before exporting to QuickBooks Online or Xero.'
    );
  }
  if (balanceCheck.available && balanceCheck.mismatchCount > 0) {
    warnings.push(
      `Running-balance arithmetic check caught ${balanceCheck.mismatchCount} discrepancy row(s).`
    );
  }
  if (rejectedRows.length > 0) {
    warnings.push(`${rejectedRows.length} row(s) rejected due to unparseable date or amount.`);
  }

  // Export 1: QuickBooks Online 3-Column CSV (Date,Description,Amount)
  const qbo3ColCsv = [
    'Date,Description,Amount',
    ...exportRows.map(
      (r) => `${r.date},${escapeCsvCell(r.description)},${r.amountFormatted}`
    ),
  ].join('\r\n');

  // Export 2: QuickBooks Online 4-Column CSV (Date,Description,Credit,Debit)
  const qbo4ColCsv = [
    'Date,Description,Credit,Debit',
    ...exportRows.map(
      (r) =>
        `${r.date},${escapeCsvCell(r.description)},${r.creditFormatted},${r.debitFormatted}`
    ),
  ].join('\r\n');

  // Export 3: Xero Official 6-Column CSV (*Date,*Amount,Payee,Description,Reference,Check Number)
  const xero6ColCsv = [
    '*Date,*Amount,Payee,Description,Reference,Check Number',
    ...exportRows.map(
      (r) =>
        `${r.date},${r.amountFormatted},${escapeCsvCell(r.payee)},${escapeCsvCell(
          r.description
        )},${escapeCsvCell(r.reference)},${escapeCsvCell(r.checkNumber)}`
    ),
  ].join('\r\n');

  const netCents = exportRows.reduce((acc, r) => acc + r.amountCents, 0);

  return {
    meta: {
      hadBom,
      delimiter: parsed.delimiter,
      preambleLinesSkipped: headerInfo.preambleRecords.length,
      resolvedDateOrder,
      hasDecJanRollover,
      statementYear,
      invertSigns,
      currencies: [...currenciesFound],
      formulaEscapedCount,
      collapsedMultilineCount,
      skippedMarkerRowCount: skippedMarkerRows.length,
      rejectedRowCount: rejectedRows.length,
      exportedRowCount: exportRows.length,
      netAmountFormatted: (netCents / 100).toFixed(2),
      suspectCardSignInversion,
    },
    warnings,
    balanceCheck,
    rows: exportRows,
    rejectedRows,
    skippedMarkerRows,
    exports: {
      qbo3ColCsv,
      qbo4ColCsv,
      xero6ColCsv,
    },
  };
}

export const CSV_SAMPLE_FIXTURES = {
  US_MESSY_CREDIT_CARD: {
    label: 'Messy US Credit Card CSV (Preamble, Multiline, Inverted Signs, Rollover)',
    fileName: 'chase-sapphire-dec-jan-messy.csv',
    recommendedOptions: { statementYear: 2027, dateOrder: 'AUTO', invertSigns: true },
    content:
      '\uFEFF' +
      [
        'Account Summary:,Chase Ink Business Preferred - Card Ending 9014,,',
        'Statement Closing:,01/04/2027,Currency:,USD',
        '',
        'Post Date,Merchant / Description,Type,Amount',
        '12/28,"Opening Balance Brought Forward",,',
        '12/29,"AWS CLOUD SERVICES\nINVOICE #88412\nUS-EAST-1",Sale,$412.80',
        '12/30,"B&H PHOTO & VIDEO NYC",Sale,"1,249.00"',
        '12/31,"=CMD|\' /C calc\'!A0 VENDOR PROMO",Sale,18.50',
        '01/02,"CONVENIENCE CHECK #1084 CITY PERMIT",Sale,325.00',
        '01/03,"AUTOPAY PAYMENT - THANK YOU",Payment,"$(1,500.00)"',
        '01/03,"UBER *TRIP REFUND",Credit,24.50-',
      ].join('\r\n'),
  },
  EU_UK_SEMICOLON_SPLIT: {
    label: 'UK / EU Semicolon Bank CSV (DD.MM.YYYY, Split Money In/Out, Running Balance)',
    fileName: 'eu-uk-business-checking-dec2026.csv',
    recommendedOptions: { statementYear: 2026, dateOrder: 'DMY', invertSigns: false },
    content: [
      'Bank Export;Business Current Account 8821;Currency: EUR;;',
      'Statement Period;01.12.2026 to 31.12.2026;;;',
      'Booking Date;Narrative;Money Out;Money In;Running Balance;Reference',
      '01.12.2026;Opening Balance;;;10.000,00;OPEN-DEC',
      '04.12.2026;"DEUTSCHE BAHN\nBERLIN HBF";145,80;;9.854,20;REF-901',
      '12.12.2026;CLIENT SEPA INVOICE 2026-104;;3.420,50;13.274,70;SEPA-104',
      '19.12.2026;CHEQUE #4019 MUNICIPAL TRADE TAX;1.234,56;;12.040,14;CHK-4019',
      '30th Dec 2026;-9981 BANK SERVICE FEE;DR 18,50;;12.021,64;FEE-DEC',
    ].join('\r\n'),
  },
};
