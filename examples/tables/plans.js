// Three synthetic membership plans of a library (mohanraj00/mugham#349). The page checks each value and each
// difference, and it binds them in code. The fill only names the bindings, so a model cannot write a figure.
import { define } from '../../src/components/index.js';
import { createKit, fill } from '../../src/kit.js';

define();
const AUTHOR = { type: 'agent', id: 'plan-helper' };
const { mount } = createKit({ actor: AUTHOR });
const SHEET = { source: 'Synthetic plan sheet', locator: 'https://example.org/plans' };
const PLANS = ['Plan A', 'Plan B', 'Plan C'];
const ROWS = [
  { label: 'Yearly fee', unit: 'EUR', values: ['30.00', '18.00', '45.00'], differences: [null, '12.00 less', '15.00 more'] },
  { label: 'Loans', values: ['40', '30', null], differences: [null, '10 fewer', null] },
  { label: 'Cost for 30 loans', unit: 'EUR', values: ['30.00', '18.00', '45.00'], differences: [null, '12.00 less', '15.00 more'] },
];
const values = {
  pick: { value: 'Plan B', label: 'Recommended', meaning: 'plan-pick' },
  reason: { value: 'Lowest cost for 30 loans', label: 'Reason', meaning: 'plan-reason' },
};
const cells = (row, at) => PLANS.map((plan, index) => {
  if (row.values[index] === null) return fill('comparison-cell', { missing: 'Not published' });
  const name = `r${at}_${index}`;
  values[name] = { value: row.values[index], label: row.label, meaning: 'plan-value', subject: plan, citation: SHEET,
    ...(row.unit ? { unit: row.unit } : {}) };
  const data = { value: { bind: name } };
  if (row.differences[index] !== null) {
    values[`${name}_d`] = { value: row.differences[index], label: 'Compared with Plan A', meaning: 'plan-difference',
      subject: plan, ...(row.unit ? { unit: row.unit } : {}) };
    data.difference = { bind: `${name}_d` };
  }
  return fill('comparison-cell', data);
});
const bound = { 'comparison-cell.value': ['plan-value'], 'comparison-cell.difference': ['plan-difference'],
  'comparison.pick': ['plan-pick'], 'comparison.pick_reason': ['plan-reason'] };
document.getElementById('main').append(
  mount('comparison', { title: 'Membership plans', choices: PLANS, base: 'Plan A', pick: { bind: 'pick' },
    pick_reason: { bind: 'reason' }, rows: ROWS.map((row, at) => fill('comparison-row', { label: row.label, cells: cells(row, at) })) },
  { values, bound }),
  mount('comparison', { title: 'Two plans with no mark', choices: ['Plan A', 'Plan B'], base: 'Plan A', rows: [
    fill('comparison-row', { label: 'Yearly fee', cells: [fill('comparison-cell', { value: 'EUR 30.00' }),
      fill('comparison-cell', { value: 'EUR 18.00', difference: 'EUR 12.00 less' })] }),
  ] }),
);
