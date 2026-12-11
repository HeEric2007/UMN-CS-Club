# Course access setup

Rule: after 3 meetings, courses unlock for 30 days from your latest check-in.
Every check-in after that resets the 30 days. Change `MEETINGS_REQUIRED` and
`ACCESS_DAYS` at the top of `Code.gs` to adjust.

Do this from your **@umn.edu** Google account (the one that owns the form).

1. Open the attendance form → **Responses** → **Link to Sheets**, and open that Sheet.
2. In the Sheet: **Extensions → Apps Script**. Delete what's there, paste all of
   `Code.gs`, and save.
3. Click the gear (**Project Settings**) → **Script Properties** → **Add script property**:
   - Property: `PRIVATE_KEY`
   - Value: the whole contents of `secrets/access-private-key.pem`
     (on a Mac: `pbcopy < secrets/access-private-key.pem`, then paste).
     This file is never committed. Don't share it.
4. Back in the editor, pick `setup` in the function dropdown and click **Run**.
   Approve the permissions. The log should say "Setup OK".
5. **Deploy → New deployment** → type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone within University of Minnesota**
   Click **Deploy** and copy the URL that ends in `/exec`.
6. Paste that URL into `courses/access-config.js` as `scriptUrl`, then push.
7. Test at https://heeric2007.github.io/UMN-CS-Club/courses/test/

## Day to day

- The Sheet gets a **CS Club → Refresh course access list** menu. It builds an
  "Access" tab with everyone's meeting count and access end date.
- After editing `Code.gs`, redeploy with **Deploy → Manage deployments → Edit
  (pencil) → Version: New version**. The URL stays the same.

## Adding a course site

Include these on any page you want locked, mark the course content with
`data-gated hidden`, and add `<div id="gate"></div>` where the lock screen goes:

```html
<!-- in <head>, before the stylesheets: hides the page until the lock screen is ready -->
<style>html { background: #0a0a0b; } html.preload body { opacity: 0; }</style>
<script>document.documentElement.classList.add('preload'); setTimeout(function () { document.documentElement.classList.remove('preload'); }, 1500);</script>

<link rel="stylesheet" href="/UMN-CS-Club/courses/access-gate.css" />
<script src="/UMN-CS-Club/courses/access-config.js"></script>
<script src="/UMN-CS-Club/courses/access-gate.js"></script>
```

A course on another domain needs its address added to
`ALLOWED_RETURN_PREFIXES` in `Code.gs`.
