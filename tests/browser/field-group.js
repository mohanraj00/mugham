// The browser checks of a repeated group (catalog/README.md, "Repeated groups"): the keyboard, the focus after an
// addition and a removal, the limits, the status texts, forced colors and the edits of a typed form.
// Each expected value comes from the contract.
export const CLUB_PAGE = 'examples/forms/club.html';

const ADDED_ID = /^item-[0-9a-f]{32}$/;

export async function fieldGroupChecks(session, sessionId, base, modes, { evaluate, open, key }, problems) {
  const steps = [];
  const page = (expression) => evaluate(session, sessionId, expression);
  const press = (name, code, number, text) => key(session, sessionId, name, code, number, text);
  const enter = () => press('Enter', 'Enter', 13, '\r');
  const space = () => press(' ', 'Space', 32, ' ');
  const tab = () => press('Tab', 'Tab', 9);
  const type = (text) => session.send('Input.insertText', { text }, sessionId);
  const check = (mode, step, ok, detail) => steps.push({ page: CLUB_PAGE, step: mode + ': ' + step, ok, detail: JSON.stringify(detail) });
  const helpers = `
    const form = document.querySelector('mu-editable-form');
    const group = form.shadowRoot.querySelector('mu-field-group');
    const root = group.shadowRoot;
    const items = () => [...root.querySelectorAll('[part="item"]')];
    const labels = () => [...root.querySelectorAll('[part="item-label"]')].map((node) => node.textContent);
    const add = () => root.querySelector('[part="add"]');
    const removes = () => [...root.querySelectorAll('[part="remove"]')];
    const status = () => root.querySelector('[part="status"]').textContent;
    const focused = () => {
      let node = document.activeElement;
      while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
      return node;
    };
    // The item and the field name of the focused input, or the part of a focused button.
    const where = () => {
      const node = focused();
      const field = items().flatMap((item, index) => [...item.children].filter((child) => child.shadowRoot?.contains(node))
        .map((child) => (index + 1) + ':' + child.fill.data.name));
      return field[0] ?? node?.getAttribute('part') ?? node?.tagName;
    };
    const lastRequest = () => JSON.parse(document.querySelector('#main pre').textContent || '{}');
  `;
  const ready = () => page(`new Promise((done, fail) => {
    const end = performance.now() + 5000;
    (function wait() {
      if (document.querySelector('mu-editable-form')?.shadowRoot?.querySelector('mu-field-group')?.shadowRoot?.querySelector('[part="add"]')) return done(true);
      if (performance.now() > end) return fail(new Error('the club form did not show'));
      requestAnimationFrame(wait);
    })();
  })`);
  const state = () => page(`(() => { ${helpers} return { labels: labels(), where: where(), status: status(),
    add: add().getAttribute('aria-disabled'), removes: removes().map((node) => [node.getAttribute('aria-label'), node.getAttribute('aria-disabled')]) }; })()`);
  try {
    for (const [mode, features] of Object.entries(modes)) {
      await session.send('Emulation.setEmulatedMedia', { features }, sessionId);
      await open(session, sessionId, `${base}/${CLUB_PAGE}`, problems);
      await ready();
      const start = await page(`(() => { ${helpers}
        return { labels: labels(), add: add().textContent, removes: removes().map((node) => node.getAttribute('aria-label')),
          sizes: [add(), ...removes()].map((node) => {
            const box = node.getBoundingClientRect();
            const size = parseFloat(getComputedStyle(node).minHeight);
            return [size > 0, box.width >= size, box.height >= size];
          }) };
      })()`);
      check(mode, 'each item has its position and its own Remove name', JSON.stringify(start.labels) === '["Member 1","Member 2"]'
        && JSON.stringify(start.removes) === '["Remove Member 1","Remove Member 2"]' && start.add === 'Add Member', start);
      check(mode, 'each button has the control size of the kit at the minimum', start.sizes.flat().every(Boolean), start.sizes);
      if (mode === 'forced-colors') {
        // An unavailable button shows GrayText.
        const gray = await page(`(() => { ${helpers}
          const probe = document.body.appendChild(document.createElement('span'));
          probe.style.color = 'GrayText';
          const grayText = getComputedStyle(probe).color;
          probe.remove();
          removes()[1].click();
          // The color of a button has a transition, so the check reads it after the transition ends.
          return new Promise((done) => setTimeout(() => {
            const remove = removes()[0];
            done({ grayText, color: getComputedStyle(remove).color, disabled: remove.getAttribute('aria-disabled'), status: status() });
          }, 500));
        })()`);
        check(mode, 'at the minimum, Remove is unavailable and shows GrayText', gray.disabled === 'true' && gray.color === gray.grayText, gray);
      }
      if (mode !== 'light') continue;

      // The element refuses a fill that the contract format cannot refuse: a repeated ID, more items than the maximum,
      // a value in the fields of an item template, and an item whose fields are not the fields of the template.
      const refusals = await page(`(() => {
        const field = (name, value) => ({ component: 'field', version: '1.0.0', data: { name, label: 'Name', ...(value === undefined ? {} : { value }) } });
        const item = (id, value = 'A') => ({ component: 'group-item', version: '1.0.0', data: { id, fields: [field('name', value)] } });
        const errors = (change) => {
          const node = document.createElement('mu-field-group');
          let found = null;
          node.addEventListener('mu-refused', (event) => { found = event.detail.errors; });
          node.fill = { component: 'field-group', version: '1.0.0', data: { name: 'members', label: 'Club members', item_label: 'Member',
            minimum: 1, maximum: 2, fields: [field('name')], items: [item('m-1')], ...change } };
          return found ? found.map((error) => typeof error === 'string' ? error : error.path + ': ' + error.message) : node.dataset.state;
        };
        return {
          valid: errors({}),
          repeated: errors({ items: [item('m-1'), item('m-1', 'B')] }),
          maximum: errors({ items: [item('m-1'), item('m-2'), item('m-3')] }),
          template: errors({ fields: [field('name', 'A')] }),
          other: errors({ items: [{ component: 'group-item', version: '1.0.0', data: { id: 'm-1', fields: [{ ...field('name', 'A'), data: { name: 'title', label: 'Name', value: 'A' } }] } }] }),
        };
      })()`);
      const has = (list, text) => Array.isArray(list) && list.some((error) => String(error).includes(text));
      // With bound items (rule 9), the form refuses a fill with an item ID that the page does not bind, and the
      // refusal names the ID. The same fill with the bound IDs, and a binding with no items, are accepted.
      const bound = await page(`(() => {
        const field = (name, value) => ({ component: 'field', version: '1.0.0', data: { name, label: 'Name', ...(value === undefined ? {} : { value }) } });
        const item = (id, value) => ({ component: 'group-item', version: '1.0.0', data: { id, fields: [field('name', value)] } });
        // The kit binds the actor and gives each fill its authorship slot, so this step takes them from the club form.
        const club = document.querySelector('mu-editable-form');
        const slots = club.fill.slots;
        const errors = (items) => {
          const node = document.createElement('mu-editable-form');
          node.actor = club.actor;
          let found = null;
          node.addEventListener('mu-refused', (event) => { found = event.detail.errors; });
          node.action = { tool: 'club.save', label: 'Save', title: 'Club', editable: { members: 'Club members' },
            groups: { members: { item_label: 'Member', minimum: 1, maximum: 2, fields: { name: 'Name' }, ...(items ? { items } : {}) } } };
          node.fill = { component: 'editable-form', version: '1.0.0', data: { title: 'Club', submit_label: 'Save', fields: [
            { component: 'field-group', version: '1.0.0', data: { name: 'members', label: 'Club members', item_label: 'Member',
              minimum: 1, maximum: 2, fields: [field('name')], items: [item('m-ana', 'Ana'), item('m-zed', 'Zed')] } }] }, slots };
          return found ? found.map((error) => typeof error === 'string' ? error : error.path + ': ' + error.message) : node.dataset.state;
        };
        return { unbound: errors(['m-ana', 'm-bo']), bound: errors(['m-ana', 'm-zed']), none: errors(null) };
      })()`);
      check(mode, 'with bound items, the form refuses a fill with an ID that the page does not bind, and names it',
        has(bound.unbound, 'the item m-zed of the group members is not an item of the application')
        && bound.bound === 'default' && bound.none === 'default', bound);
      check(mode, 'the element refuses a repeated ID, too many items, a template value and other item fields', refusals.valid === 'default'
        && has(refusals.repeated, 'the item IDs must be unique') && has(refusals.maximum, 'more items than the maximum')
        && has(refusals.template, 'the fields of an item have no value') && has(refusals.other, 'must be field 1 of an item'), refusals);

      // Enter on Add adds an item and moves the focus to its first field.
      await page(`(() => { ${helpers} add().focus(); return true; })()`);
      await enter();
      let now = await state();
      check(mode, 'Enter on Add adds an item and moves the focus to it', JSON.stringify(now.labels) === '["Member 1","Member 2","Member 3"]'
        && now.where === '3:name' && now.status === 'Member 3 added.', now);
      await type('Cy');

      // Tab moves from the last field of an item to its Remove button.
      await page(`(() => { ${helpers} items()[0].querySelector('mu-yes-no-field').shadowRoot.querySelector('input:checked').focus(); return true; })()`);
      await tab();
      now = await state();
      check(mode, 'Tab moves from the last field of an item to its Remove button', now.where === 'remove', now);

      // A change of a saved item. The form asks for the edit type of the change.
      await page(`(() => { ${helpers}
        const input = items()[0].querySelector('mu-date-field').shadowRoot.querySelector('input');
        input.focus();
        input.value = '2001-03-04';
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        return true;
      })()`);

      // Space on Remove Member 2 removes it and moves the focus to the next item.
      await page(`(() => { ${helpers} removes()[1].focus(); return true; })()`);
      await space();
      now = await state();
      check(mode, 'Space on Remove removes the item and moves the focus to the next item', JSON.stringify(now.labels) === '["Member 1","Member 2"]'
        && now.where === '2:name' && now.status === 'Member 2 removed.', now);

      // The maximum is 6. At the limit, Add stays and is marked unavailable, and a press gives the reason.
      for (let count = 2; count < 6; count += 1) await page(`(() => { ${helpers} add().click(); return true; })()`);
      await page(`(() => { ${helpers} add().focus(); return true; })()`);
      await enter();
      now = await state();
      check(mode, 'at the maximum, Add is unavailable and gives the reason', now.labels.length === 6 && now.add === 'true'
        && now.where === 'add' && now.status === 'A group has at most 6 items.', now);

      // Remove the added items again. The focus goes to the Add button after the last item.
      for (let count = 6; count > 2; count -= 1) await page(`(() => { ${helpers} removes().at(-1).click(); return true; })()`);
      now = await state();
      check(mode, 'after a removal of the last item, the focus goes to Add', now.labels.length === 2 && now.where === 'add', now);

      // The request: the form asks for the edit type of the changed field of a saved item first.
      await page(`(() => { ${helpers} form.shadowRoot.querySelector('[part="button"], button[type="submit"]').click(); return true; })()`);
      now = await page(`(() => { ${helpers} return { where: focused()?.value, error: form.shadowRoot.querySelector('.field-error').textContent,
        sent: document.querySelector('#main pre').textContent }; })()`);
      check(mode, 'a changed field of a saved item asks for its edit type', now.where === 'judgment' && now.error === 'Choose an edit type.'
        && now.sent === '', now);
      await page(`(() => { ${helpers}
        const field = items()[0].querySelector('mu-date-field');
        [...field.shadowRoot.querySelectorAll('input[type="radio"]')].find((node) => node.value === 'correction').click();
        form.shadowRoot.querySelector('[part="button"], button[type="submit"]').click();
        return true;
      })()`);
      await page('new Promise((done) => setTimeout(() => done(true), 200))');
      const request = await page(`(() => { ${helpers} return lastRequest(); })()`);
      const items = request.arguments?.members?.items ?? [];
      const edits = (request.edits ?? []).map(({ item, member, op, type, old_value: old, new_value: next }) => ({ item, member, op, type, old, next }));
      const added = items[1]?.id ?? '';
      const expected = [
        { item: 'm-ana', member: 'birth_date', op: 'set', type: 'correction', old: '2001-03-14', next: '2001-03-04' },
        { item: added, op: 'add', type: 'judgment', next: { name: 'Cy', birth_date: '', fee: { state: 'unanswered' }, active: { state: 'unanswered' } } },
        { item: 'm-bo', op: 'remove', type: 'judgment', old: { name: 'Bo', birth_date: '1998-11-02', fee: { kind: 'money', currency: 'EUR', amount: '40.00' }, active: false } },
      ];
      check(mode, 'the request has the items and one edit for each change', ADDED_ID.test(added) && items.length === 2 && items[0].id === 'm-ana'
        && JSON.stringify(edits) === JSON.stringify(expected), { items, edits });
    }
  } catch (error) {
    steps.push({ page: CLUB_PAGE, step: 'field group', ok: false, detail: String(error?.stack ?? error) });
  }
  return steps;
}
