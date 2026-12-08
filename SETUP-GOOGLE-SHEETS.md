# VANTERRA — Google Sheets Lead Management Setup Guide

This guide explains how to connect the **VANTERRA** Contact Us form (`contact.html`) to Google Sheets using Google Apps Script (`google-apps-script.js`).

---

## 1. Create the Google Spreadsheet

1. Sign in to Google Drive or [Google Sheets](https://sheets.google.com) using the Google account that will store website leads.
2. Create a new blank spreadsheet and rename it to:
   **`Vanterra – Website Leads`**
3. Copy the **Spreadsheet ID** from the browser address bar:
   ```text
   https://docs.google.com/spreadsheets/d/THIS_PART_IS_THE_SPREADSHEET_ID/edit
   ```
4. You do **not** need to create columns manually — `google-apps-script.js` automatically initializes the `Website Leads` tab and all 10 header columns on the first valid submission:
   1. `Lead ID`
   2. `Date & Time` (Asia/Kolkata IST)
   3. `Full Name`
   4. `Company Name`
   5. `Email Address`
   6. `Phone Number`
   7. `Service Interested In`
   8. `Message`
   9. `Lead Status` (defaults to `New`)
   10. `Source` (defaults to `Website Contact Form`)

---

## 2. Open Google Apps Script

1. Inside the **`Vanterra – Website Leads`** spreadsheet, click **Extensions** → **Apps Script** in the top menu.
2. Delete any default `myFunction()` code in `Code.gs`.
3. Open [google-apps-script.js](google-apps-script.js) from your project folder, copy its entire contents, and paste it into `Code.gs`.

---

## 3. Configure the Spreadsheet ID & Allowed Origins

In `Code.gs` inside Apps Script, locate the `CONFIG` object at the top:

```javascript
const CONFIG = {
  SPREADSHEET_ID: 'YOUR_GOOGLE_SPREADSHEET_ID_HERE',
  SHEET_NAME: 'Website Leads',
  TIMEZONE: 'Asia/Kolkata',
  DEFAULT_STATUS: 'New',
  DEFAULT_SOURCE: 'Website Contact Form',
  ALLOWED_CLIENT_ORIGINS: ['*'],
  ...
};
```

1. Replace `'YOUR_GOOGLE_SPREADSHEET_ID_HERE'` with the Spreadsheet ID copied in Step 1.
2. For production security, once your website is hosted on a live domain, update `ALLOWED_CLIENT_ORIGINS` to your exact site origin(s), for example:
   ```javascript
   ALLOWED_CLIENT_ORIGINS: ['https://www.yourdomain.com']
   ```
3. Press **Ctrl + S** (or click the Save icon) to save the Apps Script project.

---

## 4. Deploy as a Web App

1. In the Apps Script editor, click **Deploy** → **New deployment**.
2. Click the gear icon next to **Select type** and choose **Web app**.
3. Fill in the deployment settings:
   - **Description:** `Vanterra Website Leads Endpoint v1`
   - **Execute as:** **`Me`** (your Google account)
   - **Who has access:** **`Anyone`**
4. Click **Deploy**.
5. Copy the **Web app URL** (it ends with `/exec`).

> **Important:** Whenever you edit `Code.gs` in the future, click **Deploy** → **Manage deployments** → **Edit (pencil icon)** → **Version: New version** → **Deploy** so the live `/exec` URL reflects your changes.

---

## 5. Required Deployment Permissions

When deploying for the first time, Google prompts you to authorize the script:

1. Click **Authorize access** and choose your Google account.
2. If you see *"Google hasn't verified this app"*, click **Advanced** → **Go to [Project Name] (unsafe)** (this appears because the script is owned by your own Google account, not a public marketplace app).
3. Grant access to allow the script to read/write your Google Sheets spreadsheets (`SpreadsheetApp`) and respond to HTTP `POST` requests (`HtmlService`).
4. Visitors on your website **never** receive your credentials or read access to the spreadsheet — only your Apps Script `doPost` executes writes using `Execute as: Me`.

---

## 6. Configure the Web App URL in the Website

1. Open `js/main.js` in your website folder.
2. Find the configuration constant near the top of the Contact Form section:
   ```javascript
   const GOOGLE_APPS_SCRIPT_URL = 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL';
   ```
3. Replace `'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL'` with the `/exec` Web App URL copied in Step 4:
   ```javascript
   const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
   ```
4. Save `js/main.js`.

---

## 7. Test a New Lead Submission

1. Serve the website over HTTP/HTTPS (for example, `python -m http.server 8000` inside the project folder and visit `http://localhost:8000/contact.html`) or open your deployed website.
2. Fill out all required fields (`Full Name`, `Company Name`, `Email Address`, `Phone Number`, `Service Interested In`, `Message`) and optionally select a Facility Sector pill.
3. Click **Submit Enquiry**:
   - The submit button disables and displays **"Submitting your enquiry..."**.
   - Once Apps Script confirms the row was saved via `postMessage`, the form displays:
     **"Thank you! Your enquiry has been submitted successfully. Our team will get in touch with you."**
4. Open **`Vanterra – Website Leads`** → **`Website Leads`** tab and verify:
   - A unique `Lead ID` (e.g., `VAN-20261208-XXXXXX`) was generated.
   - `Date & Time` is formatted in `Asia/Kolkata` (`IST`).
   - All fields (including multiline messages and special characters) appear cleanly in one new row.
   - `Lead Status` is `New` and `Source` is `Website Contact Form`.

---

## 8. Troubleshooting Common Errors

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| Error message *"Unable to submit your enquiry right now. Please try again."* immediately on submit | `GOOGLE_APPS_SCRIPT_URL` in `js/main.js` is still the placeholder or not a `/exec` URL | Paste the exact Web App `/exec` URL into `GOOGLE_APPS_SCRIPT_URL` in `js/main.js`. |
| Timeout after 15 seconds with error message | Web App deployed with *"Only myself"* access or missing `ALLOWALL` X-Frame setting | Set **Who has access** to **Anyone** and verify `.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)` is present in `Code.gs`. |
| New row not appearing after updating `Code.gs` | Changes were saved in Apps Script without creating a new deployment version | Go to **Deploy** → **Manage deployments** → **Edit** → **New version** → **Deploy**. |
| `postMessage` ignored in browser console | `ALLOWED_CLIENT_ORIGINS` in `Code.gs` does not match your website URL | Add your exact website origin (e.g. `https://www.yourdomain.com`) or temporarily use `['*']` while testing. |
| Submission fails when testing locally via `file://` | Browser security treats `file://` origin as `null` | Serve locally with `python -m http.server` (`http://localhost:8000/contact.html`) and ensure `ALLOWED_CLIENT_ORIGINS` allows it. |
