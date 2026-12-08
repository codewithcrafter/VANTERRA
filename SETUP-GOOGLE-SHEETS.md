# VANTERRA — Google Sheets & Hostinger PHP Proxy Setup Guide

This guide explains how to deploy the **VANTERRA** Contact Us form (`contact.html`) with the same-origin PHP proxy (`submit-lead.php`) on **Hostinger Shared Hosting** and connect it to Google Sheets (`google-apps-script.js`).

```text
Vanterra Contact Form (contact.html)
        │
        ▼
Vanilla JavaScript (js/main.js → same-origin fetch('/submit-lead.php'))
        │
        ▼
Same-Origin PHP Proxy (submit-lead.php)
        │
        ▼
Google Apps Script Web App (google-apps-script.js)
        │
        ▼
Google Sheets ("Vanterra – Website Leads")
```

---

## 1. Create the Google Spreadsheet

1. Sign in to Google Drive or [Google Sheets](https://sheets.google.com) using the Google account that will store website leads.
2. Create a new blank spreadsheet and rename it to:
   **`Vanterra – Website Leads`**
3. Copy the **Spreadsheet ID** from the browser address bar:
   ```text
   https://docs.google.com/spreadsheets/d/THIS_PART_IS_THE_SPREADSHEET_ID/edit
   ```
4. `google-apps-script.js` automatically initializes the `Website Leads` tab and all 10 columns on the first valid submission:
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

## 2. Configure & Deploy Google Apps Script (`Code.gs`)

1. Inside **`Vanterra – Website Leads`**, click **Extensions** → **Apps Script**.
2. Replace everything in `Code.gs` with the full contents of [google-apps-script.js](google-apps-script.js).
3. Set your Spreadsheet ID inside `CONFIG`:
   ```javascript
   SPREADSHEET_ID: 'YOUR_GOOGLE_SPREADSHEET_ID_HERE',
   ```
4. Press **Ctrl + S** to save.
5. Deploy as a Web App:
   - First time: **Deploy** → **New deployment** → Type: **Web app**
   - Updating existing script: **Deploy** → **Manage deployments** → **Edit (pencil icon)** → **Version: New version**
   - **Execute as:** **`Me`**
   - **Who has access:** **`Anyone`**
6. Click **Deploy**, authorize permissions if prompted (**Advanced** → **Go to project** → **Allow**), and copy the `/exec` Web App URL.

> **Critical:** Saving `Code.gs` alone does **not** update the live `/exec` endpoint. You must publish a **New version** under **Manage deployments** whenever you edit `Code.gs`.

---

## 3. Configure `submit-lead.php`

1. Open [submit-lead.php](submit-lead.php).
2. Confirm `VANTERRA_APPS_SCRIPT_URL` contains your deployed Apps Script `/exec` URL:
   ```php
   const VANTERRA_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
   ```
3. Keep the Apps Script URL **only** inside `submit-lead.php` on the server—never expose it in frontend `js/main.js`.

---

## 4. Deploy to Hostinger Shared Hosting

1. Log in to **Hostinger hPanel** → **Websites** → **Manage** → **File Manager**.
2. Open **`public_html/`** (your domain root).
3. Upload all website files preserving the exact folder structure:
   - `index.html`
   - `about.html`
   - `services.html`
   - `contact.html`
   - `submit-lead.php` *(must sit at `public_html/submit-lead.php` so `/submit-lead.php` resolves cleanly)*
   - `css/` (`style.css`, `responsive.css`)
   - `js/` (`main.js`)
   - `assets/` (`images/`, `logo/`)
   *(Do **not** upload `google-apps-script.js` to `public_html` if you prefer keeping backend scripts off the public web root, or keep it only in Apps Script.)*
4. In Hostinger **hPanel** → **Advanced** → **PHP Configuration**, verify **PHP 8.x** is active and the **`curl`** extension is enabled (enabled by default on Hostinger).
5. Ensure your site loads over **`https://yourdomain.com/contact.html`** (enable SSL in hPanel if not already active; never test `file://` directly, which sets `origin: null` and lacks PHP execution).

---

## 5. Test Live End-to-End Submission

1. Open `https://yourdomain.com/contact.html` (or test locally with `php -S 127.0.0.1:8000`).
2. Fill out all required fields (`Full Name`, `Company Name`, `Email Address`, `Phone Number`, `Service Interested In`, `Message`) and click **Submit Enquiry**.
3. Verify:
   - Button disables and displays **"Submitting your enquiry..."**.
   - Browser DevTools **Network** tab shows `POST /submit-lead.php` returning HTTP `200` with `{"ok":true,"submissionId":"...","leadId":"VAN-..."}`.
   - Page displays: **"Thank you! Your enquiry has been submitted successfully. Our team will get in touch with you."**
   - **`Vanterra – Website Leads` → `Website Leads`** sheet contains the new row with `IST` timestamp, `Lead Status = New`, and `Source = Website Contact Form`.

---

## 6. Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `POST /submit-lead.php` returns `404 Not Found` | `submit-lead.php` was uploaded to a subfolder instead of `public_html/` | Move `submit-lead.php` into `public_html/` alongside `contact.html`. |
| `POST /submit-lead.php` returns `502` (`UPSTREAM_REJECTED`) | Apps Script `Code.gs` still runs old `HtmlService` HTML code instead of `ContentService` JSON | Paste updated [google-apps-script.js](google-apps-script.js) into `Code.gs` and publish **Manage deployments → Edit → New version**. |
| `POST /submit-lead.php` returns `502` (`UPSTREAM_UNREACHABLE`) | Apps Script Web App access is set to *Only myself* or `VANTERRA_APPS_SCRIPT_URL` is wrong | Set **Execute as: Me** and **Who has access: Anyone** in Apps Script, and verify the `/exec` URL in `submit-lead.php`. |
| Browser still shows `origin 'null'` CORS error | Testing by double-clicking `contact.html` (`file://`) instead of `https://` or `php -S` | Always access via your Hostinger `https://` domain or `http://127.0.0.1:8000/contact.html`. |
