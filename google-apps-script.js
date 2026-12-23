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
  NOTIFICATION_EMAIL: 'Vanterraifs@gmail.com',
  NOTIFICATION_SUBJECT: 'New Website Enquiry Received \u2013 VANTERRA',
  FAILED_EMAIL_QUEUE_KEY: 'VANTERRA_FAILED_EMAIL_QUEUE',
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

    // 7. Append row safely with formula-injection protection and confirm insertion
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

    const rowsBefore = sheet.getLastRow();
    sheet.appendRow(rowValues);
    SpreadsheetApp.flush();
    if (sheet.getLastRow() <= rowsBefore) {
      throw new Error('Spreadsheet row insertion could not be confirmed.');
    }

    // 8. Send Gmail notification ONLY after confirmed spreadsheet insertion
    const notificationLead = {
      leadId: leadId,
      istTimestamp: istTimestamp,
      fullName: validated.fullName,
      companyName: validated.companyName,
      emailAddress: validated.emailAddress,
      phoneNumber: validated.phoneNumber,
      serviceInterest: validated.serviceInterest,
      sector: validated.sector,
      message: validated.message,
      status: CONFIG.DEFAULT_STATUS,
      source: CONFIG.DEFAULT_SOURCE
    };

    let emailSent = false;
    let emailStatus = 'failed';
    try {
      sendLeadNotificationEmail(notificationLead);
      emailSent = true;
      emailStatus = 'sent';
    } catch (emailErr) {
      emailSent = false;
      emailStatus = 'failed';
      console.error(
        'Lead saved (' + leadId + ') but Gmail notification failed:',
        emailErr && emailErr.message ? emailErr.message : emailErr
      );
      queueFailedNotification(notificationLead);
    }

    return buildJsonResponse({
      ok: true,
      leadSaved: true,
      submissionId: submissionId,
      leadId: leadId,
      emailSent: emailSent,
      emailStatus: emailStatus
    });

  } catch (err) {
    // Log internally only; never expose internal details or sheet IDs to visitors
    console.error('Lead submission error:', err && err.message ? err.message : err);
    return buildJsonResponse({
      ok: false,
      leadSaved: false,
      submissionId: submissionId,
      emailSent: false,
      emailStatus: 'not_attempted',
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
 * Send branded corporate HTML lead notification to Vanterra's official Gmail.
 */
function sendLeadNotificationEmail(lead) {
  const htmlBody = buildLeadNotificationHtml(lead);
  const plainBody = buildLeadNotificationText(lead);

  MailApp.sendEmail({
    to: CONFIG.NOTIFICATION_EMAIL,
    subject: CONFIG.NOTIFICATION_SUBJECT,
    replyTo: lead.emailAddress,
    name: 'VANTERRA Website Enquiry',
    body: plainBody,
    htmlBody: htmlBody
  });
}

/**
 * Build responsive HTML notification email using Deep Navy (#172F4D),
 * Primary Blue (#244B78), and crisp White (#FFFFFF).
 */
function buildLeadNotificationHtml(lead) {
  const sectorRow = lead.sector
    ? '<tr>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;width:36%;background-color:#F5F8FC;">Facility Sector</td>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;">' + escapeHtml(lead.sector) + '</td>' +
      '</tr>'
    : '';

  const companyDisplay = lead.companyName ? escapeHtml(lead.companyName) : 'Not provided';
  const safeMessageHtml = escapeHtml(lead.message).replace(/\n/g, '<br>');

  return (
    '<!DOCTYPE html>' +
    '<html><body style="margin:0;padding:0;background-color:#E7EEF6;font-family:Arial,Helvetica,sans-serif;color:#263342;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#E7EEF6;padding:24px 12px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#FFFFFF;border:1px solid #C2D3E5;border-top:5px solid #244B78;">' +
    '<tr><td style="background-color:#172F4D;padding:22px 24px;color:#FFFFFF;">' +
    '<div style="font-size:12px;font-weight:700;letter-spacing:2.5px;color:#AFC4DA;text-transform:uppercase;">VANTERRA</div>' +
    '<h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#FFFFFF;">NEW WEBSITE ENQUIRY</h1>' +
    '</td></tr>' +
    '<tr><td style="padding:22px 24px;">' +
    '<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#263342;">A new enquiry has been submitted on the Vanterra website and saved in Google Sheets.</p>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #DCE6F0;font-size:14px;">' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;width:36%;background-color:#F5F8FC;">Lead ID</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#244B78;font-weight:700;">' + escapeHtml(lead.leadId) + '</td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Submission Date &amp; Time (IST)</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;">' + escapeHtml(lead.istTimestamp) + '</td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Customer Name</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;font-weight:600;">' + escapeHtml(lead.fullName) + '</td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Company Name</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;">' + companyDisplay + '</td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Phone Number</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;"><a href="tel:' + escapeHtml(lead.phoneNumber) + '" style="color:#244B78;font-weight:600;text-decoration:none;">' + escapeHtml(lead.phoneNumber) + '</a></td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Email Address</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;"><a href="mailto:' + escapeHtml(lead.emailAddress) + '" style="color:#244B78;font-weight:600;text-decoration:none;">' + escapeHtml(lead.emailAddress) + '</a></td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Service Interested In</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;">' + escapeHtml(lead.serviceInterest) + '</td></tr>' +
    sectorRow +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;vertical-align:top;background-color:#F5F8FC;">Message</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;line-height:1.55;">' + safeMessageHtml + '</td></tr>' +
    '<tr><td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Source</td>' +
    '<td style="padding:10px 14px;border-bottom:1px solid #DCE6F0;color:#263342;">' + escapeHtml(lead.source) + '</td></tr>' +
    '<tr><td style="padding:10px 14px;font-weight:700;color:#172F4D;background-color:#F5F8FC;">Lead Status</td>' +
    '<td style="padding:10px 14px;color:#244B78;font-weight:700;">' + escapeHtml(lead.status) + '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    '<tr><td style="background-color:#172F4D;padding:14px 24px;font-size:12px;color:#AFC4DA;">' +
    'VANTERRA \u2014 Integrated Facility Services | Automated Website Lead Notification' +
    '</td></tr>' +
    '</table>' +
    '</td></tr></table></body></html>'
  );
}

/**
 * Plain-text fallback body for email clients that disable HTML rendering.
 */
function buildLeadNotificationText(lead) {
  const lines = [
    'VANTERRA - NEW WEBSITE ENQUIRY',
    '========================================',
    'Lead ID: ' + lead.leadId,
    'Submission Date & Time (IST): ' + lead.istTimestamp,
    'Customer Name: ' + lead.fullName,
    'Company Name: ' + (lead.companyName || 'Not provided'),
    'Phone Number: ' + lead.phoneNumber,
    'Email Address: ' + lead.emailAddress,
    'Service Interested In: ' + lead.serviceInterest
  ];
  if (lead.sector) {
    lines.push('Facility Sector: ' + lead.sector);
  }
  lines.push(
    'Message:',
    lead.message,
    '----------------------------------------',
    'Source: ' + lead.source,
    'Lead Status: ' + lead.status
  );
  return lines.join('\n');
}

/**
 * Escape HTML special characters so customer text cannot inject markup.
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely store failed notification payloads in ScriptProperties so they can
 * be retried later without creating duplicate spreadsheet rows.
 */
function queueFailedNotification(lead) {
  try {
    const props = PropertiesService.getScriptProperties();
    const existingRaw = props.getProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY);
    const queue = existingRaw ? JSON.parse(existingRaw) : [];
    const list = Array.isArray(queue) ? queue : [];
    list.push(lead);
    if (list.length > 25) {
      list.splice(0, list.length - 25);
    }
    props.setProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY, JSON.stringify(list));
  } catch (queueErr) {
    console.error('Unable to queue failed notification:', queueErr && queueErr.message ? queueErr.message : queueErr);
  }
}

/**
 * Manual / time-triggered safe retry helper for any queued failed notifications.
 */
function retryFailedLeadNotifications() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY);
  if (!raw) {
    console.log('No failed email notifications pending retry.');
    return { retried: 0, remaining: 0 };
  }

  const queue = JSON.parse(raw);
  if (!Array.isArray(queue) || queue.length === 0) {
    props.deleteProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY);
    return { retried: 0, remaining: 0 };
  }

  const stillFailing = [];
  let retried = 0;

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    try {
      sendLeadNotificationEmail(item);
      retried += 1;
    } catch (err) {
      console.error('Retry failed for lead ' + (item && item.leadId ? item.leadId : '?') + ':', err && err.message ? err.message : err);
      stillFailing.push(item);
    }
  }

  if (stillFailing.length > 0) {
    props.setProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY, JSON.stringify(stillFailing));
  } else {
    props.deleteProperty(CONFIG.FAILED_EMAIL_QUEUE_KEY);
  }

  return { retried: retried, remaining: stillFailing.length };
}

/**
 * Run this once inside the Google Apps Script editor to grant MailApp OAuth
 * permission before publishing a new Web App deployment version.
 */
function authorizeMailPermissions() {
  const remainingQuota = MailApp.getRemainingDailyQuota();
  console.log('MailApp authorized. Remaining daily quota:', remainingQuota);
  return remainingQuota;
}

/**
 * Return structured JSON response via ContentService (CORS-enabled by Google Apps Script).
 */
function buildJsonResponse(payload) {
  const body = {
    ok: Boolean(payload.ok),
    leadSaved: Boolean(payload.leadSaved),
    submissionId: payload.submissionId || '',
    leadId: payload.leadId || '',
    emailSent: Boolean(payload.emailSent),
    emailStatus: payload.emailStatus || 'not_attempted',
    errorCode: payload.errorCode || ''
  };
  if (payload.message) {
    body.message = payload.message;
  }
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
