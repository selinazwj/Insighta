/* Display the public server quote; fee rules remain in app/pricing.py. */
(() => {
  const form = document.getElementById('publicEstimateForm');
  if (!form) return;
  const get = id => document.getElementById(id);
  const status = get('estimateStatus');
  const results = get('estimateResults');
  const button = get('estimateButton');
  const money = cents => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(cents / 100);
  let revision = 0;
  let controller;
  form.addEventListener('input', () => {
    revision++;
    controller?.abort();
    results.hidden = true;
    button.disabled = false;
    form.setAttribute('aria-busy', 'false');
    status.removeAttribute('data-error');
    status.textContent = 'Inputs changed. Calculate again to see the updated total.';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const current = ++revision;
    controller?.abort();
    controller = new AbortController();
    const params = new URLSearchParams(new FormData(form));
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    results.hidden = true;
    status.removeAttribute('data-error');
    status.textContent = 'Calculating your estimate…';
    try {
      const response = await fetch(`/api/pricing/estimate?${params}`, {signal: controller.signal});
      const q = await response.json();
      if (current !== revision) return;
      if (!response.ok) throw new Error(q.detail || 'Estimate unavailable. Please try again.');
      get('estimateRewards').textContent = money(q.reward_per_person_cents * q.target_responses);
      get('estimateFees').textContent = money((q.base_recruitment_fee_per_person_cents ?? q.recruitment_fee_per_person_cents) * q.target_responses);
      get('estimateSchedulingRow').hidden = !q.scheduling_service;
      get('estimateSchedulingFee').textContent = money((q.scheduling_fee_per_person_cents || 0) * q.target_responses);
      get('estimateUrgency').textContent = money(q.urgency_amount_cents);
      get('estimateTotal').textContent = money(q.total_cents);
      const timelines = {flexible: 'Flexible timeline', within_1_month: 'Within one month', within_1_week: 'Within one week'};
      get('estimateContext').textContent = `${q.target_responses} participants · ${timelines[q.urgency_level]}`;
      get('estimateFeeRule').textContent = `${money(q.base_recruitment_fee_per_person_cents ?? q.recruitment_fee_per_person_cents)} base recruitment fee per person · ${q.rate_bps / 100}% rate, ${money(q.minimum_fee_cents)} minimum${q.minimum_applied ? ' applied' : ''}.${q.scheduling_service ? ` Scheduling adds ${money(q.scheduling_fee_per_person_cents)} per person.` : ''}`;
      results.hidden = false;
      status.textContent = `Estimate ready. Total ${money(q.total_cents)}. Review the breakdown.`;
    } catch (error) {
      if (current !== revision || error.name === 'AbortError') return;
      status.setAttribute('data-error', '');
      status.textContent = error.name === 'TypeError'
        ? 'Could not connect. Check your connection and calculate again.'
        : error.name === 'SyntaxError' ? 'Estimate unavailable. Please calculate again or contact support.' : error.message;
    } finally {
      if (current === revision) {
        button.disabled = false;
        form.setAttribute('aria-busy', 'false');
      }
    }
  });
})();
