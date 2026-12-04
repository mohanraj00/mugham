// The check of an arrange fill and of the surface declaration that bounds it (docs/contracts/tree.md, "Arrange").
// It gives the same errors in a browser and in Node.js. The check never changes its arguments.
import { BINDING_KEYS, bindingErrors } from '../actions/action.js';
import { fillErrors } from './validate.js';
import { WIDTH_COLUMNS, fillRuleErrors, groupErrors } from './rules.js';

// The components that take an action binding of the page: each component with a list of binding keys. An item of
// one of these components names a bound action.
export const ACTION_COMPONENTS = new Set(Object.keys(BINDING_KEYS));
// The data field that must give the label of the bound action, for each action component that has one.
const LABEL_FIELDS = { 'action-button': 'label', 'editable-form': 'submit_label', 'form-card': 'submit_label', upload: 'label' };
// A component with no model content that a region can still permit, because the binding of the page fixes each
// of its visible texts. An item of it must agree with its binding.
const BOUND_TEXT = new Set(['action-button']);
export const MAX_REGIONS = 20;
export const MAX_ITEMS = 20;
export const MAX_ACTIONS = 40;
const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MAX_NAME = 40;
const DECLARATION_KEYS = new Set(['regions', 'actions', 'actor']);
const REGION_KEYS = new Set(['name', 'allow', 'max', 'width']);
const ARRANGE_KEYS = new Set(['arrange', 'items']);

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isName = (value) => typeof value === 'string' && value.length <= MAX_NAME && NAME.test(value);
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

const shown = (value) => (typeof value === 'string' ? value.slice(0, MAX_NAME) : String(value));
const isCount = (value, limit) => Number.isInteger(value) && value >= 1 && value <= limit;

// The errors of a surface declaration { regions, actions, actor }. catalog maps each component name to its contract.
// A page gets these errors as a TypeError from surface(), before a model can send an arrange fill.
export function declarationErrors(declaration, catalog) {
  if (!isObject(declaration)) return ['(surface): must be an object'];
  const errors = Object.keys(declaration).filter((key) => !DECLARATION_KEYS.has(key))
    .map((key) => `${shown(key)}: unknown key`);
  const { regions, actions } = declaration;
  if (!Array.isArray(regions) || regions.length < 1 || regions.length > MAX_REGIONS) {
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

// The errors of an arrange fill { arrange, items } for a valid declaration. An empty list means that the kit can
// show the items. A fill with an error shows no item.
export function arrangeErrors(value, declaration, catalog) {
  if (!isObject(value)) return ['(arrange): must be an object'];
  const errors = Object.keys(value).filter((key) => !ARRANGE_KEYS.has(key)).map((key) => `${shown(key)}: unknown key`);
  const region = typeof value.arrange === 'string'
    ? declaration.regions.find((each) => each.name === value.arrange) : undefined;
  if (!own(value, 'arrange')) errors.push('arrange: a required field is missing');
  else if (!region) errors.push(`arrange: no region has the name ${shown(value.arrange)}`);
  if (!own(value, 'items')) {
    errors.push('items: a required field is missing');
    return errors;
  }
  const max = region ? region.max : MAX_ITEMS;
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > max) {
    errors.push(`items: must be a list of 1 to ${max} fills`);
    return errors;
  }
  if (!region) return errors;
  const actions = isObject(declaration.actions) ? declaration.actions : {};
  // One bound operation has one element on the page. Two elements would have two idempotency keys, so two
  // presses could send the same request two times. The check compares the operation, not only the action id,
  // because the page can bind two ids to one tool and the same arguments.
  const named = new Map();
  value.items.forEach((item, index) => {
    const path = `items[${index}]`;
    if (!isObject(item)) return errors.push(`${path}: must be an object`);
    const { action, ...rest } = item;
    const name = rest.component;
    // The page gives the actor of each item. A model cannot set it.
    if (isObject(rest.slots) && own(rest.slots, 'authorship')) {
      return errors.push(`${path}.slots.authorship: the page gives the actor, so a fill cannot set it`);
    }
    if (typeof name === 'string' && own(catalog, name) && !region.allow.includes(name)) {
      return errors.push(`${path}.component: the region ${region.name} does not permit ${name}`);
    }
    const fill = withActor(rest, own(catalog, name) ? catalog[name] : undefined, declaration.actor);
    const found = fillErrors(fill, catalog, path);
    errors.push(...found);
    if (found.length) return;
    // The composition rules of docs/contracts/composition.md, in the item. The region is a group too: the check
    // after the items gives the rule one-primary for it.
    const ruled = fillRuleErrors(fill, path, region.width);
    errors.push(...ruled);
    if (ruled.length) return;
    if (!ACTION_COMPONENTS.has(name)) {
      if (own(item, 'action')) errors.push(`${path}.action: ${name} does not take an action`);
      return;
    }
    // A data grid with a bound source is read-only, so it is not an action item and it takes no action.
    if (name === 'data-grid' && own(fill.data, 'source')) {
      if (own(item, 'action')) errors.push(`${path}.action: a data-grid with a source does not take an action`);
      return;
    }
    if (!own(item, 'action')) return errors.push(`${path}.action: a bound action is necessary for ${name}`);
    if (typeof action !== 'string' || !own(actions, action)) {
      return errors.push(`${path}.action: the page bound no action with the id ${shown(action)}`);
    }
    // An item can use only a binding whose keys its component uses. Thus a model cannot put a form, upload or
    // data grid binding on an action button, which would send the action with no fields and no file.
    const unused = Object.keys(actions[action])
      .find((key) => actions[action][key] !== undefined && !BINDING_KEYS[name].includes(key));
    if (unused !== undefined) {
      return errors.push(`${path}.action: ${name} does not use the key ${shown(unused)} of the binding of the action ${action}`);
    }
    const operation = operationOf(actions[action].tool, actions[action].arguments);
    const first = named.get(operation);
    if (first === action) return errors.push(`${path}.action: the fill names the action ${action} two times`);
    if (first !== undefined) {
      return errors.push(`${path}.action: the action ${action} has the tool and the arguments of the action ${first}`);
    }
    named.set(operation, action);
    const label = actions[action].label;
    const field = LABEL_FIELDS[name];
    if (field && label !== undefined && fill.data[field] !== label) {
      errors.push(`${path}.data.${field}: must be equal to the label of the bound action ${action}`);
    }
    // An action button shows its description. With no description in the binding, a description of the fill
    // would be model text as content of the page.
    const description = actions[action].description ?? null;
    if (name === 'action-button' && (own(fill.data, 'description') || description !== null)
      && (fill.data.description ?? null) !== description) {
      errors.push(`${path}.data.description: must be equal to the description of the bound action ${action}`);
    }
  });
  // The items of the region are one group for the rule one-primary.
  if (!errors.length) errors.push(...groupErrors(value.items, 'items'));
  return errors;
}
