const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require('node:path').join(__dirname, '../app/static/public_site.js'), 'utf8');

function page(path, storedRole, blocked = false) {
  function element(dataset = {}, href = '') {
    const attrs = {href};
    return {dataset, textContent: '', hidden: false, handlers: {},
      classList: {toggle() {}}, addEventListener(type, fn) {this.handlers[type] = fn;},
      setAttribute(key, value) {attrs[key] = value;}, getAttribute(key) {return attrs[key];},
      removeAttribute(key) {delete attrs[key];}, hasAttribute(key) {return key in attrs;}};
  }
  const buttons = ['researcher', 'participant'].map(role => element({siteRole: role}));
  const menu = element();
  const status = element();
  const views = buttons.map(button => element({siteView: button.dataset.siteRole}));
  const login = element({}, '/login?role=researcher');
  const register = element({}, '/register?role=researcher');
  const links = ['/how-it-works', '/pricing?source=footer#estimate', '/studies/academic', '/r/study',
    'mailto:vfsa@bu.edu', 'https://other.invalid/about', '/publisher'].map(href => element({}, href));
  const copy = element({researcherText: 'Pricing', participantText: 'Rewards & fees'});
  const nav = {...element({defaultRole: 'researcher'}),
    querySelector() {return menu;}, querySelectorAll(selector) {return selector === '[data-site-role]' ? buttons : [];}};
  const body = element();
  const document = {body, getElementById() {return status;}, querySelector() {return nav;},
    querySelectorAll(selector) {return ({'.mode-login-link': [login], '.mode-register-link': [register],
      '[data-site-view]': views, '[data-researcher-text][data-participant-text]': [copy],
      'a[href]': [...links, login, register]})[selector] || [];}};
  const location = new URL('https://insighta.invalid' + path);
  const window = {location, addEventListener() {}, history: {replaceState(_state, _title, url) {location.href = new URL(url, location).href;}}};
  const localStorage = {getItem() {if (blocked) throw Error(); return storedRole;},
    setItem(_key, value) {if (blocked) throw Error(); storedRole = value;}};
  vm.runInNewContext(script, {document, window, localStorage, URL, URLSearchParams});
  return {body, buttons, views, login, register, links, copy, location};
}

test('participant choice follows public pages, categories and study details without storage', () => {
  let current = page('/?role=researcher', null, true);
  current.buttons[1].handlers.click();
  for (const i of [0, 1, 2, 3]) {
    current = page(current.links[i].getAttribute('href'), null, true);
    assert.equal(current.body.dataset.uiRole, 'participant');
    assert.equal(current.register.href, '/register?role=participant');
    assert.equal(current.views[0].hidden, true);
    assert.equal(current.views[1].hidden, false);
    assert.equal(current.copy.textContent, 'Rewards & fees');
  }
});

test('explicit researcher choice overrides saved participant preference and reverses the view', () => {
  const current = page('/pricing?role=participant', 'researcher');
  current.buttons[0].handlers.click();
  const next = page(current.links[0].getAttribute('href'), 'participant');
  assert.equal(next.body.dataset.uiRole, 'researcher');
  assert.equal(next.login.href, '/login?role=researcher');
  assert.equal(next.views[0].hidden, false);
  assert.equal(next.views[1].hidden, true);
  assert.equal(next.copy.textContent, 'Pricing');
});

test('saved role restores an unqualified link; filters, fragments and external destinations stay intact', () => {
  const current = page('/about', 'participant');
  assert.equal(current.body.dataset.uiRole, 'participant');
  assert.equal(current.links[1].getAttribute('href'), '/pricing?source=footer&role=participant#estimate');
  assert.equal(current.links[4].getAttribute('href'), 'mailto:vfsa@bu.edu');
  assert.equal(current.links[5].getAttribute('href'), 'https://other.invalid/about');
  assert.equal(current.links[6].getAttribute('href'), '/publisher');
});
