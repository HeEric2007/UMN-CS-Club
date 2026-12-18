/* AccessGate: attendance lock for course pages.

   Include access-config.js, then this file. Put the lock screen in an element
   with id="gate", and mark course content with the `data-gated` attribute
   (it starts hidden). Sign-in goes through the club's Apps Script, which sends
   back a signed pass in the URL (#access=...). The pass is checked here with
   the club's public key and kept in localStorage.

   This is a soft lock: it keeps honest people honest, nothing more.
*/
(function () {
  'use strict';
  const cfg = window.ACCESS_CONFIG || {};
  const KEY = 'umncs-access';

  const b64urlBytes = s => {
    const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
    return Uint8Array.from(b, c => c.charCodeAt(0));
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = sec => new Date(sec * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  async function verify(token) {
    const parts = String(token).split('.');
    if (parts.length !== 3 || !cfg.publicKey) return null;
    try {
      const key = await crypto.subtle.importKey('spki', b64urlBytes(cfg.publicKey),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]),
        new TextEncoder().encode(parts[0] + '.' + parts[1]));
      if (!ok) return null;
      return JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1])));
    } catch (e) { return null; }
  }

  function signInUrl() {
    return cfg.scriptUrl + '?return=' + encodeURIComponent(location.href.split('#')[0]);
  }

  // signed-out | locked (not enough meetings) | expired | unlocked
  async function readStatus() {
    const m = location.hash.match(/access=([\w.-]+)/);
    if (m) {
      localStorage.setItem(KEY, m[1]);
      history.replaceState(null, '', location.pathname + location.search);
    }
    const token = localStorage.getItem(KEY);
    if (!token) return { state: 'signed-out' };
    const p = await verify(token);
    if (!p) { localStorage.removeItem(KEY); return { state: 'signed-out' }; }
    const now = Date.now() / 1000;
    if (p.until && p.until > now) return { state: 'unlocked', p };
    if (p.until) return { state: 'expired', p };
    if (p.exp < now) return { state: 'signed-out' };  // stale "not yet" pass: re-check
    return { state: 'locked', p };
  }

  function render(st) {
    const gate = document.getElementById('gate');
    const gated = document.querySelectorAll('[data-gated]');
    const open = st.state === 'unlocked';
    gated.forEach(el => { el.hidden = !open; });
    document.documentElement.dataset.access = st.state;
    if (!gate) return;

    const p = st.p || {};
    const signIn = cfg.scriptUrl
      ? `<a class="gate-btn" href="${esc(signInUrl())}">${st.state === 'signed-out' ? 'Sign in with UMN' : 'Check again'}</a>`
      : `<p class="gate-note">Sign-in isn’t set up yet (scriptUrl is empty in access-config.js).</p>`;
    const who = p.sub ? `<p class="gate-who">${esc(p.sub)} · <button type="button" class="gate-link" data-signout>Sign out</button></p>` : '';

    let html;
    if (open) {
      html = `<div class="gate-bar"><span><b>${p.n}</b> meetings · access until <b>${fmt(p.until)}</b></span>
        <button type="button" class="gate-link" data-signout>Sign out</button></div>`;
    } else if (st.state === 'expired') {
      html = `<div class="gate-card"><p class="gate-eyebrow">locked</p><h2>Your access ended ${fmt(p.until)}</h2>
        <p>Check in at any meeting to get ${cfg.accessDays || 30} more days, then check again.</p>${signIn}${who}</div>`;
    } else if (st.state === 'locked') {
      const need = p.need || cfg.meetingsRequired || 3;
      const dots = Array.from({ length: need }, (_, i) => `<span class="gate-dot${i < p.n ? ' on' : ''}"></span>`).join('');
      html = `<div class="gate-card"><p class="gate-eyebrow">locked</p><h2>${p.n} of ${need} meetings</h2>
        <div class="gate-dots">${dots}</div>
        <p>Come to ${need - p.n} more meeting${need - p.n === 1 ? '' : 's'} to unlock the courses.</p>${signIn}${who}</div>`;
    } else {
      html = `<div class="gate-card"><p class="gate-eyebrow">members only</p><h2>Sign in to continue</h2>
        <p>Courses unlock after ${cfg.meetingsRequired || 3} club meetings. Use your UMN Google account.</p>${signIn}</div>`;
    }
    gate.innerHTML = html;
    gate.querySelectorAll('[data-signout]').forEach(b => b.addEventListener('click', () => {
      localStorage.removeItem(KEY);
      render({ state: 'signed-out' });
    }));
  }

  // Show the page once the lock screen is built and fonts are in (or after
  // 400ms at most), two frames later so the background has painted too.
  function reveal() {
    const root = document.documentElement;
    if (!root.classList.contains('preload')) return;
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([fonts, new Promise(r => setTimeout(r, 400))]).then(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('preload'))));
  }

  const ready = readStatus().then(st => { render(st); reveal(); return st; });
  // A pass can also arrive without a reload (only the #hash changes).
  window.addEventListener('hashchange', () => {
    if (/access=/.test(location.hash)) readStatus().then(render);
  });
  window.AccessGate = {
    ready,                                   // Promise of { state, p }
    signOut() { localStorage.removeItem(KEY); render({ state: 'signed-out' }); },
  };
})();
