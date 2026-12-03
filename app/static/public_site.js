(() => {
  const requestedRole = new URLSearchParams(window.location.search).get('role');
  if (['researcher', 'participant'].includes(requestedRole)) {
    try { localStorage.setItem('insightaRole', requestedRole); } catch { /* Optional preference storage. */ }
  }
  const nav = document.querySelector('[data-site-nav]');
  if (!nav) return;
  const toggle = nav.querySelector('.site-menu-toggle');
  const closeMenu = () => {
    nav.removeAttribute('data-menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation menu');
  };
  toggle.addEventListener('click', () => {
    const open = !nav.hasAttribute('data-menu-open');
    nav.toggleAttribute('data-menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  });
  nav.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.hasAttribute('data-menu-open')) {
      closeMenu(); toggle.focus();
    }
  });
  nav.querySelectorAll('.site-links a').forEach(link => link.addEventListener('click', closeMenu));
  const validRole = role => ['researcher', 'participant'].includes(role);
  const publicPath = path => ['/', '/about', '/how-it-works', '/pricing', '/privacy', '/terms'].includes(path) || path === '/studies' || path.startsWith('/studies/') || path.startsWith('/r/');
  function setRole(role, announce = false) {
    if (!validRole(role)) return;
    try { localStorage.setItem('insightaRole', role); } catch { /* Navigation still works without storage. */ }
    if (typeof window.setHomepageMode === 'function') {
      window.setHomepageMode(role, announce);
    }
    document.body.classList.toggle('participant-mode', role === 'participant');
    document.body.dataset.uiRole = role;
    nav.querySelectorAll('[data-site-role]').forEach(tab => {
        const active = tab.dataset.siteRole === role;
        tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', String(active));
      });
    document.querySelectorAll('.mode-login-link').forEach(link => { link.href = `/login?role=${role}`; });
    document.querySelectorAll('.mode-register-link').forEach(link => { link.href = `/register?role=${role}`; });
    document.querySelectorAll('[data-site-view]').forEach(section => { section.hidden = section.dataset.siteView !== role; });
    document.querySelectorAll('[data-researcher-text][data-participant-text]').forEach(element => {
      element.textContent = role === 'participant' ? element.dataset.participantText : element.dataset.researcherText;
    });
    document.querySelectorAll('a[href]').forEach(link => {
      const url = new URL(link.getAttribute('href'), window.location.href);
      if (url.origin !== window.location.origin || !publicPath(url.pathname)) return;
      if (url.pathname === '/pricing' && ['Pricing', 'Rewards & fees'].includes(link.textContent.trim())) {
        link.textContent = role === 'participant' ? 'Rewards & fees' : 'Pricing';
      }
      url.searchParams.set('role', role);
      link.setAttribute('href', url.pathname + url.search + url.hash);
    });
    const current = new URL(window.location.href);
    current.searchParams.set('role', role);
    window.history.replaceState(null, '', current.pathname + current.search + current.hash);
    const status = document.getElementById('site-role-status');
    if (announce && status) status.textContent = `${role === 'participant' ? 'Participant' : 'Researcher'} view selected. Pages and account links now use this role.`;
  }
  nav.querySelectorAll('[data-site-role]').forEach(button => button.addEventListener('click', () => setRole(button.dataset.siteRole, true)));
  let initial = new URLSearchParams(window.location.search).get('role');
  if (!validRole(initial)) {
    try { initial = localStorage.getItem('insightaRole'); } catch { /* Use the page default. */ }
  }
  setRole(validRole(initial) ? initial : nav.dataset.defaultRole);
  window.addEventListener('popstate', () => {
    const role = new URLSearchParams(window.location.search).get('role');
    if (validRole(role)) setRole(role);
  });
})();
