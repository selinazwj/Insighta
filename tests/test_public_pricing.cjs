const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/static/pricing_estimator.js', 'utf8');
function setup(fetch) {
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, {textContent:'', hidden:false, disabled:false, handlers:{},
      addEventListener(type, handler) { this.handlers[type] = handler; },
      setAttribute() {}, removeAttribute() {}, reportValidity() {return true;}});
    return elements.get(id);
  };
  vm.runInNewContext(source, {document:{getElementById:get}, fetch, Intl, URLSearchParams,
    AbortController, FormData: class { *[Symbol.iterator]() { yield ['study_type','in_person']; yield ['per_person','40']; yield ['target_responses','20']; yield ['urgency_level','within_1_week']; } }});
  return {get, submit: () => get('publicEstimateForm').handlers.submit({preventDefault(){}}),
    change: () => get('publicEstimateForm').handlers.input()};
}
const quote = {target_responses:20, reward_per_person_cents:4000, recruitment_fee_per_person_cents:1000,
  urgency_amount_cents:10000, total_cents:110000, urgency_level:'within_1_week', rate_bps:2500,
  minimum_fee_cents:500, minimum_applied:false};
const reply = q => ({ok:true, json:async()=>q});
test('public estimator displays the authoritative total and sends no payment request', async () => {
  const calls=[]; const h=setup(async url => {calls.push(url); return reply(quote);});
  await h.submit();
  assert.equal(h.get('estimateTotal').textContent,'$1,100.00');
  assert.equal(h.get('estimateRewards').textContent,'$800.00');
  assert.equal(h.get('estimateFees').textContent,'$200.00');
  assert.equal(h.get('estimateResults').hidden,false);
  assert.equal(calls.length,1);
  assert.match(calls[0],/^\/api\/pricing\/estimate\?/);
  assert.match(calls[0],/urgency_level=within_1_week/);
});
test('editing inputs invalidates an in-flight estimate', async () => {
  let resolve; const h=setup(()=>new Promise(r=>resolve=r));
  const pending=h.submit(); h.change(); resolve(reply(quote)); await pending;
  assert.equal(h.get('estimateResults').hidden,true);
  assert.equal(h.get('estimateButton').disabled,false);
  assert.match(h.get('estimateStatus').textContent,/Inputs changed/);
});
test('validation failures do not retain a stale total', async () => {
  const h=setup(async()=>({ok:false,json:async()=>({detail:'Enter a positive participant reward.'})}));
  await h.submit();
  assert.equal(h.get('estimateResults').hidden,true);
  assert.match(h.get('estimateStatus').textContent,/positive participant reward/);
  assert.equal(h.get('estimateButton').disabled,false);
});
