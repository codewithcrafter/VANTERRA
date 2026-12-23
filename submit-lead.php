<?php
/**
 * ============================================================================
 * VANTERRA — Integrated Facility Services
 * Same-Origin PHP Proxy for Google Apps Script Lead Submission
 * Hostinger Shared Hosting Endpoint (/submit-lead.php)
 * ============================================================================
 */

declare(strict_types=1);

ini_set('display_errors', '0');

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

/**
 * Server-side Google Apps Script Web App URL (never exposed to browser JS).
 */
const VANTERRA_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzifnt0E_8vUXnXSVfJTG_YjbhB0yjPqeMXyuabKruVEV4eqPQncNffsiX4SXKMNX6Ukw/exec';

const ALLOWED_SERVICES = [
    '01. Manpower Services',
    '02. Security Services',
    '03. Fire & Safety Services',
    '04. Integrated Facility Management',
    '05. Housekeeping & Cleaning Services',
    '06. Engineering & Maintenance Services',
    '07. Building Construction & Infrastructure Development',
];

/**
 * Emit a structured JSON response and exit cleanly.
 */
function respondJson(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Normalize single-line inputs while preserving standard punctuation.
 */
function cleanSingleLine(string $value, int $maxLength): string
{
    $normalized = preg_replace('/[\r\n]+/', ' ', $value) ?? '';
    $trimmed = trim($normalized);
    return function_exists('mb_substr') ? mb_substr($trimmed, 0, $maxLength, 'UTF-8') : substr($trimmed, 0, $maxLength);
}

/**
 * Normalize multiline inputs while preserving line breaks and special characters.
 */
function cleanMultiline(string $value, int $maxLength): string
{
    $normalized = str_replace(["\r\n", "\r"], "\n", $value);
    $trimmed = trim($normalized);
    return function_exists('mb_substr') ? mb_substr($trimmed, 0, $maxLength, 'UTF-8') : substr($trimmed, 0, $maxLength);
}

// 1. Accept POST requests only
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respondJson(405, [
        'ok' => false,
        'errorCode' => 'METHOD_NOT_ALLOWED',
        'message' => 'Method not allowed.',
    ]);
}

// 2. Parse JSON body or standard form POST body
$input = $_POST;
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $rawBody = file_get_contents('php://input');
    $decodedBody = is_string($rawBody) ? json_decode($rawBody, true) : null;
    if (!is_array($decodedBody)) {
        respondJson(400, [
            'ok' => false,
            'errorCode' => 'INVALID_JSON',
            'message' => 'Invalid request payload.',
        ]);
    }
    $input = $decodedBody;
}

// 3. Honeypot spam protection
$honeypot = isset($input['website']) ? trim((string) $input['website']) : '';
if ($honeypot !== '') {
    respondJson(400, [
        'ok' => false,
        'errorCode' => 'INVALID_REQUEST',
        'message' => 'Unable to process enquiry.',
    ]);
}

// 4. Server-side validation of all required fields
$submissionId = cleanSingleLine((string) ($input['submissionId'] ?? ''), 80);
$fullName = cleanSingleLine((string) ($input['fullName'] ?? ''), 120);
$companyName = cleanSingleLine((string) ($input['companyName'] ?? ''), 160);
$emailAddress = cleanSingleLine((string) ($input['emailAddress'] ?? ''), 160);
$phoneNumber = cleanSingleLine((string) ($input['phoneNumber'] ?? ''), 30);
$serviceInterest = cleanSingleLine((string) ($input['serviceInterest'] ?? ''), 120);
$propertySector = cleanSingleLine((string) ($input['propertySector'] ?? ''), 80);
$enquiryMessage = cleanMultiline((string) ($input['enquiryMessage'] ?? ''), 1500);

$strLength = static function (string $str): int {
    return function_exists('mb_strlen') ? mb_strlen($str, 'UTF-8') : strlen($str);
};

if ($submissionId === '' || !preg_match('/^[A-Za-z0-9_-]{8,80}$/', $submissionId)) {
    respondJson(422, [
        'ok' => false,
        'errorCode' => 'INVALID_SUBMISSION_ID',
        'message' => 'Invalid submission identifier.',
    ]);
}

if ($strLength($fullName) < 2 || $strLength($companyName) < 2) {
    respondJson(422, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'VALIDATION_FAILED',
        'message' => 'Full Name and Company Name are required.',
    ]);
}

if (filter_var($emailAddress, FILTER_VALIDATE_EMAIL) === false) {
    respondJson(422, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'VALIDATION_FAILED',
        'message' => 'Please provide a valid email address.',
    ]);
}

$digitsOnly = preg_replace('/[\s\-+()]/', '', $phoneNumber) ?? '';
if (!preg_match('/^\d{7,15}$/', $digitsOnly)) {
    respondJson(422, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'VALIDATION_FAILED',
        'message' => 'Please provide a valid phone number.',
    ]);
}

if (!in_array($serviceInterest, ALLOWED_SERVICES, true)) {
    respondJson(422, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'VALIDATION_FAILED',
        'message' => 'Please select a valid service category.',
    ]);
}

if ($strLength($enquiryMessage) < 10) {
    respondJson(422, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'VALIDATION_FAILED',
        'message' => 'Please enter your enquiry message.',
    ]);
}

// 5. Verify cURL extension & Apps Script configuration
if (!function_exists('curl_init')) {
    respondJson(500, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'SERVER_CONFIG_ERROR',
        'message' => 'Server transport unavailable.',
    ]);
}

$endpointUrl = trim(VANTERRA_APPS_SCRIPT_URL);
if (!preg_match('#^https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec$#i', $endpointUrl)) {
    respondJson(500, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'ENDPOINT_NOT_CONFIGURED',
        'message' => 'Integration endpoint is not configured.',
    ]);
}

// 6. Forward validated payload to Google Apps Script via cURL
$forwardPayload = http_build_query([
    'submissionId' => $submissionId,
    'website' => '',
    'propertySector' => $propertySector,
    'fullName' => $fullName,
    'companyName' => $companyName,
    'emailAddress' => $emailAddress,
    'phoneNumber' => $phoneNumber,
    'serviceInterest' => $serviceInterest,
    'enquiryMessage' => $enquiryMessage,
], '', '&', PHP_QUERY_RFC3986);

$ch = curl_init($endpointUrl);
if ($ch === false) {
    respondJson(500, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'CURL_INIT_FAILED',
        'message' => 'Unable to initialize upstream request.',
    ]);
}

$curlOptions = [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $forwardPayload,
    CURLOPT_RETURNTRANSFER => true,
    // Follow Google's 302 redirect (POST -> GET on script.googleusercontent.com/macros/echo)
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS => 5,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/x-www-form-urlencoded; charset=UTF-8',
        'Accept: application/json',
        'User-Agent: VanterraLeadProxy/1.0',
    ],
];
if (defined('CURLPROTO_HTTPS')) {
    $curlOptions[CURLOPT_PROTOCOLS] = CURLPROTO_HTTPS;
    $curlOptions[CURLOPT_REDIR_PROTOCOLS] = CURLPROTO_HTTPS;
}
curl_setopt_array($ch, $curlOptions);

$rawResponse = curl_exec($ch);
$curlErrno = curl_errno($ch);
$httpStatus = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($curlErrno !== 0 || !is_string($rawResponse) || $httpStatus < 200 || $httpStatus >= 300) {
    respondJson(502, [
        'ok' => false,
        'submissionId' => $submissionId,
        'errorCode' => 'UPSTREAM_UNREACHABLE',
        'message' => 'Unable to reach lead storage service.',
    ]);
}

// 7. Strictly validate JSON confirmation from Apps Script (never trust HTTP 200 alone)
$upstream = json_decode($rawResponse, true);
$upstreamLeadId = is_array($upstream) ? trim((string) ($upstream['leadId'] ?? '')) : '';
$leadSaved = is_array($upstream) &&
    isset($upstream['ok']) &&
    $upstream['ok'] === true &&
    (!isset($upstream['leadSaved']) || $upstream['leadSaved'] === true) &&
    ($upstream['submissionId'] ?? '') === $submissionId &&
    $upstreamLeadId !== '';

if (!$leadSaved) {
    respondJson(502, [
        'ok' => false,
        'leadSaved' => false,
        'submissionId' => $submissionId,
        'emailSent' => false,
        'emailStatus' => 'not_attempted',
        'errorCode' => 'UPSTREAM_REJECTED',
        'message' => 'Lead storage did not confirm insertion.',
    ]);
}

$upstreamEmailStatus = isset($upstream['emailStatus']) ? trim((string) $upstream['emailStatus']) : '';
$emailSent = isset($upstream['emailSent']) ? ($upstream['emailSent'] === true) : ($upstreamEmailStatus === 'sent');
$emailStatus = $emailSent ? 'sent' : ($upstreamEmailStatus === 'failed' ? 'failed' : 'not_confirmed');

respondJson(200, [
    'ok' => true,
    'leadSaved' => true,
    'submissionId' => $submissionId,
    'leadId' => $upstreamLeadId,
    'emailSent' => $emailSent,
    'emailStatus' => $emailStatus,
    'status' => $emailSent ? 'LEAD_SAVED_AND_NOTIFIED' : 'LEAD_SAVED_EMAIL_FAILED',
]);
