(function () {
  'use strict';
  const cfg = window.SITE_CONFIG || {};
  const ICONS = window.ICONS || {};
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Background ---------- */
  if (window.PixelStars && $('#bg')) {
    const bg = cfg.background || {};
    PixelStars($('#bg'), bg.colors ? { colors: bg.colors } : {});
  }

  /* ---------- Views + nav ----------
   All four "pages" live in index.html as views. Clicking the nav swaps views
   in place (no reload), so the goo pill animates while the content fades over. */
  const NAV = [
    { label: 'Home', href: '#home' },
    { label: 'Courses', href: '#courses' },
    { label: 'Check in', href: '#checkin' },
    { label: 'About', href: '#about' },
  ];
  const VIEWS = NAV.map(item => item.href.slice(1));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewFromHash = () => {
    const name = location.hash.slice(1);
    return VIEWS.includes(name) ? name : null;
  };
  let currentView = viewFromHash() || 'home';
  let swapTimer = 0;

  const showView = (name, animate) => {
    const next = document.querySelector(`.view[data-view="${name}"]`);
    if (!next) return;
    const prev = document.querySelector('.view:not([hidden])');
    currentView = name;
    document.title = name === 'home' ? 'CS Club at the University of Minnesota' : `${NAV[VIEWS.indexOf(name)].label} · CS Club at the University of Minnesota`;
    clearTimeout(swapTimer);
    document.querySelectorAll('.view').forEach(v => v.classList.remove('view-leave', 'view-enter'));
    if (!animate || reduceMotion || !prev || prev === next) {
      document.querySelectorAll('.view').forEach(v => { v.hidden = v !== next; });
      window.scrollTo(0, 0);
      document.dispatchEvent(new CustomEvent('viewshow', { detail: name }));
      return;
    }
    prev.classList.add('view-leave');
    swapTimer = setTimeout(() => {
      prev.hidden = true;
      prev.classList.remove('view-leave');
      window.scrollTo(0, 0);
      next.hidden = false;
      next.classList.add('view-enter');
      document.dispatchEvent(new CustomEvent('viewshow', { detail: name }));
    }, 180);
  };

  let nav = null;
  if (window.GooeyNav && $('#gooey-nav')) {
    nav = GooeyNav($('#gooey-nav'), {
      items: NAV,
      initialActiveIndex: VIEWS.indexOf(currentView),
      theme: 'dark',
      color: '#ffcc33',
      size: window.innerWidth < 520 ? 'sm' : 'md',
      particleCount: 15,
      spread: 56,
      animationTime: 600,
      timeVariance: 300,
      gooeyness: 0.5,
      wobble: 0.5,
    });
  }

  const go = (name, push) => {
    if (name === currentView) return;
    nav?.setActive(VIEWS.indexOf(name));
    showView(name, true);
    if (push) history.pushState(null, '', `#${name}`);
  };

  // Any link to #home / #courses / #checkin / #about (nav, logo, buttons) switches views.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const name = link.getAttribute('href').slice(1);
    if (!VIEWS.includes(name)) return;
    event.preventDefault();
    go(name, true);
  });
  // Browser back/forward
  window.addEventListener('popstate', () => go(viewFromHash() || 'home', false));
  showView(currentView, false);

  /* ---------- Socials ---------- */
  const socials = cfg.socials || {};
  const SOCIAL_NAMES = { instagram: 'Instagram' };

  // Home: Discord + Instagram cards
  const setupLinkCard = (card, url) => {
    if (!card) return;
    card.querySelector('[data-icon]').innerHTML = ICONS[card.querySelector('[data-icon]').dataset.icon] || '';
    if (url) {
      card.href = url;
    } else {
      card.hidden = true;  // no link yet: leave the card out entirely
    }
  };
  setupLinkCard($('#discord-card'), cfg.discord);
  setupLinkCard($('#instagram-card'), socials.instagram?.url);
  const community = $('.community');
  if (community && community.querySelectorAll('.link-card:not([hidden])').length === 1) community.classList.add('single');

  // Footer icons (every page)
  const footerSocial = $('#footer-social');
  if (footerSocial) {
    const links = [];
    if (cfg.discord) links.push(['Discord', cfg.discord, 'discord']);
    Object.keys(SOCIAL_NAMES).forEach(key => { if (socials[key]?.url) links.push([SOCIAL_NAMES[key], socials[key].url, key]); });
    if (cfg.email) links.push(['Email', `mailto:${cfg.email}`, 'email']);
    footerSocial.innerHTML = links.map(([label, url, icon]) =>
      `<a href="${esc(url)}" aria-label="${label}" title="${label}"${icon === 'email' ? '' : ' target="_blank" rel="noopener"'}>${ICONS[icon] || label}</a>`
    ).join('');
  }
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Courses ---------- */
  const access = cfg.courseAccess || {};
  document.querySelectorAll('[data-meetings]').forEach(el => { el.textContent = access.meetingsRequired ?? 3; });
  document.querySelectorAll('[data-course]').forEach(card => {
    const url = (cfg.courses || {})[card.dataset.course];
    const link = card.querySelector('[data-link]');
    if (url) {
      link.href = url;
      link.innerHTML = 'Open <span aria-hidden="true">→</span>';
    } else {
      link.removeAttribute('href');
      link.classList.add('disabled');
      link.setAttribute('aria-disabled', 'true');
      link.textContent = 'Coming soon';
    }
  });

  // Course links fade the page out before leaving, so the jump feels smooth.
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-course] a[href]');
    if (!link || reduceMotion || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    document.body.classList.add('page-leave');
    // Leave only once the page has fully faded. The browser keeps showing the
    // last frame while the course page loads, so that frame must already be
    // the plain dark background, which is exactly how the course page starts.
    let gone = false;
    const leave = () => { if (!gone) { gone = true; location.href = link.href; } };
    document.body.addEventListener('transitionend', e => { if (e.target === document.body && e.propertyName === 'opacity') leave(); });
    setTimeout(leave, 320);
  });
  // Coming back with the Back button can restore the faded page from cache.
  window.addEventListener('pageshow', () => document.body.classList.remove('page-leave'));

  // Fetch the course pages in the background once this page is idle, so
  // opening one is near-instant instead of loading after the click.
  const prefetch = () => {
    const urls = new Set(Object.values(cfg.courses || {}).filter(Boolean));
    ['courses/access-gate.css', 'courses/access-gate.js', 'courses/access-config.js'].forEach(u => urls.add(u));
    urls.forEach(href => {
      const l = document.createElement('link');
      l.rel = 'prefetch'; l.href = href;
      document.head.appendChild(l);
    });
  };
  window.addEventListener('load', () => {
    if (window.requestIdleCallback) requestIdleCallback(prefetch, { timeout: 2000 });
    else setTimeout(prefetch, 600);
  });

  /* ---------- Check in ---------- */
  if ($('#qr')) {
    const formUrl = cfg.attendanceFormUrl;
    const makeQR = (el, text) => {
      if (!window.qrcode) return;
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      el.innerHTML = qr.createSvgTag(4, 0);
    };
    const formLink = $('#form-link');
    const presentBtn = $('#present-btn');
    if (formUrl) {
      makeQR($('#qr'), formUrl);
      makeQR($('#qr-big'), formUrl);
      formLink.href = formUrl;
      $('#present-url').textContent = formUrl.replace(/^https?:\/\//, '');
    } else {
      $('#qr').classList.add('qr-empty');
      $('#qr').innerHTML = '<span>QR code<br/>coming soon</span>';
      formLink.removeAttribute('href');
      formLink.classList.add('disabled');
      presentBtn.disabled = true;
      $('#form-note').textContent = 'The attendance form isn’t live yet. Check back at the next meeting.';
    }

    const present = $('#present');
    const openPresent = () => {
      present.hidden = false;
      document.body.style.overflow = 'hidden';
      present.requestFullscreen?.().catch(() => {});
    };
    const closePresent = () => {
      present.hidden = true;
      document.body.style.overflow = '';
      if (document.fullscreenElement) document.exitFullscreen?.();
    };
    presentBtn.addEventListener('click', openPresent);
    $('#present-close').addEventListener('click', closePresent);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !present.hidden) closePresent(); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !present.hidden) closePresent(); });
  }

  /* ---------- Board ---------- */
  const board = $('#board');
  if (board) {
    const initials = name => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
    const LI = ICONS.linkedin ? ICONS.linkedin.replace('<svg ', '<svg width="14" height="14" ') : '';
    board.innerHTML = (cfg.board || []).map(m => {
      const avatar = m.photo
        ? `<img class="avatar" src="${esc(m.photo)}" alt="" loading="lazy" />`
        : `<div class="avatar">${esc(initials(m.name))}</div>`;
      const tag = m.linkedin ? 'a' : 'div';
      const attrs = m.linkedin ? ` href="${esc(m.linkedin)}" target="_blank" rel="noopener"` : '';
      return `<${tag} class="card member"${attrs}>
        ${avatar}
        <div class="member-name">${m.name.split(/\s+/).map(w => `<span class="nowrap">${esc(w)}</span>`).join(' ')}</div>
        ${m.linkedin ? `<div class="member-link">${LI} LinkedIn ↗</div>` : ''}
      </${tag}>`;
    }).join('');
  }
})();
