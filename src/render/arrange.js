// The check of an arrange fill and of the surface declaration that bounds it (docs/contracts/tree.md, "Arrange").
// It gives the same errors in a browser and in Node.js. The check never changes its arguments.
import { BINDING_KEYS, bindingErrors } from '../actions/action.js';
import { boundDiagnostics } from './bind.js';
import { WIDTH_COLUMNS, fillRuleDiagnostics, groupDiagnostics } from './rules.js';
import { countHint, diagnostic, errorTexts } from './diagnostics.js';

// The components that take an action binding of the page: each component with a list of binding keys. An item of
// one of these components names a bound action.
export const ACTION_COMPONENTS = new Set(Object.keys(BINDING_KEYS));
// The data field that must give the label of the bound action, for each action component that has one.
export const LABEL_FIELDS = { 'action-button': 'label', 'editable-form': 'submit_label', 'form-card': 'submit_label', upload: 'label' };
// A component with no model content that a region can still permit, because the binding of the page fixes each
// of its visible texts. An item of it must agree with its binding.
export const BOUND_TEXT = new Set(['action-button']);
export const MAX_REGIONS = 20;
export const MAX_ITEMS = 20;
export const MAX_ACTIONS = 40;
const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const MAX_NAME = 40;
const DECLARATION_KEYS = new Set(['regions', 'compose', 'fixed', 'sources', 'actions', 'actor', 'values']);
const REGION_KEYS = new Set(['name', 'allow', 'max', 'width', 'bound']);
const ARRANGE_KEYS = new Set(['arrange', 'items']);

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isName = (value) => typeof value === 'string' && value.length <= MAX_NAME && NAME.test(value);
// The text of a value with its keys in order, so that two equal values give the same text.
export function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
}

// The service operation of an action: its tool and its bound arguments, as a stable text. Two actions with the
// same operation send the same request, so a page shows one element for each operation.
export function operationOf(tool, args) {
  return stable({ tool, arguments: args ?? {} });
}

// A short text for an error. An object never gives its own text, because a fill can have a key toString.
export const shown = (value) => {
  if (typeof value === 'string') return value.slice(0, MAX_NAME);
  return value !== null && typeof value === 'object' ? Object.prototype.toString.call(value) : String(value);
};
export const isCount = (value, limit) => Number.isInteger(value) && value >= 1 && value <= limit;

// The errors of a surface declaration { regions, actions, actor, values }. catalog maps each component name to its
// contract. contextOf in bind.js checks values and the key bound of each region. areaErrors in compose.js checks the
// keys compose, fixed and sources. A surface with compose areas can have no region.
// A page gets these errors as a TypeError from surface(), before a model can send an arrange fill.
export function declarationErrors(declaration, catalog) {
  if (!isObject(declaration)) return ['(surface): must be an object'];
  const errors = Object.keys(declaration).filter((key) => !DECLARATION_KEYS.has(key))
    .map((key) => `${shown(key)}: unknown key`);
  const { regions, actions } = declaration;
  if (regions === undefined && declaration.compose !== undefined) {
    // Only compose areas.
  } else if (!Array.isArray(regions) || regions.length < 1 || regions.length > MAX_REGIONS) {
    errors.push(`regions: must be a list of 1 to ${MAX_REGIONS} regions`);
  } else {
    const names = new Set();
    regions.forEach((region, index) => {
      const path = `regions[${index}]`;
      if (!isObject(region)) return errors.push(`${path}: must be an object`);
      for (const key of Object.keys(region)) if (!REGION_KEYS.has(key)) errors.push(`${path}.${shown(key)}: unknown key`);
      if (!isName(region.name)) errors.push(`${path}.name: must be a lowercase name of 1 to ${MAX_NAME} characters`);
      else if (names.has(region.name)) errors.push(`${path}.name: two regions have the name ${region.name}`);
      else names.add(region.name);
      if (!isCount(region.max, MAX_ITEMS)) errors.push(`${path}.max: must be an integer from 1 to ${MAX_ITEMS}`);
      if (own(region, 'width') && !own(WIDTH_COLUMNS, region.width)) {
        errors.push(`${path}.width: must be narrow, medium or wide`);
      }
      const allow = region.allow;
      if (!Array.isArray(allow) || allow.length < 1) {
        errors.push(`${path}.allow: must be a list of 1 or more component names`);
      } else {
        allow.forEach((name, item) => {
          if (typeof name !== 'string' || !own(catalog, name)) {
            errors.push(`${path}.allow[${item}]: no contract has the name ${shown(name)}`);
          } else if (catalog[name].page_only) {
            errors.push(`${path}.allow[${item}]: only page code can fill ${name}, so a model cannot arrange it`);
          } else if (catalog[name].ai_content !== true && !BOUND_TEXT.has(name)) {
            // A component with no model content shows its text as content of the page, with no actor. A model
            // cannot arrange it.
            errors.push(`${path}.allow[${item}]: ${name} has no model content, so a model cannot arrange it`);
          } else if (allow.indexOf(name) !== item) {
            errors.push(`${path}.allow[${item}]: the name ${name} is in the list two times`);
          }
        });
      }
    });
  }
  if (actions !== undefined) {
    if (!isObject(actions) || Object.keys(actions).length > MAX_ACTIONS) {
      errors.push(`actions: must be an object with ${MAX_ACTIONS} actions at most`);
    } else {
      for (const [id, binding] of Object.entries(actions)) {
        const path = `actions.${shown(id)}`;
        if (!isName(id)) errors.push(`${path}: the id must be a lowercase name of 1 to ${MAX_NAME} characters`);
        else if (!isObject(binding)) errors.push(`${path}: must be an action binding`);
        else for (const error of bindingErrors(binding)) errors.push(`${path}: ${error}`);
      }
    }
  }
  return errors;
}

// The item with the trusted actor in its authorship slot, as the kit shows it. A model cannot set the actor.
export function withActor(item, contract, actor) {
  if (!actor || !contract?.slots?.authorship || !isObject(item)) return item;
  const value = { type: actor.type, id: actor.id, ...(own(actor, 'name') ? { name: actor.name } : {}) };
  return { ...item, slots: { ...(isObject(item.slots) ? item.slots : {}), authorship: value } };
}

// The check of one item of an arrange fill or one node of a compose tree, without the children of the node:
// - permits(name, path) gives the error of a component that the place does not permit, or null.
// - named is one map for the full fill, from each operation to its action id. One bound operation has one element on
//   the page. Two elements would have two idempotency keys, so two presses could send the same request two times. The
//   check compares the operation, not only the action id, because the page can bind two ids to one tool and the same
//   arguments.
// - bound and width come from the region or the area.
// Returns { errors, fill }. fill is the fill that the kit shows, or null if an error stopped the check before it.
export function itemDiagnostics(item, path, { declaration, catalog, permits, named, bound, width }) {
  const errors = [];
  const refuse = (error) => {
    errors.push(error);
    return { errors, fill: null };
  };
  const actions = isObject(declaration.actions) ? declaration.actions : {};
  if (!isObject(item)) return refuse(diagnostic(path, 'type-mismatch', 'must be an object'));
  const { action, ...rest } = item;
  const name = rest.component;
  // The page gives the actor of each item. A model cannot set it.
  if (isObject(rest.slots) && own(rest.slots, 'authorship')) {
    return refuse(diagnostic(path + '.slots.authorship', 'not-allowed-value', 'the page gives the actor, so a fill cannot set it'));
  }
  const forbidden = typeof name === 'string' && own(catalog, name) ? permits(name, path) : null;
  if (forbidden) return refuse(forbidden);
  const given = withActor(rest, own(catalog, name) ? catalog[name] : undefined, declaration.actor);
  // The other checks read the fill that the kit shows, with the value and the label of each binding.
  const { errors: found, fill } = boundDiagnostics(given, catalog, { values: declaration.values, bound }, path);
  errors.push(...found);
  if (found.length) return { errors, fill: null };
  // The composition rules of docs/contracts/composition.md, in the item. The caller checks the group of the items.
  const ruled = fillRuleDiagnostics(fill, path, width);
  errors.push(...ruled);
  if (ruled.length) return { errors, fill: null };
  if (!ACTION_COMPONENTS.has(name)) {
    if (own(item, 'action')) refuse(diagnostic(path + '.action', 'not-allowed-value', `${name} does not take an action`));
    return { errors, fill };
  }
  // A data grid with a bound source is read-only, so it is not an action item and it takes no action.
  if (name === 'data-grid' && own(fill.data, 'source')) {
    if (own(item, 'action')) {
      refuse(diagnostic(path + '.action', 'not-allowed-value', 'a data-grid with a source does not take an action'));
    }
    return { errors, fill };
  }
  if (!own(item, 'action')) return refuse(diagnostic(path + '.action', 'missing-required', `a bound action is necessary for ${name}`));
  if (typeof action !== 'string' || !own(actions, action)) {
    return refuse(diagnostic(path + '.action', 'unknown-action', `the page bound no action with the id ${shown(action)}`));
  }
  // An item can use only a binding whose keys its component uses. Thus a model cannot put a form, upload or
  // data grid binding on an action button, which would send the action with no fields and no file.
  const unused = Object.keys(actions[action])
    .find((key) => actions[action][key] !== undefined && !BINDING_KEYS[name].includes(key));
  if (unused !== undefined) {
    return refuse(diagnostic(path + '.action', 'not-allowed-value',
      `${name} does not use the key ${shown(unused)} of the binding of the action ${action}`));
  }
  const operation = operationOf(actions[action].tool, actions[action].arguments);
  const first = named.get(operation);
  if (first === action) return refuse(diagnostic(path + '.action', 'duplicate-value', `the fill names the action ${action} two times`));
  if (first !== undefined) {
    return refuse(diagnostic(path + '.action', 'duplicate-value', `the action ${action} has the tool and the arguments of the action ${first}`));
  }
  named.set(operation, action);
  const label = actions[action].label;
  const field = LABEL_FIELDS[name];
  if (field && label !== undefined && fill.data[field] !== label) {
    refuse(diagnostic(`${path}.data.${field}`, 'label-mismatch', `must be equal to the label of the bound action ${action}`));
  }
  // An action button shows its description. With no description in the binding, a description of the fill
  // would be model text as content of the page.
  const description = actions[action].description ?? null;
  if (name === 'action-button' && (own(fill.data, 'description') || description !== null)
    && (fill.data.description ?? null) !== description) {
    refuse(diagnostic(path + '.data.description', 'description-mismatch', `must be equal to the description of the bound action ${action}`));
  }
  return { errors, fill };
}

// The errors of an arrange fill { arrange, items } for a valid declaration. An empty list means that the kit can
// show the items. A fill with an error shows no item.
export function arrangeErrors(value, declaration, catalog) {
  return errorTexts(arrangeDiagnostics(value, declaration, catalog));
}

export function arrangeDiagnostics(value, declaration, catalog) {
  if (!isObject(value)) return [diagnostic('(arrange)', 'type-mismatch', 'must be an object')];
  const errors = Object.keys(value).filter((key) => !ARRANGE_KEYS.has(key)).map((key) =>
    diagnostic(shown(key), 'unknown-field', 'unknown key', { correctionPath: '(arrange)' }));
  const region = typeof value.arrange === 'string'
    ? (declaration.regions ?? []).find((each) => each.name === value.arrange) : undefined;
  if (!own(value, 'arrange')) errors.push(diagnostic('arrange', 'missing-required', 'a required field is missing'));
  else if (!region) errors.push(diagnostic('arrange', 'unknown-region', `no region has the name ${shown(value.arrange)}`));
  if (!own(value, 'items')) {
    errors.push(diagnostic('items', 'missing-required', 'a required field is missing'));
    return errors;
  }
  const max = region ? region.max : MAX_ITEMS;
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > max) {
    const code = !Array.isArray(value.items) ? 'type-mismatch' : value.items.length === 0 ? 'too-few' : 'too-many';
    errors.push(diagnostic('items', code, `must be a list of 1 to ${max} fills`, { hint: countHint(1, max, 'fills') }));
    return errors;
  }
  if (!region) return errors;
  const named = new Map();
  const permits = (name, path) => (region.allow.includes(name) ? null
    : diagnostic(path + '.component', 'not-allowed-value', `the region ${region.name} does not permit ${name}`));
  value.items.forEach((item, index) => {
    errors.push(...itemDiagnostics(item, `items[${index}]`, { declaration, catalog, permits, named, bound: region.bound, width: region.width }).errors);
  });
  // The items of the region are one group for the rule one-primary.
  if (!errors.length) errors.push(...groupDiagnostics(value.items, 'items'));
  return errors;
}
