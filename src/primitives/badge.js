import { t } from '../locale.js';
import { el, sheet } from '../render/dom.js';

function badgeLabelCss(includeInfo) {
  return `
  [data-badge] {
    font: var(--mu-type-caption); color: var(--mu-color-text); background: var(--mu-color-surface);
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
    padding: var(--mu-space-1) var(--mu-space-2); min-inline-size: 0; overflow-wrap: anywhere;
  }${includeInfo ? `
  :where([data-badge]).info { background: var(--mu-color-info); color: var(--mu-color-on-info); border-color: currentColor; }` : ''}
  :where([data-badge]).success { background: var(--mu-color-success); color: var(--mu-color-on-success); border-color: currentColor; }
  :where([data-badge]).warning { background: var(--mu-color-warning); color: var(--mu-color-on-warning); border-color: currentColor; }
  :where([data-badge]).danger { border-color: var(--mu-color-danger); }
  @media (forced-colors: active) {
    [data-badge] { color: CanvasText; background: Canvas; border-color: CanvasText; }
  }
`;
}

export const BADGE_LABEL_CSS = sheet(badgeLabelCss(true));

// words is a text or a list of texts.
export function badgeLabel(words, tone, attributes) {
  const label = el('span', { ...attributes, class: tone }, ...[words].flat());
  label.dataset.badge = '';
  return label;
}

export const APPROVAL_STATES = Object.freeze({
  approved: { key: 'approval.approved', tone: 'success' },
  pending: { key: 'approval.pending', tone: 'warning' },
  rejected: { key: 'approval.rejected', tone: 'danger' },
});

export const APPROVAL_MARK_CSS = sheet(`${badgeLabelCss(false)}
  [part="approval-mark"] {
    display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1);
    font: var(--mu-type-caption); overflow-wrap: anywhere;
  }
`);

// A named group keeps the state and its details together without a live announcement.
export function approvalMark({ state, by, at }, words) {
  if (!Object.hasOwn(APPROVAL_STATES, state)) return null;
  const { key, tone } = APPROVAL_STATES[state];
  words ??= t(key);
  let details = null;
  if (by) details = at ? t('approval.by_at', { name: by, time: at }) : t('approval.by', { name: by });
  else if (at) details = t('approval.at', { time: at });
  return el('span', { part: 'approval-mark', role: 'group', 'aria-label': t('approval.mark', { state: words }) },
    badgeLabel(words, tone),
    details ? el('span', {}, ' ', details) : null);
}
