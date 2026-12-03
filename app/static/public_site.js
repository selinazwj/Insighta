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
  function setRole(role, announce = false) {
    if (!validRole(role)) return;
    try { localStorage.setItem('insightaRole', role); } catch { /* Navigation still works without storage. */ }
    if (typeof window.setHomepageMode === 'function') {
      window.setHomepageMode(role, announce);
    } else {
      nav.querySelectorAll('[data-site-role]').forEach(tab => {
        const active = tab.dataset.siteRole === role;
        tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', String(active));
      });
      nav.querySelector('.mode-login-link').href = `/login?role=${role}`;
      nav.querySelector('.mode-register-link').href = `/register?role=${role}`;
    }
    const status = document.getElementById('site-role-status');
    if (announce && status) status.textContent = `${role === 'participant' ? 'Participant' : 'Researcher'} selected. Sign in and Get started will use this account type.`;
  }
  nav.querySelectorAll('[data-site-role]').forEach(button => button.addEventListener('click', () => setRole(button.dataset.siteRole, true)));
  let initial = new URLSearchParams(window.location.search).get('role');
  if (!validRole(initial)) {
    try { initial = localStorage.getItem('insightaRole'); } catch { /* Use the page default. */ }
  }
  setRole(validRole(initial) ? initial : nav.dataset.defaultRole);
})();
