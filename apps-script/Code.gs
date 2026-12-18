/**
 * CS Club at the University of Minnesota: course access by attendance.
 *
 * Rule: once someone has been to MEETINGS_REQUIRED meetings, they get access
 * for ACCESS_DAYS days after their latest check-in. Every check-in after that
 * pushes the end date out again. A "meeting" is a day with at least one
 * check-in, so submitting twice in one meeting only counts once.
 *
 * Paste this into Extensions → Apps Script on the attendance responses Sheet.
 * Setup steps are in apps-script/SETUP.md.
 */

// ---- Settings -------------------------------------------------------------
const MEETINGS_REQUIRED = 3;
const ACCESS_DAYS = 30;
const EMAIL_DOMAIN = 'umn.edu';
const TIME_ZONE = 'America/Chicago';

// Course sites allowed to receive an access pass. Anything else is refused,
// so a pass can't be sent to some random site.
// Each prefix ends in "/" or ":" so look-alikes such as http://localhost.evil.com
// don't match.
const ALLOWED_RETURN_PREFIXES = [
  'https://heeric2007.github.io/UMN-CS-Club/',
  'http://localhost:',
  'http://localhost/',
  'http://127.0.0.1:',
  'http://127.0.0.1/',
];

// ---- Web app --------------------------------------------------------------

function doGet(e) {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  const ret = String((e && e.parameter && e.parameter.return) || '');

  if (!email) {
    return page_('Sign in with UMN',
      '<p>We couldn’t tell who you are. Open this page while signed in to your <b>@umn.edu</b> Google account.</p>');
  }
  if (!email.endsWith('@' + EMAIL_DOMAIN)) {
    return page_('UMN accounts only',
      '<p>You’re signed in as <b>' + esc_(email) + '</b>. Switch to your <b>@umn.edu</b> Google account and try again.</p>');
  }

  const s = statusFromRows_(readRows_(), email, new Date());
  let body = '<p class="who">' + esc_(email) + '</p>' + statusHtml_(s);

  if (ret) {
    if (isAllowedReturn_(ret)) {
      const url = ret.split('#')[0] + '#access=' + makeToken_(email, s);
      body += '<a class="btn" target="_top" href="' + esc_(url) + '">'
            + (s.active ? 'Continue to the course →' : 'Back to the course') + '</a>';
    } else {
      body += '<p class="muted">That course link isn’t on the allowed list.</p>';
    }
  }
  return page_(s.active ? 'You’re in' : 'Course access', body);
}

// ---- Attendance logic -----------------------------------------------------

/** rows: [{ ts: Date, email: string, name: string }] → this person's status. */
function statusFromRows_(rows, email, now) {
  const days = {};
  let last = null, name = '';
  rows.forEach(function (r) {
    if (r.email !== email || !isDate_(r.ts)) return;
    days[Utilities.formatDate(r.ts, TIME_ZONE, 'yyyy-MM-dd')] = true;
    if (!last || r.ts > last) { last = r.ts; if (r.name) name = r.name; }
  });
  const meetings = Object.keys(days).length;
  const until = meetings >= MEETINGS_REQUIRED && last
    ? new Date(last.getTime() + ACCESS_DAYS * 864e5) : null;
  return {
    email: email,
    name: name,
    meetings: meetings,
    need: MEETINGS_REQUIRED,
    last: last,
    until: until,
    active: !!until && until > now,
  };
}

function isDate_(d) {
  return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime());
}

function readRows_() {
  const ss = sheet_();
  const sh = ss.getSheets().filter(function (s) { return s.getFormUrl(); })[0]
          || ss.getSheetByName('Form Responses 1');
  if (!sh) throw new Error('No form responses sheet found.');
  const values = sh.getDataRange().getValues();
  const head = values.shift().map(function (h) { return String(h).toLowerCase(); });
  const iTs = head.indexOf('timestamp');
  const iEmail = head.findIndex(function (h) { return h.indexOf('email') !== -1; });
  const iName = head.findIndex(function (h) { return h.indexOf('name') !== -1; });
  if (iTs < 0 || iEmail < 0) throw new Error('Need "Timestamp" and "Email Address" columns.');
  return values.map(function (r) {
    return {
      ts: r[iTs],
      email: String(r[iEmail] || '').trim().toLowerCase(),
      name: iName >= 0 ? String(r[iName] || '').trim() : '',
    };
  });
}

function sheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

// ---- Signed access pass (a standard RS256 JWT) ------------------------------

function makeToken_(email, s) {
  const iat = Math.floor(Date.now() / 1000);
  const until = s.until ? Math.floor(s.until.getTime() / 1000) : null;
  const payload = {
    sub: email,
    name: s.name,
    n: s.meetings,
    need: s.need,
    until: until,
    iat: iat,
    // An active pass lasts until access ends; otherwise re-check tomorrow.
    exp: s.active ? until : iat + 86400,
  };
  const input = b64url_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64url_(JSON.stringify(payload));
  const sig = Utilities.computeRsaSha256Signature(input, privateKey_());
  return input + '.' + b64url_(sig);
}

function b64url_(x) {
  const out = typeof x === 'string'
    ? Utilities.base64EncodeWebSafe(x, Utilities.Charset.UTF_8)
    : Utilities.base64EncodeWebSafe(x);
  return out.replace(/=+$/, '');
}

/** Script Properties flattens newlines, so rebuild a proper PEM from whatever was pasted. */
function privateKey_() {
  const raw = PropertiesService.getScriptProperties().getProperty('PRIVATE_KEY');
  if (!raw) throw new Error('PRIVATE_KEY is missing from Script Properties.');
  const body = raw.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return '-----BEGIN PRIVATE KEY-----\n' + body.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n';
}

function isAllowedReturn_(url) {
  return ALLOWED_RETURN_PREFIXES.some(function (p) { return url.indexOf(p) === 0; });
}

// ---- Officer tools ----------------------------------------------------------

/** Run once from the editor: saves the Sheet's ID and checks the key works. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  makeToken_('test@' + EMAIL_DOMAIN, statusFromRows_([], 'test@' + EMAIL_DOMAIN, new Date()));
  Logger.log('Setup OK. Rows found: ' + readRows_().length);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('CS Club')
    .addItem('Refresh course access list', 'refreshAccessSheet')
    .addToUi();
}

/** Writes an "Access" tab: everyone, their meeting count and access end date. */
function refreshAccessSheet() {
  const rows = readRows_();
  const now = new Date();
  const emails = Object.keys(rows.reduce(function (m, r) { if (r.email) m[r.email] = 1; return m; }, {}));
  const out = emails.map(function (e) { return statusFromRows_(rows, e, now); })
    .sort(function (a, b) { return (b.until || 0) - (a.until || 0) || b.meetings - a.meetings; })
    .map(function (s) {
      return [s.name, s.email, s.meetings, s.last, s.until || '',
        s.active ? 'Active' : s.until ? 'Expired' : (s.need - s.meetings) + ' more to unlock'];
    });
  const ss = sheet_();
  const sh = ss.getSheetByName('Access') || ss.insertSheet('Access');
  sh.clearContents();
  sh.getRange(1, 1, 1, 6).setValues([['Name', 'Email', 'Meetings', 'Last check-in', 'Access until', 'Status']]).setFontWeight('bold');
  if (out.length) sh.getRange(2, 1, out.length, 6).setValues(out);
  sh.getRange('D:E').setNumberFormat('mmm d, yyyy');
  sh.setFrozenRows(1);
}

// ---- Page ------------------------------------------------------------------

function statusHtml_(s) {
  const fmt = function (d) { return Utilities.formatDate(d, TIME_ZONE, 'MMM d, yyyy'); };
  if (s.active) {
    return '<p class="big ok">Unlocked</p><p>' + s.meetings + ' meetings · access until <b>' + fmt(s.until) + '</b></p>'
         + '<p class="muted">Each meeting you check in to adds ' + ACCESS_DAYS + ' days from that day.</p>';
  }
  if (s.until) {
    return '<p class="big">Access ended ' + fmt(s.until) + '</p>'
         + '<p>Check in at any meeting to get ' + ACCESS_DAYS + ' more days.</p>';
  }
  return '<p class="big">' + s.meetings + ' of ' + s.need + ' meetings</p>'
       + '<p>Come to ' + (s.need - s.meetings) + ' more to unlock the courses.</p>';
}

function page_(title, body) {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<style>'
    + 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0b;color:#f2f0ec;'
    + 'font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}'
    + '.card{width:min(420px,90vw);background:#121214;border:1px solid #26262a;border-radius:16px;padding:32px}'
    + '.eyebrow{font:12px ui-monospace,Menlo,monospace;letter-spacing:.15em;text-transform:uppercase;color:#ffcc33;margin:0 0 8px}'
    + 'h1{font-size:26px;margin:0 0 16px}p{margin:0 0 10px}.muted,.who{color:#9b9a9f;font-size:14px}'
    + '.big{font-size:20px;font-weight:600}.ok{color:#ffcc33}'
    + '.btn{display:inline-block;margin-top:14px;background:#ffcc33;color:#0a0a0b;font-weight:600;'
    + 'padding:11px 18px;border-radius:999px;text-decoration:none}'
    + '</style></head><body><div class="card"><p class="eyebrow">&gt;_ cs club at the university of minnesota</p><h1>' + esc_(title) + '</h1>'
    + body + '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('CS Club at the University of Minnesota · ' + title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
