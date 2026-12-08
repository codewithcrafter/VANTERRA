/**
 * ============================================================================
 * VANTERRA — Integrated Facility Services
 * Google Apps Script Backend for Website Leads (Google Sheets Integration)
 * ============================================================================
 *
 * Deployment Instructions:
 * 1. Open Google Sheets and create a spreadsheet named:
 *    "Vanterra – Website Leads"
 * 2. Copy the Spreadsheet ID from its URL:
 *    https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit
 * 3. Paste the ID into CONFIG.SPREADSHEET_ID below.
 * 4. Deploy as Web App:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the resulting Web App URL (/exec) into js/main.js -> GOOGLE_APPS_SCRIPT_URL.
 */

const CONFIG = {
  SPREADSHEET_ID: 'YOUR_GOOGLE_SPREADSHEET_ID_HERE',
  SHEET_NAME: 'Website Leads',
  TIMEZONE: 'Asia/Kolkata',
  DEFAULT_STATUS: 'New',
  DEFAULT_SOURCE: 'Website Contact Form',
  /**
   * Restrict postMessage targetOrigin in production by listing your live site
   * origin(s), e.g. ['https://www.vanterraservices.com', 'http://localhost:8765'].
   * Keep '*' in the array only during initial testing if needed.
   */
  ALLOWED_CLIENT_ORIGINS: ['*'],
  ALLOWED_SERVICES: [
    '01. Manpower Services',
    '02. Security Services',
    '03. Fire & Safety Services',
    '04. Integrated Facility Management',
    '05. Housekeeping & Cleaning Services',
    '06. Engineering & Maintenance Services',
    '07. Building Construction & Infrastructure Development'
  ]
};

const HEADERS = [
  'Lead ID',
  'Date & Time',
  'Full Name',
  'Company Name',
  'Email Address',
  'Phone Number',
  'Service Interested In',
  'Message',
  'Lead Status',
  'Source'
];

/**
 * Block GET requests from reading any spreadsheet data.
 */
function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, message: 'Method not allowed.' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Handle POST form submissions from the hidden iframe on contact.html
 * and respond via postMessage to the parent window.
 */
function doPost(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const submissionId = normalizeSingleLine(params.submissionId || '', 80);
  const clientOrigin = resolveTargetOrigin(params.clientOrigin || '');

  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    // 1. Honeypot spam protection (must be empty)
    if (params.website && String(params.website).trim() !== '') {
      return buildIframeResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'INVALID_REQUEST'
      }, clientOrigin);
    }

    // 2. Server-side validation
    const validated = validatePayload(params);
    if (!validated.valid) {
      return buildIframeResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'VALIDATION_FAILED'
      }, clientOrigin);
    }

    // 3. Acquire LockService to prevent simultaneous write conflicts
    lock.waitLock(15000);
    lockAcquired = true;

    // 4. Prevent duplicate processing of the same submissionId
    const cache = CacheService.getScriptCache();
    if (submissionId) {
      const cacheKey = 'sub_' + submissionId;
      if (cache.get(cacheKey)) {
        return buildIframeResponse({
          ok: true,
          submissionId: submissionId,
          duplicateIgnored: true
        }, clientOrigin);
      }
      cache.put(cacheKey, '1', 600);
    }

    // 5. Open spreadsheet and ensure header row exists
    if (!CONFIG.SPREADSHEET_ID || CONFIG.SPREADSHEET_ID === 'YOUR_GOOGLE_SPREADSHEET_ID_HERE') {
      throw new Error('SPREADSHEET_ID is not configured.');
    }

    const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    const sheet = getOrInitializeSheet(spreadsheet);

    // 6. Generate unique Lead ID & IST timestamp
    const now = new Date();
    const istTimestamp = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' IST';
    const leadId = generateLeadId(now);

    const combinedMessage = validated.sector
      ? '[Sector: ' + validated.sector + ']\n\n' + validated.message
      : validated.message;

    // 7. Append row safely with formula-injection protection
    const rowValues = [
      leadId,
      istTimestamp,
      sanitizeForSheet(validated.fullName),
      sanitizeForSheet(validated.companyName),
      sanitizeForSheet(validated.emailAddress),
      sanitizeForSheet(validated.phoneNumber),
      sanitizeForSheet(validated.serviceInterest),
      sanitizeForSheet(combinedMessage),
      CONFIG.DEFAULT_STATUS,
      CONFIG.DEFAULT_SOURCE
    ];

    sheet.appendRow(rowValues);

    return buildIframeResponse({
      ok: true,
      submissionId: submissionId,
      leadId: leadId
    }, clientOrigin);

  } catch (err) {
    // Log internally only; never expose internal details or sheet IDs to visitors
    console.error('Lead submission error:', err && err.message ? err.message : err);
    return buildIframeResponse({
      ok: false,
      submissionId: submissionId,
      errorCode: 'SERVER_ERROR'
    }, clientOrigin);
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

/**
 * Validate and normalize all incoming form fields on the server.
 */
function validatePayload(params) {
  const fullName = normalizeSingleLine(params.fullName || '', 120);
  const companyName = normalizeSingleLine(params.companyName || '', 160);
  const emailAddress = normalizeSingleLine(params.emailAddress || '', 160);
  const phoneNumber = normalizeSingleLine(params.phoneNumber || '', 30);
  const serviceInterest = normalizeSingleLine(params.serviceInterest || '', 120);
  const sector = normalizeSingleLine(params.propertySector || '', 80);
  const message = normalizeMultiline(params.enquiryMessage || '', 1500);

  if (fullName.length < 2 || companyName.length < 2) {
    return { valid: false };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(emailAddress)) {
    return { valid: false };
  }

  const digitsOnly = phoneNumber.replace(/[\s\-+()]/g, '');
  if (!/^\d{7,15}$/.test(digitsOnly)) {
    return { valid: false };
  }

  if (CONFIG.ALLOWED_SERVICES.indexOf(serviceInterest) === -1) {
    return { valid: false };
  }

  if (message.length < 10) {
    return { valid: false };
  }

  return {
    valid: true,
    fullName: fullName,
    companyName: companyName,
    emailAddress: emailAddress,
    phoneNumber: phoneNumber,
    serviceInterest: serviceInterest,
    sector: sector,
    message: message
  };
}

/**
 * Retrieve target sheet or create & initialize header columns cleanly.
 */
function getOrInitializeSheet(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    const sheets = spreadsheet.getSheets();
    if (sheets.length === 1 && sheets[0].getLastRow() === 0) {
      sheet = sheets[0];
      sheet.setName(CONFIG.SHEET_NAME);
    } else {
      sheet = spreadsheet.insertSheet(CONFIG.SHEET_NAME);
    }
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#172F4D');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Generate unique Lead ID in format VAN-YYYYMMDD-XXXXXX
 */
function generateLeadId(dateObj) {
  const datePart = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'yyyyMMdd');
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return 'VAN-' + datePart + '-' + randomPart;
}

/**
 * Normalize single-line fields while preserving normal special characters.
 */
function normalizeSingleLine(value, maxLen) {
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Preserve multiline formatting and special characters while normalizing CRLF.
 */
function normalizeMultiline(value, maxLen) {
  return String(value)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .slice(0, maxLen);
}

/**
 * Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
 * while preserving readable text (such as +91 phone numbers).
 */
function sanitizeForSheet(value) {
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

/**
 * Resolve safe postMessage targetOrigin from CONFIG.ALLOWED_CLIENT_ORIGINS.
 */
function resolveTargetOrigin(requestedOrigin) {
  const clean = String(requestedOrigin || '').trim();
  if (CONFIG.ALLOWED_CLIENT_ORIGINS.indexOf('*') !== -1) {
    return /^https?:\/\/[^/]+$/i.test(clean) ? clean : '*';
  }
  if (CONFIG.ALLOWED_CLIENT_ORIGINS.indexOf(clean) !== -1) {
    return clean;
  }
  return CONFIG.ALLOWED_CLIENT_ORIGINS[0] || '*';
}

/**
 * Build minimal HTML response inside the hidden iframe that posts
 * structured acknowledgement back to the parent window.
 */
function buildIframeResponse(payload, targetOrigin) {
  const safePayload = JSON.stringify({
    type: 'VANTERRA_LEAD_RESPONSE',
    ok: Boolean(payload.ok),
    submissionId: payload.submissionId || '',
    leadId: payload.leadId || '',
    errorCode: payload.errorCode || ''
  });
  const safeOrigin = JSON.stringify(targetOrigin || '*');

  const html =
    '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>' +
    '<script>' +
    '(function(){' +
    'var data=' + safePayload + ';' +
    'var target=' + safeOrigin + ';' +
    'try{if(window.parent&&window.parent!==window){window.parent.postMessage(data,target);}}catch(e){}' +
    '})();' +
    '</script>' +
    '</body></html>';

  return HtmlService
    .createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
