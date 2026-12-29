/**
 * SheetLedger Free Local Micro-Tool #1
 * QuickBooks .QBO / .OFX Error Inspector & 1-Click Local Fixer Engine
 *
 * 100% browser-local & Node.js isomorphic ES module (zero external dependencies, zero network calls).
 * Parses OFX 1.02 SGML and OFX 2.x XML, diagnoses 8 QuickBooks Desktop & Online Web Connect
 * failure modes with 1-based line numbers and ERROR / WARN / PASS severity, and emits a
 * compliant OFX 1.02 Web Connect .QBO file plus a structured side-by-side diff summary.
 */

const KNOWN_LEAF_TAGS = new Set([
  'TRNTYPE', 'DTPOSTED', 'DTUSER', 'DTAVAIL', 'TRNAMT', 'FITID', 'CORRECTFITID',
  'CORRECTACTION', 'SRVRTID', 'CHECKNUM', 'REFNUM', 'SIC', 'PAYEEID', 'NAME', 'MEMO',
  'INTU.BID', 'INTU.USERID', 'DTSERVER', 'LANGUAGE', 'DTPROFUP', 'DTACCTUP', 'FIID',
  'ORG', 'FID', 'CURDEF', 'BANKID', 'BRANCHID', 'ACCTID', 'ACCTTYPE', 'ACCTKEY',
  'DTSTART', 'DTEND', 'BALAMT', 'DTASOF', 'CODE', 'SEVERITY', 'MESSAGE', 'TRNUID',
  'CLTCOOKIE',
]);

const CREDIT_TYPES = new Set(['CREDIT', 'DEP', 'DIRECTDEP', 'INT', 'DIV']);
const DEBIT_TYPES = new Set(['DEBIT', 'CHECK', 'ATM', 'POS', 'FEE', 'SRVCHG', 'PAYMENT', 'CASH', 'DIRECTDEBIT', 'REPEATPMT']);

const TORN_ENTITY_RE = /&(a|am|amp|l|lt|g|gt|q|qu|quo|quot|ap|apo|apos|#\d*|#x[0-9a-fA-F]*)$/i;
const UNESCAPED_AMP_RE = /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/;

/**
 * Synchronous pure-JS deterministic 64-bit FNV-1a twin hash (16 uppercase hex chars).
 * Works identically in any browser and Node.js without node:crypto.
 */
export function deterministicHexHash(input) {
  const str = String(input);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + ((i & 0xff) << 8));
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0').toUpperCase() + h2.toString(16).padStart(8, '0').toUpperCase();
}

export function hasIllegalControlChar(str) {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= str.length) return true;
      const next = str.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) return true;
    const valid =
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff && code !== 0x7f) ||
      (code >= 0xe000 && code <= 0xfffd);
    if (!valid) return true;
  }
  return false;
}

export function stripIllegalControlChars(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += str[i] + str[i + 1];
        i += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) continue;
    if (
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff && code !== 0x7f) ||
      (code >= 0xe000 && code <= 0xfffd)
    ) {
      out += str[i];
    }
  }
  return out;
}

export function unescapeSgmlEntities(raw) {
  return String(raw ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

export function escapeOfxSgml(raw) {
  return stripIllegalControlChars(String(raw ?? ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function repairTornEntity(val, fullMemoRaw) {
  const s = String(val ?? '');
  const m = TORN_ENTITY_RE.exec(s);
  if (!m) return { repaired: s, hadTornEntity: false };

  const prefix = s.slice(0, m.index);
  const unescapedPrefix = unescapeSgmlEntities(prefix);
  if (fullMemoRaw) {
    const cleanMemo = unescapeSgmlEntities(fullMemoRaw).replace(/\s+/g, ' ').trim();
    if (cleanMemo.startsWith(unescapedPrefix)) {
      return { repaired: cleanMemo, hadTornEntity: true };
    }
  }
  const frag = m[1].toLowerCase();
  let replacement = '&';
  if (frag.startsWith('l')) replacement = '<';
  else if (frag.startsWith('g')) replacement = '>';
  else if (frag.startsWith('q')) replacement = '"';
  else if (frag.startsWith('ap')) replacement = "'";
  return { repaired: prefix + replacement, hadTornEntity: true };
}

function normalizeOfxDateValue(raw, includeTime = false) {
  const s = String(raw ?? '').trim();
  if (!s) return { valid: false, normalized: '' };

  // Standard OFX YYYYMMDD or YYYYMMDDHHMMSS[.XXX][offset:TZ]
  const ofxMatch = /^(\d{4})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:(\d{6})(?:\.\d+)?(?:\[[^\]]*\])?)?$/.exec(s);
  if (ofxMatch) {
    const y = Number(ofxMatch[1]);
    const mo = Number(ofxMatch[2]);
    const d = Number(ofxMatch[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
      const base = `${ofxMatch[1]}${ofxMatch[2]}${ofxMatch[3]}`;
      const time = ofxMatch[4] || (includeTime ? '120000' : '');
      return { valid: true, normalized: base + time };
    }
    return { valid: false, normalized: '' };
  }

  // Repair ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
      const base = `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`;
      return { valid: false, repaired: base + (includeTime ? '120000' : ''), normalized: '' };
    }
  }

  // Repair US MM/DD/YYYY
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (slashMatch) {
    const mo = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
      const base = `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`;
      return { valid: false, repaired: base + (includeTime ? '120000' : ''), normalized: '' };
    }
  }

  return { valid: false, normalized: '' };
}

/**
 * Tokenize OFX 1.02 SGML or OFX 2.x XML preserving exact 1-based line numbers
 * while keeping stray '<' or '>' inside leaf values intact for OL-222 diagnosis.
 */
export function parseOfxDocument(rawInput) {
  const hadBom = String(rawInput ?? '').startsWith('\uFEFF');
  const rawText = String(rawInput ?? '').replace(/^\uFEFF/, '');
  const rawLines = rawText.split(/\r\n|\r|\n/);

  const ofxStartLineIdx = rawLines.findIndex((line) => /<\s*OFX\s*>/i.test(line));
  const headerLines = ofxStartLineIdx > 0 ? rawLines.slice(0, ofxStartLineIdx) : [];
  const headerText = headerLines.join('\n');

  const isXml2 =
    /<\?OFX\b/i.test(rawText) ||
    (/<\?xml\b/i.test(rawText) && !/DATA:\s*OFXSGML/i.test(headerText));
  const hasOfxHeader100 = /OFXHEADER:\s*100\b/i.test(headerText);
  const hasDataSgml = /DATA:\s*OFXSGML\b/i.test(headerText);

  const leafTokens = [];
  const containerTags = [];
  const transactions = [];
  let inTrn = false;
  let currentTrn = null;

  const knownTagPattern = [
    ...KNOWN_LEAF_TAGS,
    'OFX', 'SIGNONMSGSRSV1', 'SONRS', 'STATUS', 'FI',
    'BANKMSGSRSV1', 'STMTTRNRS', 'STMTRS', 'BANKACCTFROM',
    'CREDITCARDMSGSRSV1', 'CCSTMTTRNRS', 'CCSTMTRS', 'CCACCTFROM',
    'BANKTRANLIST', 'STMTTRN', 'LEDGERBAL', 'AVAILBAL',
  ]
    .map((t) => t.replace('.', '\\.'))
    .join('|');

  const tagBoundaryRe = new RegExp(`<\\/?(?:${knownTagPattern})\\s*>`, 'gi');

  const startIdx = ofxStartLineIdx >= 0 ? ofxStartLineIdx : 0;
  for (let lineIdx = startIdx; lineIdx < rawLines.length; lineIdx++) {
    const lineNo = lineIdx + 1;
    const line = rawLines[lineIdx];
    if (!line.trim()) continue;

    tagBoundaryRe.lastIndex = 0;
    const matches = [];
    let m;
    while ((m = tagBoundaryRe.exec(line)) !== null) {
      matches.push({ index: m.index, length: m[0].length, rawTag: m[0] });
    }

    for (let i = 0; i < matches.length; i++) {
      const curr = matches[i];
      const next = matches[i + 1];
      const innerTag = curr.rawTag.slice(1, -1).trim();
      const isClose = innerTag.startsWith('/');
      const tagName = (isClose ? innerTag.slice(1) : innerTag).trim().toUpperCase();

      if (isClose) {
        containerTags.push({ tag: tagName, isClose: true, line: lineNo });
        if (tagName === 'STMTTRN' && inTrn && currentTrn) {
          currentTrn.endLine = lineNo;
          transactions.push(currentTrn);
          currentTrn = null;
          inTrn = false;
        }
        continue;
      }

      if (tagName === 'STMTTRN') {
        if (inTrn && currentTrn) {
          // Unclosed SGML <STMTTRN> implicitly closed by next <STMTTRN>
          currentTrn.endLine = lineNo;
          transactions.push(currentTrn);
        }
        inTrn = true;
        currentTrn = { startLine: lineNo, endLine: lineNo, fields: {}, fieldLines: {} };
        containerTags.push({ tag: tagName, isClose: false, line: lineNo });
        continue;
      }

      if (KNOWN_LEAF_TAGS.has(tagName)) {
        const valStart = curr.index + curr.length;
        let valEnd = line.length;
        if (next) {
          valEnd = next.index;
        }
        const rawVal = line.slice(valStart, valEnd).trim();
        const token = { tag: tagName, value: rawVal, line: lineNo, inTrn };
        leafTokens.push(token);
        if (inTrn && currentTrn) {
          currentTrn.fields[tagName] = rawVal;
          currentTrn.fieldLines[tagName] = lineNo;
        }
      } else {
        containerTags.push({ tag: tagName, isClose: false, line: lineNo });
        if ((tagName === 'BANKTRANLIST' || tagName === 'LEDGERBAL') && inTrn && currentTrn) {
          currentTrn.endLine = lineNo;
          transactions.push(currentTrn);
          currentTrn = null;
          inTrn = false;
        }
      }
    }
  }

  if (inTrn && currentTrn) {
    currentTrn.endLine = rawLines.length;
    transactions.push(currentTrn);
  }

  const findLeaf = (tagName) => leafTokens.find((t) => !t.inTrn && t.tag === tagName) || null;
  const hasContainer = (tagName) => containerTags.some((c) => !c.isClose && c.tag === tagName);
  const findContainerLine = (tagName) => containerTags.find((c) => !c.isClose && c.tag === tagName)?.line || 1;

  const hasBankWrapper = hasContainer('STMTRS') || hasContainer('BANKMSGSRSV1');
  const hasCcWrapper = hasContainer('CCSTMTRS') || hasContainer('CREDITCARDMSGSRSV1');
  let detectedWrapper = 'MISSING';
  if (hasCcWrapper && !hasBankWrapper) detectedWrapper = 'CREDITCARD';
  else if (hasBankWrapper && !hasCcWrapper) detectedWrapper = 'BANK';
  else if (hasBankWrapper && hasCcWrapper) detectedWrapper = 'MIXED';

  return {
    hadBom,
    rawText,
    rawLines,
    ofxStartLine: ofxStartLineIdx >= 0 ? ofxStartLineIdx + 1 : null,
    isXml2,
    hasOfxHeader100,
    hasDataSgml,
    detectedWrapper,
    wrapperLine: hasCcWrapper
      ? findContainerLine('CCSTMTRS')
      : hasBankWrapper
        ? findContainerLine('STMTRS')
        : 1,
    leafTokens,
    containerTags,
    transactions,
    meta: {
      intuBid: findLeaf('INTU.BID'),
      dtServer: findLeaf('DTSERVER'),
      language: findLeaf('LANGUAGE'),
      curDef: findLeaf('CURDEF'),
      bankId: findLeaf('BANKID'),
      acctId: findLeaf('ACCTID'),
      acctType: findLeaf('ACCTTYPE'),
      dtStart: findLeaf('DTSTART'),
      dtEnd: findLeaf('DTEND'),
      balAmt: findLeaf('BALAMT'),
      dtAsOf: findLeaf('DTASOF'),
    },
  };
}

function looksLikeCreditCardContent(parsed) {
  const acctTypeVal = (parsed.meta.acctType?.value || '').toUpperCase();
  if (acctTypeVal.includes('CREDIT') || acctTypeVal === 'CC') return true;
  const acctIdVal = (parsed.meta.acctId?.value || '').toUpperCase();
  if (/\b(?:AMEX|VISA|MASTERCARD|SAPPHIRE|PLATINUM|CC)\b/.test(acctIdVal)) return true;
  if (/CREDIT\s*CARD|CARD\s*ENDING|AMEX|SAPPHIRE/i.test(parsed.rawText.slice(0, 600))) return true;
  return false;
}

/**
 * Inspects a .QBO / .OFX string for all 8 QuickBooks Web Connect failure modes
 * and generates a 100% compliant repaired .QBO file + side-by-side diff summary.
 *
 * @param {string} rawInput
 * @param {object} [options]
 * @param {string} [options.intuBid='3000'] 4-5 digit Intuit BID
 * @param {'KEEP'|'CHECKING'|'SAVINGS'|'CREDITCARD'} [options.targetWrapper='KEEP']
 * @param {string} [options.defaultCurrency='USD']
 */
export function inspectAndFixQbo(rawInput, options = {}) {
  const parsed = parseOfxDocument(rawInput);
  const requestedBidRaw = String(options.intuBid ?? '3000').trim();
  const targetBid = /^\d{4,5}$/.test(requestedBidRaw) && !/^0+$/.test(requestedBidRaw)
    ? requestedBidRaw
    : '3000';
  const defaultCurrency = /^[A-Z]{3}$/.test(String(options.defaultCurrency ?? 'USD').toUpperCase())
    ? String(options.defaultCurrency ?? 'USD').toUpperCase()
    : 'USD';
  const targetWrapperOpt = options.targetWrapper || 'KEEP';

  const diagnostics = [];

  // -------------------------------------------------------------------------
  // Check 1: Missing or non-numeric <INTU.BID>
  // -------------------------------------------------------------------------
  const bidToken = parsed.meta.intuBid;
  const bidValid = Boolean(
    bidToken && /^\d{4,5}$/.test(bidToken.value) && !/^0+$/.test(bidToken.value)
  );
  if (!bidToken) {
    diagnostics.push({
      id: 'INTU_BID',
      checkNumber: 1,
      title: 'Intuit Financial Institution ID (<INTU.BID>)',
      severity: 'ERROR',
      lines: [parsed.ofxStartLine || 1],
      message:
        'Missing <INTU.BID> inside <SONRS>. Causes QuickBooks error: "QuickBooks is unable to verify the financial institution information for this download."',
      fixAction: `Injected <INTU.BID>${targetBid}</INTU.BID> into <SIGNONMSGSRSV1><SONRS>.`,
    });
  } else if (!bidValid) {
    diagnostics.push({
      id: 'INTU_BID',
      checkNumber: 1,
      title: 'Intuit Financial Institution ID (<INTU.BID>)',
      severity: 'ERROR',
      lines: [bidToken.line],
      message: `Invalid <INTU.BID> value "${bidToken.value}" on line ${bidToken.line} (must be an active 4-5 digit numeric Intuit BID).`,
      fixAction: `Patched <INTU.BID> from "${bidToken.value}" to "${targetBid}".`,
    });
  } else {
    diagnostics.push({
      id: 'INTU_BID',
      checkNumber: 1,
      title: 'Intuit Financial Institution ID (<INTU.BID>)',
      severity: 'PASS',
      lines: [bidToken.line],
      message: `Valid 4-5 digit <INTU.BID>${bidToken.value}</INTU.BID> present on line ${bidToken.line}.`,
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 2: Unescaped raw '&' or stray '<' / '>' inside tag values (OL-222)
  // -------------------------------------------------------------------------
  const sgmlBadTokens = [];
  for (const tok of parsed.leafTokens) {
    const hasRawAmp = UNESCAPED_AMP_RE.test(tok.value);
    const hasStrayAngle = /[<>]/.test(tok.value);
    const hasBadCtrl = hasIllegalControlChar(tok.value);
    if (hasRawAmp || hasStrayAngle || hasBadCtrl) {
      sgmlBadTokens.push({
        line: tok.line,
        tag: tok.tag,
        value: tok.value,
        reason: [
          hasRawAmp ? 'unescaped "&"' : '',
          hasStrayAngle ? 'stray "<" or ">"' : '',
          hasBadCtrl ? 'illegal control char' : '',
        ]
          .filter(Boolean)
          .join(', '),
      });
    }
  }
  if (sgmlBadTokens.length > 0) {
    const sampleDesc = sgmlBadTokens
      .slice(0, 3)
      .map((b) => `L${b.line} <${b.tag}> (${b.reason})`)
      .join('; ');
    diagnostics.push({
      id: 'OL222_SGML_ESCAPING',
      checkNumber: 2,
      title: 'SGML / XML Special Character Escaping (OL-222 Guard)',
      severity: 'ERROR',
      lines: [...new Set(sgmlBadTokens.map((b) => b.line))],
      message: `Found ${sgmlBadTokens.length} unescaped special character violation(s) that trigger QuickBooks OL-222 parse crashes: ${sampleDesc}.`,
      fixAction: 'Escaped literal &, <, and > to &amp;, &lt;, and &gt; after raw character slicing.',
    });
  } else {
    diagnostics.push({
      id: 'OL222_SGML_ESCAPING',
      checkNumber: 2,
      title: 'SGML / XML Special Character Escaping (OL-222 Guard)',
      severity: 'PASS',
      lines: [],
      message: 'Zero unescaped "&", "<", ">", or illegal control characters inside tag values.',
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 3: <NAME> exceeding 32 raw chars or containing torn HTML entities
  // -------------------------------------------------------------------------
  const tornNameLines = [];
  const overlongNameLines = [];
  const emptyNameLines = [];
  for (const trn of parsed.transactions) {
    const rawName = trn.fields.NAME ?? '';
    const line = trn.fieldLines.NAME || trn.startLine;
    if (!rawName.trim()) {
      emptyNameLines.push(line);
      continue;
    }
    if (TORN_ENTITY_RE.test(rawName)) {
      tornNameLines.push(line);
    }
    const unescaped = unescapeSgmlEntities(rawName).replace(/\s+/g, ' ').trim();
    if (unescaped.length > 32) {
      overlongNameLines.push(line);
    }
  }
  if (tornNameLines.length > 0 || emptyNameLines.length > 0) {
    const lines = [...new Set([...tornNameLines, ...emptyNameLines])];
    diagnostics.push({
      id: 'NAME_32_AND_TORN_ENTITY',
      checkNumber: 3,
      title: 'OFX 32-Char <NAME> Limit & Torn Entity Check',
      severity: 'ERROR',
      lines,
      message:
        tornNameLines.length > 0
          ? `Found ${tornNameLines.length} torn HTML/SGML entity reference(s) in <NAME> (e.g. "&amp" sliced mid-entity at char 32 on line ${tornNameLines[0]}) and ${overlongNameLines.length} over-32-char <NAME> tag(s).`
          : `Found ${emptyNameLines.length} missing/empty <NAME> tag(s) inside <STMTTRN>.`,
      fixAction:
        'Recovered raw merchant text, truncated to <= 32 raw chars BEFORE entity-escaping, and preserved full merchant description in <MEMO>.',
    });
  } else if (overlongNameLines.length > 0) {
    diagnostics.push({
      id: 'NAME_32_AND_TORN_ENTITY',
      checkNumber: 3,
      title: 'OFX 32-Char <NAME> Limit & Torn Entity Check',
      severity: 'WARN',
      lines: overlongNameLines,
      message: `Found ${overlongNameLines.length} <NAME> value(s) exceeding the OFX 1.02 32-character limit (lines ${overlongNameLines.join(', ')}).`,
      fixAction:
        'Truncated raw <NAME> cleanly to 32 characters before entity-escaping and copied full merchant string into <MEMO>.',
    });
  } else {
    diagnostics.push({
      id: 'NAME_32_AND_TORN_ENTITY',
      checkNumber: 3,
      title: 'OFX 32-Char <NAME> Limit & Torn Entity Check',
      severity: 'PASS',
      lines: [],
      message: 'All <NAME> tags are 1-32 raw characters with intact SGML entities.',
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 4: Duplicate or invalid <FITID> values across transactions
  // -------------------------------------------------------------------------
  const fitIdCounts = new Map();
  const fitIdLines = new Map();
  const invalidFitIdLines = [];
  for (const trn of parsed.transactions) {
    const fid = (trn.fields.FITID ?? '').trim();
    const line = trn.fieldLines.FITID || trn.startLine;
    if (!fid || fid.length > 255 || !/^[\x21-\x7E]+$/.test(fid) || /[<>]/.test(fid)) {
      invalidFitIdLines.push(line);
    } else {
      fitIdCounts.set(fid, (fitIdCounts.get(fid) || 0) + 1);
      if (!fitIdLines.has(fid)) fitIdLines.set(fid, []);
      fitIdLines.get(fid).push(line);
    }
  }
  const duplicateFitIds = [...fitIdCounts.entries()].filter(([, cnt]) => cnt > 1);
  if (duplicateFitIds.length > 0 || invalidFitIdLines.length > 0) {
    const dupLines = duplicateFitIds.flatMap(([, cnt], idx) => fitIdLines.get(duplicateFitIds[idx][0]) || []);
    const allLines = [...new Set([...dupLines, ...invalidFitIdLines])];
    diagnostics.push({
      id: 'FITID_UNIQUENESS',
      checkNumber: 4,
      title: 'Transaction ID (<FITID>) Uniqueness & Format',
      severity: 'ERROR',
      lines: allLines,
      message:
        duplicateFitIds.length > 0
          ? `Found ${duplicateFitIds.length} colliding <FITID> key(s) across ${dupLines.length} transactions (${duplicateFitIds.map(([id, c]) => `"${id}" x${c}`).join(', ')}). QuickBooks silently drops duplicate FITIDs!`
          : `Found ${invalidFitIdLines.length} missing or invalid <FITID> value(s).`,
      fixAction:
        'Deterministically disambiguated colliding/missing FITIDs while keeping all non-colliding FITIDs untouched.',
    });
  } else {
    diagnostics.push({
      id: 'FITID_UNIQUENESS',
      checkNumber: 4,
      title: 'Transaction ID (<FITID>) Uniqueness & Format',
      severity: 'PASS',
      lines: [],
      message: `All ${parsed.transactions.length} <FITID> values are unique and printable ASCII.`,
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 5: Sign / <TRNTYPE> conflict
  // -------------------------------------------------------------------------
  const signConflictLines = [];
  const badAmtLines = [];
  for (const trn of parsed.transactions) {
    const rawAmt = (trn.fields.TRNAMT ?? '').replace(/,/g, '').trim();
    const rawType = (trn.fields.TRNTYPE ?? '').trim().toUpperCase();
    const line = trn.fieldLines.TRNAMT || trn.fieldLines.TRNTYPE || trn.startLine;
    if (!/^[+-]?\d+(?:\.\d{1,4})?$/.test(rawAmt)) {
      badAmtLines.push(line);
      continue;
    }
    const amt = Number(rawAmt);
    if (amt < 0 && CREDIT_TYPES.has(rawType)) {
      signConflictLines.push({ line, amt: amt.toFixed(2), type: rawType });
    } else if (amt > 0 && DEBIT_TYPES.has(rawType)) {
      signConflictLines.push({ line, amt: amt.toFixed(2), type: rawType });
    }
  }
  if (signConflictLines.length > 0 || badAmtLines.length > 0) {
    const lines = [
      ...new Set([...signConflictLines.map((c) => c.line), ...badAmtLines]),
    ];
    diagnostics.push({
      id: 'SIGN_TRNTYPE_CONFLICT',
      checkNumber: 5,
      title: 'Amount Sign (<TRNAMT>) vs <TRNTYPE> Consistency',
      severity: 'ERROR',
      lines,
      message:
        signConflictLines.length > 0
          ? `Found ${signConflictLines.length} <TRNTYPE> sign mismatch(es): ${signConflictLines.slice(0, 3).map((c) => `L${c.line} ${c.amt} tagged ${c.type}`).join('; ')}.`
          : `Found ${badAmtLines.length} malformed <TRNAMT> value(s).`,
      fixAction:
        'Aligned <TRNTYPE> with <TRNAMT> sign (negative -> CHECK/DEBIT, positive -> CREDIT).',
    });
  } else {
    diagnostics.push({
      id: 'SIGN_TRNTYPE_CONFLICT',
      checkNumber: 5,
      title: 'Amount Sign (<TRNAMT>) vs <TRNTYPE> Consistency',
      severity: 'PASS',
      lines: [],
      message: 'Every <STMTTRN> <TRNTYPE> agrees with the sign of <TRNAMT>.',
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 6: Missing or malformed <DTASOF>, <DTSTART>, <DTEND>, or <CURDEF>
  // -------------------------------------------------------------------------
  const dtAsOfCheck = normalizeOfxDateValue(parsed.meta.dtAsOf?.value, true);
  const dtStartCheck = normalizeOfxDateValue(parsed.meta.dtStart?.value, false);
  const dtEndCheck = normalizeOfxDateValue(parsed.meta.dtEnd?.value, false);
  const curVal = (parsed.meta.curDef?.value || '').trim().toUpperCase();
  const curValid = /^[A-Z]{3}$/.test(curVal);

  const metaIssues = [];
  const metaLines = [];
  let metaSeverity = 'PASS';

  if (!dtAsOfCheck.valid) {
    metaSeverity = 'ERROR';
    metaIssues.push(
      parsed.meta.dtAsOf
        ? `malformed <DTASOF> "${parsed.meta.dtAsOf.value}"`
        : 'missing <DTASOF>'
    );
    if (parsed.meta.dtAsOf) metaLines.push(parsed.meta.dtAsOf.line);
  }
  if (!curValid) {
    metaSeverity = 'ERROR';
    metaIssues.push(
      parsed.meta.curDef
        ? `invalid <CURDEF> "${parsed.meta.curDef.value}"`
        : 'missing <CURDEF>'
    );
    if (parsed.meta.curDef) metaLines.push(parsed.meta.curDef.line);
  }
  if (!dtStartCheck.valid) {
    if (metaSeverity === 'PASS') metaSeverity = 'WARN';
    metaIssues.push(
      parsed.meta.dtStart
        ? `malformed <DTSTART> "${parsed.meta.dtStart.value}"`
        : 'missing <DTSTART>'
    );
    if (parsed.meta.dtStart) metaLines.push(parsed.meta.dtStart.line);
  }
  if (!dtEndCheck.valid) {
    if (metaSeverity === 'PASS') metaSeverity = 'WARN';
    metaIssues.push(
      parsed.meta.dtEnd
        ? `malformed <DTEND> "${parsed.meta.dtEnd.value}"`
        : 'missing <DTEND>'
    );
    if (parsed.meta.dtEnd) metaLines.push(parsed.meta.dtEnd.line);
  }

  if (metaIssues.length > 0) {
    diagnostics.push({
      id: 'DATES_AND_CURDEF',
      checkNumber: 6,
      title: 'Statement Dates (<DTASOF>, <DTSTART>, <DTEND>) & <CURDEF>',
      severity: metaSeverity,
      lines: [...new Set(metaLines)],
      message: `Statement metadata violation(s): ${metaIssues.join(', ')}.`,
      fixAction: `Normalized all OFX dates to strict YYYYMMDD[HHMMSS] digits and ensured 3-letter ISO <CURDEF> (${curValid ? curVal : defaultCurrency}).`,
    });
  } else {
    diagnostics.push({
      id: 'DATES_AND_CURDEF',
      checkNumber: 6,
      title: 'Statement Dates (<DTASOF>, <DTSTART>, <DTEND>) & <CURDEF>',
      severity: 'PASS',
      lines: [],
      message: `Valid <CURDEF>${curVal}</CURDEF>, <DTSTART>, <DTEND>, and <DTASOF>.`,
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 7: Missing OFXHEADER:100 / DATA:OFXSGML header block
  // -------------------------------------------------------------------------
  if (!parsed.hasOfxHeader100 || !parsed.hasDataSgml) {
    diagnostics.push({
      id: 'OFX_HEADER_BLOCK',
      checkNumber: 7,
      title: 'OFX 1.02 Web Connect Header Block (OFXHEADER:100)',
      severity: parsed.isXml2 ? 'WARN' : 'ERROR',
      lines: [1],
      message: parsed.isXml2
        ? 'File uses OFX 2.x XML declaration instead of OFX 1.02 SGML Web Connect header block.'
        : 'Missing required OFXHEADER:100 / DATA:OFXSGML header block before <OFX>.',
      fixAction: 'Prepended standard 9-line OFX 1.02 Web Connect header block (OFXHEADER:100 / DATA:OFXSGML).',
    });
  } else {
    diagnostics.push({
      id: 'OFX_HEADER_BLOCK',
      checkNumber: 7,
      title: 'OFX 1.02 Web Connect Header Block (OFXHEADER:100)',
      severity: 'PASS',
      lines: [1],
      message: 'Valid OFXHEADER:100 / DATA:OFXSGML header block present.',
      fixAction: 'No patch required.',
    });
  }

  // -------------------------------------------------------------------------
  // Check 8: Account wrapper check (<STMTRS> bank vs <CCSTMTRS> credit card)
  // -------------------------------------------------------------------------
  const ccHeuristic = looksLikeCreditCardContent(parsed);
  let resolvedWrapper = 'CHECKING';
  if (targetWrapperOpt === 'CREDITCARD') {
    resolvedWrapper = 'CREDITCARD';
  } else if (targetWrapperOpt === 'CHECKING' || targetWrapperOpt === 'SAVINGS') {
    resolvedWrapper = targetWrapperOpt;
  } else {
    // KEEP / auto-fix invalid <ACCTTYPE>CREDITCARD inside <BANKACCTFROM>
    if (parsed.detectedWrapper === 'CREDITCARD') {
      resolvedWrapper = 'CREDITCARD';
    } else if (
      parsed.detectedWrapper === 'BANK' &&
      /CREDIT/i.test(parsed.meta.acctType?.value || '')
    ) {
      resolvedWrapper = 'CREDITCARD';
    } else {
      const existingAcctType = (parsed.meta.acctType?.value || '').toUpperCase();
      resolvedWrapper = existingAcctType === 'SAVINGS' ? 'SAVINGS' : 'CHECKING';
    }
  }

  if (parsed.detectedWrapper === 'MISSING' || parsed.detectedWrapper === 'MIXED') {
    diagnostics.push({
      id: 'ACCOUNT_WRAPPER',
      checkNumber: 8,
      title: 'Account Register Wrapper (<STMTRS> Bank vs <CCSTMTRS> Credit Card)',
      severity: 'ERROR',
      lines: [parsed.wrapperLine],
      message: 'Missing or conflicting <STMTRS> / <CCSTMTRS> account message wrapper.',
      fixAction: `Wrapped statement cleanly in ${resolvedWrapper === 'CREDITCARD' ? '<CREDITCARDMSGSRSV1><CCSTMTRS>' : '<BANKMSGSRSV1><STMTRS>'}.`,
    });
  } else if (parsed.detectedWrapper === 'BANK' && ccHeuristic) {
    diagnostics.push({
      id: 'ACCOUNT_WRAPPER',
      checkNumber: 8,
      title: 'Account Register Wrapper (<STMTRS> Bank vs <CCSTMTRS> Credit Card)',
      severity: 'WARN',
      lines: [parsed.wrapperLine, parsed.meta.acctType?.line].filter(Boolean),
      message:
        'Credit card indicators detected inside a <BANKMSGSRSV1><STMTRS> checking wrapper (causes QuickBooks "Account type mismatch" when linking to a Credit Card register).',
      fixAction:
        resolvedWrapper === 'CREDITCARD'
          ? 'Switched container from <BANKMSGSRSV1><STMTRS> to <CREDITCARDMSGSRSV1><CCSTMTRS>.'
          : 'Select "Credit Card (<CCSTMTRS>)" in Account Wrapper to switch with 1 click if importing to a Credit Card register.',
    });
  } else if (
    (targetWrapperOpt === 'CREDITCARD' && parsed.detectedWrapper !== 'CREDITCARD') ||
    ((targetWrapperOpt === 'CHECKING' || targetWrapperOpt === 'SAVINGS') &&
      parsed.detectedWrapper === 'CREDITCARD')
  ) {
    diagnostics.push({
      id: 'ACCOUNT_WRAPPER',
      checkNumber: 8,
      title: 'Account Register Wrapper (<STMTRS> Bank vs <CCSTMTRS> Credit Card)',
      severity: 'WARN',
      lines: [parsed.wrapperLine],
      message: `Current file uses ${parsed.detectedWrapper === 'CREDITCARD' ? '<CCSTMTRS>' : '<STMTRS>'}; 1-click switch to ${resolvedWrapper} requested.`,
      fixAction: `Converted account container to ${resolvedWrapper === 'CREDITCARD' ? '<CREDITCARDMSGSRSV1><CCSTMTRS>' : `<BANKMSGSRSV1><STMTRS> (${resolvedWrapper})`}.`,
    });
  } else {
    diagnostics.push({
      id: 'ACCOUNT_WRAPPER',
      checkNumber: 8,
      title: 'Account Register Wrapper (<STMTRS> Bank vs <CCSTMTRS> Credit Card)',
      severity: 'PASS',
      lines: [parsed.wrapperLine],
      message: `Consistent ${parsed.detectedWrapper === 'CREDITCARD' ? 'Credit Card (<CCSTMTRS>)' : 'Bank (<STMTRS>)'} register wrapper.`,
      fixAction: 'No wrapper switch needed.',
    });
  }

  // -------------------------------------------------------------------------
  // Build Repaired OFX 1.02 SGML Web Connect (.QBO)
  // -------------------------------------------------------------------------
  const usedFitIds = new Set();
  for (const [fid, cnt] of fitIdCounts.entries()) {
    if (cnt === 1) usedFitIds.add(fid);
  }
  const collidingSeen = new Map();
  const normalizedTxDates = [];
  let sumCents = 0;

  const repairedTransactions = parsed.transactions.map((trn, idx) => {
    const dtCheck = normalizeOfxDateValue(trn.fields.DTPOSTED, false);
    const dtPosted = dtCheck.valid
      ? dtCheck.normalized
      : dtCheck.repaired || '20260101';
    normalizedTxDates.push(dtPosted.slice(0, 8));

    const cleanedAmtStr = (trn.fields.TRNAMT ?? '0.00').replace(/[^0-9.+-]/g, '');
    const amtNum = Number.isFinite(Number(cleanedAmtStr)) ? Number(cleanedAmtStr) : 0;
    const amtCents = Math.round(amtNum * 100);
    sumCents += amtCents;
    const amtFormatted = (amtCents / 100).toFixed(2);

    const rawCheckNum = unescapeSgmlEntities(trn.fields.CHECKNUM ?? '').trim();
    const cleanCheckNum = rawCheckNum.replace(/[^A-Za-z0-9-]/g, '').slice(0, 12);

    let trnType = (trn.fields.TRNTYPE ?? '').trim().toUpperCase();
    if (!trnType || (amtCents < 0 && CREDIT_TYPES.has(trnType))) {
      trnType = cleanCheckNum ? 'CHECK' : amtCents < 0 ? 'DEBIT' : 'CREDIT';
    } else if (amtCents > 0 && DEBIT_TYPES.has(trnType)) {
      trnType = 'CREDIT';
    } else if (amtCents === 0 && !CREDIT_TYPES.has(trnType) && !DEBIT_TYPES.has(trnType)) {
      trnType = 'OTHER';
    }

    // Safely repair torn entity + 32-char raw slice BEFORE SGML escaping
    const rawNameField = trn.fields.NAME ?? '';
    const rawMemoField = trn.fields.MEMO ?? '';
    const { repaired: untornName } = repairTornEntity(rawNameField, rawMemoField);
    const cleanRawName = stripIllegalControlChars(unescapeSgmlEntities(untornName))
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanRawMemo = stripIllegalControlChars(unescapeSgmlEntities(rawMemoField))
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const fullMerchant =
      cleanRawMemo && cleanRawMemo.length >= cleanRawName.length
        ? cleanRawMemo
        : cleanRawName && cleanRawMemo
          ? `${cleanRawName} - ${cleanRawMemo}`
          : cleanRawName || cleanRawMemo || `Transaction ${idx + 1}`;

    const rawName32 = (cleanRawName || fullMerchant).slice(0, 32).trim() || 'Transaction';

    // Disambiguate colliding/missing FITID while keeping non-colliding FITIDs untouched!
    const origFitId = (trn.fields.FITID ?? '').trim();
    const isOrigValid =
      Boolean(origFitId) &&
      origFitId.length <= 255 &&
      /^[\x21-\x7E]+$/.test(origFitId) &&
      !/[<>]/.test(origFitId);

    let finalFitId = origFitId;
    if (isOrigValid && fitIdCounts.get(origFitId) === 1) {
      finalFitId = origFitId;
    } else if (isOrigValid && (fitIdCounts.get(origFitId) || 0) > 1) {
      const occ = (collidingSeen.get(origFitId) || 0) + 1;
      collidingSeen.set(origFitId, occ);
      if (occ === 1 && !usedFitIds.has(origFitId)) {
        finalFitId = origFitId;
        usedFitIds.add(finalFitId);
      } else {
        let candidate = `${origFitId.slice(0, 240)}-DUP${occ}`;
        let salt = occ;
        while (usedFitIds.has(candidate)) {
          salt += 1;
          candidate = `${origFitId.slice(0, 240)}-DUP${salt}`;
        }
        finalFitId = candidate;
        usedFitIds.add(finalFitId);
      }
    } else {
      const hash = deterministicHexHash(`${dtPosted}|${amtFormatted}|${fullMerchant}|${idx + 1}`);
      let candidate = `SL${dtPosted}${hash}`;
      let salt = 2;
      while (usedFitIds.has(candidate)) {
        candidate = `SL${dtPosted}${hash}-${salt}`;
        salt += 1;
      }
      finalFitId = candidate;
      usedFitIds.add(finalFitId);
    }

    return {
      trnType,
      dtPosted,
      trnAmt: amtFormatted,
      fitId: finalFitId,
      checkNum: cleanCheckNum,
      nameEscaped: escapeOfxSgml(rawName32),
      memoEscaped: escapeOfxSgml(fullMerchant),
      rawName32,
      fullMerchant,
    };
  });

  const sortedDates = [...normalizedTxDates].sort();
  const finalDtStart = dtStartCheck.valid
    ? dtStartCheck.normalized
    : dtStartCheck.repaired || sortedDates[0] || '20260101';
  const finalDtEnd = dtEndCheck.valid
    ? dtEndCheck.normalized
    : dtEndCheck.repaired || sortedDates[sortedDates.length - 1] || finalDtStart;
  const finalDtAsOf = dtAsOfCheck.valid
    ? dtAsOfCheck.normalized
    : dtAsOfCheck.repaired || `${finalDtEnd.slice(0, 8)}120000`;
  const finalCurDef = curValid ? curVal : defaultCurrency;

  const rawBal = (parsed.meta.balAmt?.value ?? '').replace(/[^0-9.+-]/g, '');
  const balCents =
    rawBal && Number.isFinite(Number(rawBal)) ? Math.round(Number(rawBal) * 100) : sumCents;
  const finalBalAmt = (balCents / 100).toFixed(2);

  const cleanAcctId =
    (parsed.meta.acctId?.value ?? 'SHEETLEDGER01').replace(/[^A-Za-z0-9-]/g, '').slice(0, 22) ||
    'SHEETLEDGER01';
  const cleanBankId =
    (parsed.meta.bankId?.value ?? '000000000').replace(/[^0-9A-Za-z]/g, '').slice(0, 9) ||
    '000000000';

  const isCreditCardOut = resolvedWrapper === 'CREDITCARD';

  const headerBlock = [
    'OFXHEADER:100',
    'DATA:OFXSGML',
    'VERSION:102',
    'SECURITY:NONE',
    'ENCODING:UTF-8',
    'CHARSET:NONE',
    'COMPRESSION:NONE',
    'OLDFILEUID:NONE',
    'NEWFILEUID:NONE',
    '',
  ].join('\r\n');

  const acctBlock = isCreditCardOut
    ? `<CCACCTFROM>\r\n<ACCTID>${cleanAcctId}</ACCTID>\r\n</CCACCTFROM>`
    : `<BANKACCTFROM>\r\n<BANKID>${cleanBankId}</BANKID>\r\n<ACCTID>${cleanAcctId}</ACCTID>\r\n<ACCTTYPE>${resolvedWrapper}</ACCTTYPE>\r\n</BANKACCTFROM>`;

  const msgOpen = isCreditCardOut
    ? '<CREDITCARDMSGSRSV1>\r\n<CCSTMTTRNRS>\r\n<TRNUID>1001</TRNUID>\r\n<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>\r\n<CCSTMTRS>'
    : '<BANKMSGSRSV1>\r\n<STMTTRNRS>\r\n<TRNUID>1001</TRNUID>\r\n<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>\r\n<STMTRS>';

  const msgClose = isCreditCardOut
    ? '</CCSTMTRS>\r\n</CCSTMTTRNRS>\r\n</CREDITCARDMSGSRSV1>'
    : '</STMTRS>\r\n</STMTTRNRS>\r\n</BANKMSGSRSV1>';

  const trnBlocksText = repairedTransactions
    .map((t) => {
      const lines = [
        '<STMTTRN>',
        `<TRNTYPE>${t.trnType}</TRNTYPE>`,
        `<DTPOSTED>${t.dtPosted}</DTPOSTED>`,
        `<TRNAMT>${t.trnAmt}</TRNAMT>`,
        `<FITID>${t.fitId}</FITID>`,
      ];
      if (t.checkNum) lines.push(`<CHECKNUM>${escapeOfxSgml(t.checkNum)}</CHECKNUM>`);
      lines.push(`<NAME>${t.nameEscaped}</NAME>`);
      lines.push(`<MEMO>${t.memoEscaped}</MEMO>`);
      lines.push('</STMTTRN>');
      return lines.join('\r\n');
    })
    .join('\r\n');

  const repairedQbo = [
    headerBlock,
    '<OFX>',
    '<SIGNONMSGSRSV1>',
    '<SONRS>',
    '<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>',
    `<DTSERVER>${finalDtAsOf}</DTSERVER>`,
    '<LANGUAGE>ENG</LANGUAGE>',
    `<INTU.BID>${targetBid}</INTU.BID>`,
    '</SONRS>',
    '</SIGNONMSGSRSV1>',
    msgOpen,
    `<CURDEF>${finalCurDef}</CURDEF>`,
    acctBlock,
    '<BANKTRANLIST>',
    `<DTSTART>${finalDtStart}</DTSTART>`,
    `<DTEND>${finalDtEnd}</DTEND>`,
    trnBlocksText,
    '</BANKTRANLIST>',
    '<LEDGERBAL>',
    `<BALAMT>${finalBalAmt}</BALAMT>`,
    `<DTASOF>${finalDtAsOf}</DTASOF>`,
    '</LEDGERBAL>',
    msgClose,
    '</OFX>',
  ].join('\r\n');

  const errorCount = diagnostics.filter((d) => d.severity === 'ERROR').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'WARN').length;
  const passCount = diagnostics.filter((d) => d.severity === 'PASS').length;

  const diffSummary = buildQboDiffSummary(parsed, repairedTransactions, {
    targetBid,
    finalCurDef,
    finalDtStart,
    finalDtEnd,
    finalDtAsOf,
    resolvedWrapper,
  });

  return {
    summary: {
      transactionCount: repairedTransactions.length,
      errorCount,
      warnCount,
      passCount,
      detectedWrapper: parsed.detectedWrapper,
      outputWrapper: isCreditCardOut ? 'CREDITCARD' : resolvedWrapper,
      currency: finalCurDef,
      intuBid: targetBid,
      isCleanOriginal: errorCount === 0 && warnCount === 0,
    },
    diagnostics,
    diffSummary,
    repairedTransactions,
    repairedQbo,
  };
}

export function buildQboDiffSummary(parsed, repairedTransactions, metaOut) {
  const diffs = [];

  if (!parsed.hasOfxHeader100 || !parsed.hasDataSgml) {
    diffs.push({
      scope: 'Header',
      line: 1,
      before: parsed.isXml2 ? '<?OFX OFXHEADER="200"...?>' : '(Missing OFXHEADER:100 block)',
      after: 'OFXHEADER:100 / DATA:OFXSGML / VERSION:102',
      reason: 'Required OFX 1.02 Web Connect header',
    });
  }

  const origBid = parsed.meta.intuBid?.value ?? '(Missing <INTU.BID>)';
  if (origBid !== metaOut.targetBid && !(/^\d{4,5}$/.test(origBid) && !/^0+$/.test(origBid))) {
    diffs.push({
      scope: 'Sign-On (<SONRS>)',
      line: parsed.meta.intuBid?.line || parsed.ofxStartLine || 1,
      before: parsed.meta.intuBid ? `<INTU.BID>${origBid}` : '(Missing <INTU.BID>)',
      after: `<INTU.BID>${metaOut.targetBid}</INTU.BID>`,
      reason: 'Authorize QuickBooks Web Connect institution check',
    });
  }

  const wantCc = metaOut.resolvedWrapper === 'CREDITCARD';
  if ((wantCc && parsed.detectedWrapper !== 'CREDITCARD') || (!wantCc && parsed.detectedWrapper !== 'BANK')) {
    diffs.push({
      scope: 'Account Wrapper',
      line: parsed.wrapperLine,
      before: parsed.detectedWrapper === 'CREDITCARD' ? '<CCSTMTRS>' : parsed.detectedWrapper === 'BANK' ? '<STMTRS>' : '(Missing)',
      after: wantCc ? '<CREDITCARDMSGSRSV1><CCSTMTRS>' : `<BANKMSGSRSV1><STMTRS> (${metaOut.resolvedWrapper})`,
      reason: 'Match QuickBooks register type',
    });
  }

  if ((parsed.meta.dtAsOf?.value ?? '') !== metaOut.finalDtAsOf) {
    const dtCheck = normalizeOfxDateValue(parsed.meta.dtAsOf?.value, true);
    if (!dtCheck.valid) {
      diffs.push({
        scope: 'Ledger Balance',
        line: parsed.meta.dtAsOf?.line || 1,
        before: parsed.meta.dtAsOf ? `<DTASOF>${parsed.meta.dtAsOf.value}` : '(Missing <DTASOF>)',
        after: `<DTASOF>${metaOut.finalDtAsOf}</DTASOF>`,
        reason: 'Strict OFX digit timestamp',
      });
    }
  }

  parsed.transactions.forEach((trn, i) => {
    const rep = repairedTransactions[i];
    if (!rep) return;

    const origName = trn.fields.NAME ?? '';
    if (origName !== rep.nameEscaped) {
      diffs.push({
        scope: `Tx #${i + 1} <NAME>`,
        line: trn.fieldLines.NAME || trn.startLine,
        before: `<NAME>${origName}`,
        after: `<NAME>${rep.nameEscaped}</NAME>`,
        reason: '32-char pre-escape slice & OL-222 entity fix',
      });
    }

    const origFitId = (trn.fields.FITID ?? '').trim();
    if (origFitId !== rep.fitId) {
      diffs.push({
        scope: `Tx #${i + 1} <FITID>`,
        line: trn.fieldLines.FITID || trn.startLine,
        before: origFitId ? `<FITID>${origFitId}` : '(Missing <FITID>)',
        after: `<FITID>${rep.fitId}</FITID>`,
        reason: 'Disambiguate duplicate/invalid FITID',
      });
    }

    const origType = (trn.fields.TRNTYPE ?? '').trim().toUpperCase();
    if (origType !== rep.trnType) {
      diffs.push({
        scope: `Tx #${i + 1} <TRNTYPE>`,
        line: trn.fieldLines.TRNTYPE || trn.startLine,
        before: `<TRNTYPE>${origType || '(empty)'} (${rep.trnAmt})`,
        after: `<TRNTYPE>${rep.trnType}</TRNTYPE>`,
        reason: 'Align <TRNTYPE> with <TRNAMT> sign',
      });
    }
  });

  return diffs;
}

export const QBO_SAMPLE_FIXTURES = {
  OL222_BROKEN: {
    label: 'Broken OL-222, Torn Entity & Credit-Card Wrapper Sample',
    fileName: 'amex-platinum-broken-ol222.qbo',
    content: [
      '<OFX>',
      '<SIGNONMSGSRSV1>',
      '<SONRS>',
      '<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>',
      '<DTSERVER>2026-12-31</DTSERVER>',
      '<LANGUAGE>ENG</LANGUAGE>',
      '<INTU.BID>3000</INTU.BID>',
      '</SONRS>',
      '</SIGNONMSGSRSV1>',
      '<BANKMSGSRSV1>',
      '<STMTTRNRS>',
      '<TRNUID>1001</TRNUID>',
      '<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>',
      '<STMTRS>',
      '<CURDEF>USD</CURDEF>',
      '<BANKACCTFROM>',
      '<BANKID>021000021</BANKID>',
      '<ACCTID>AMEX-PLATINUM-9014</ACCTID>',
      '<ACCTTYPE>CREDITCARD</ACCTTYPE>',
      '</BANKACCTFROM>',
      '<BANKTRANLIST>',
      '<DTSTART>2026-12-01</DTSTART>',
      '<DTEND>2026-12-31</DTEND>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT',
      '<DTPOSTED>20261214',
      '<TRNAMT>-148.90',
      '<FITID>AMEX20261214001',
      '<NAME>AT&T WIRELESS *BILL PAY',
      '<MEMO>AT&T WIRELESS *BILL PAY DALLAS TX',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>CREDIT',
      '<DTPOSTED>20261218',
      '<TRNAMT>-1249.00',
      '<FITID>AMEX20261218002',
      '<NAME>B&H PHOTO & VIDEO <NYC>',
      '<MEMO>B&H PHOTO & VIDEO <NYC> 420 9TH AVE',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT',
      '<DTPOSTED>20261222',
      '<TRNAMT>-84.50',
      '<FITID>AMEX20261222003',
      '<NAME>12345678901234567890123456789&am',
      '<MEMO>12345678901234567890123456789&amp;CO INDUSTRIAL SUPPLY LLC',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT',
      '<DTPOSTED>20261228',
      '<TRNAMT>1482.40',
      '<FITID>AMEX20261228004',
      '<NAME>AUTOPAY PAYMENT - THANK YOU',
      '<MEMO>AUTOPAY PAYMENT - THANK YOU',
      '</STMTTRN>',
      '</BANKTRANLIST>',
      '<LEDGERBAL>',
      '<BALAMT>-412.50',
      '<DTASOF>12/31/2026',
      '</LEDGERBAL>',
      '</STMTRS>',
      '</STMTTRNRS>',
      '</BANKMSGSRSV1>',
      '</OFX>',
    ].join('\r\n'),
  },
  MISSING_BID_AND_TWIN_FITID: {
    label: 'Missing INTU.BID & Silent Twin FITID Drop Sample',
    fileName: 'barclays-checking-missing-bid-dup-fitid.qbo',
    content: [
      'OFXHEADER:100',
      'DATA:OFXSGML',
      'VERSION:102',
      'SECURITY:NONE',
      'ENCODING:UTF-8',
      'CHARSET:NONE',
      'COMPRESSION:NONE',
      'OLDFILEUID:NONE',
      'NEWFILEUID:NONE',
      '',
      '<OFX>',
      '<SIGNONMSGSRSV1>',
      '<SONRS>',
      '<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>',
      '<DTSERVER>20261231120000</DTSERVER>',
      '<LANGUAGE>ENG</LANGUAGE>',
      '</SONRS>',
      '</SIGNONMSGSRSV1>',
      '<BANKMSGSRSV1>',
      '<STMTTRNRS>',
      '<TRNUID>1001</TRNUID>',
      '<STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS>',
      '<STMTRS>',
      '<BANKACCTFROM>',
      '<BANKID>200000</BANKID>',
      '<ACCTID>BARCLAYS-8821</ACCTID>',
      '<ACCTTYPE>CHECKING</ACCTTYPE>',
      '</BANKACCTFROM>',
      '<BANKTRANLIST>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT</TRNTYPE>',
      '<DTPOSTED>20261229</DTPOSTED>',
      '<TRNAMT>-2.80</TRNAMT>',
      '<FITID>20261229-280-TFL</FITID>',
      '<NAME>TFL TRAVEL CHARGE LONDON</NAME>',
      '<MEMO>TFL TRAVEL CHARGE MORNING COMMUTE</MEMO>',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT</TRNTYPE>',
      '<DTPOSTED>20261229</DTPOSTED>',
      '<TRNAMT>-2.80</TRNAMT>',
      '<FITID>20261229-280-TFL</FITID>',
      '<NAME>TFL TRAVEL CHARGE LONDON</NAME>',
      '<MEMO>TFL TRAVEL CHARGE EVENING RETURN</MEMO>',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>DEBIT</TRNTYPE>',
      '<DTPOSTED>20261230</DTPOSTED>',
      '<TRNAMT>-64.25</TRNAMT>',
      '<FITID>20261230-6425-MS</FITID>',
      '<NAME>MARKS AND SPENCER FOODHALL LONDON BRIDGE STATION</NAME>',
      '</STMTTRN>',
      '<STMTTRN>',
      '<TRNTYPE>CREDIT</TRNTYPE>',
      '<DTPOSTED>20261231</DTPOSTED>',
      '<TRNAMT>2450.00</TRNAMT>',
      '<FITID>20261231-245000-INV</FITID>',
      '<NAME>FASTER PAYMENT CLIENT INV 104</NAME>',
      '<MEMO>FASTER PAYMENT CLIENT INV 104</MEMO>',
      '</STMTTRN>',
      '</BANKTRANLIST>',
      '<LEDGERBAL>',
      '<BALAMT>8410.15</BALAMT>',
      '<DTASOF>20261231120000</DTASOF>',
      '</LEDGERBAL>',
      '</STMTRS>',
      '</STMTTRNRS>',
      '</BANKMSGSRSV1>',
      '</OFX>',
    ].join('\r\n'),
  },
};
