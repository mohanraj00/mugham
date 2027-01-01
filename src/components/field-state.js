// The closed codes of an editable value (field-state.md). Page marks cannot replace a local edit or receipt state.
export const fieldStateKey = Object.freeze({
  base: null, proposed: 'field.state_proposed', changed: 'form.changed', invalid: 'field.state_invalid',
  pending: 'action.pending', stalled: 'action.pending', refused: 'action.not_done', stale: 'field.state_stale',
});

export function pageFieldState(state) {
  if (!['base', 'proposed', 'stale', 'base-changed'].includes(state)) throw new TypeError('mark: unknown page field state');
  return state;
}

// The local action and validation states take precedence over the saved draft.
export function localFieldState({ pending, stalled, invalid, refused, draft }) {
  if (pending) return stalled ? 'stalled' : 'pending';
  if (invalid) return 'invalid';
  if (refused) return 'refused';
  return draft ? 'changed' : 'base';
}

export function fieldState(local = 'base', page = 'base') {
  return local === 'base' ? page : local;
}
