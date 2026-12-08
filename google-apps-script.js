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
  return buildJsonResponse({
    ok: false,
    message: 'Method not allowed.'
  });
}

/**
 * Handle POST form submissions via CORS-compatible ContentService JSON
 * and append validated leads into Google Sheets.
 */
function doPost(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const submissionId = normalizeSingleLine(params.submissionId || '', 80);

  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    // 1. Honeypot spam protection (must be empty)
    if (params.website && String(params.website).trim() !== '') {
      return buildJsonResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'INVALID_REQUEST'
      });
    }

    // 2. Server-side validation
    const validated = validatePayload(params);
    if (!validated.valid) {
      return buildJsonResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'VALIDATION_FAILED'
      });
    }

    // 3. Acquire LockService to prevent simultaneous write conflicts
    lock.waitLock(15000);
    lockAcquired = true;

    // 4. Require submissionId & prevent duplicate processing
    if (!submissionId || submissionId.length < 8) {
      return buildJsonResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'INVALID_SUBMISSION_ID'
      });
    }

    const cache = CacheService.getScriptCache();
    const cacheKey = 'sub_' + submissionId;
    if (cache.get(cacheKey)) {
      return buildJsonResponse({
        ok: false,
        submissionId: submissionId,
        errorCode: 'DUPLICATE_SUBMISSION'
      });
    }
    cache.put(cacheKey, '1', 600);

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
    SpreadsheetApp.flush();

    return buildJsonResponse({
      ok: true,
      submissionId: submissionId,
      leadId: leadId
    });

  } catch (err) {
    // Log internally only; never expose internal details or sheet IDs to visitors
    console.error('Lead submission error:', err && err.message ? err.message : err);
    return buildJsonResponse({
      ok: false,
      submissionId: submissionId,
      errorCode: 'SERVER_ERROR'
    });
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
 * Return structured JSON response via ContentService (CORS-enabled by Google Apps Script).
 */
function buildJsonResponse(payload) {
  const body = {
    ok: Boolean(payload.ok),
    submissionId: payload.submissionId || '',
    leadId: payload.leadId || '',
    errorCode: payload.errorCode || ''
  };
  if (payload.message) {
    body.message = payload.message;
  }
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
