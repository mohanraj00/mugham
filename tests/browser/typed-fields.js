// The browser checks of the quantity field and the yes or no field (catalog/README.md, "Typed values"): the keyboard,
// the accessible name, forced colors, the number format of the locale, a necessary field and the typed edits.
// Each expected value comes from the contract.
export const ROOM_PAGE = 'examples/forms/room.html';

const MONEY = (amount) => ({ kind: 'money', currency: 'EUR', amount });
const UNKNOWN = { state: 'unknown' };

export async function typedFieldChecks(session, sessionId, base, modes, { evaluate, open, key }, problems) {
  const steps = [];
  const page = (expression) => evaluate(session, sessionId, expression);
  const press = (name, code, number, text) => key(session, sessionId, name, code, number, text);
  const tab = () => press('Tab', 'Tab', 9);
  const space = () => press(' ', 'Space', 32, ' ');
  const down = () => press('ArrowDown', 'ArrowDown', 40);
  const type = (text) => session.send('Input.insertText', { text }, sessionId);
  const check = (mode, step, ok, detail) => steps.push({ page: ROOM_PAGE, step: mode + ': ' + step, ok, detail: JSON.stringify(detail) });
  // The fields of the editable form by name, in the shadow root of the form.
  const helpers = `
    const form = document.querySelector('mu-editable-form');
    const card = document.querySelector('mu-form-card');
    const field = (name) => [...form.shadowRoot.querySelectorAll('mu-quantity-field, mu-yes-no-field')].find((node) => node.fill.data.name === name);
    const input = (name) => field(name).shadowRoot.querySelector('[part="input"]');
    const parsed = (name) => field(name).shadowRoot.querySelector('[part="parsed"]');
    const focused = () => {
      let node = document.activeElement;
      while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
      return node;
    };
    const named = (node) => (node.getAttribute('aria-labelledby') ?? '').split(' ')
      .map((id) => node.getRootNode().getElementById(id)?.textContent ?? '').join(' ');
    const lastRequest = () => JSON.parse(document.querySelector('#main pre').textContent || '{}');
  `;
  const ready = () => page(`new Promise((done, fail) => {
    const end = performance.now() + 5000;
    (function wait() {
      if (document.querySelector('mu-editable-form')?.shadowRoot?.querySelector('mu-yes-no-field')
        && document.querySelector('mu-form-card')?.shadowRoot?.querySelector('[part="value"]')) return done(true);
      if (performance.now() > end) return fail(new Error('the room form did not show'));
      requestAnimationFrame(wait);
    })();
  })`);
  // Clears an amount input as a person does, and puts the focus in it.
  const clear = (name) => page(`(() => { ${helpers}
    const node = input('${name}');
    node.focus();
    node.select();
    return true;
  })()`);
  try {
    for (const [mode, features] of Object.entries(modes)) {
      await session.send('Emulation.setEmulatedMedia', { features }, sessionId);
      await open(session, sessionId, `${base}/${ROOM_PAGE}`, problems);
      await ready();
      const start = await page(`(() => { ${helpers}
        const deposit = input('deposit');
        const kind = field('deposit').shadowRoot.querySelector('[part="kind"]');
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.color = 'CanvasText';
        const canvasText = getComputedStyle(probe).color;
        probe.remove();
        const forced = matchMedia('(forced-colors: active)').matches;
        const radios = [...field('insured').shadowRoot.querySelectorAll('[part="choices"] input[type="radio"]')];
        return {
          name: named(deposit), shareName: named(input('club_share')), boxName: named(input('boxes')), value: deposit.value,
          kindAfter: deposit.compareDocumentPosition(kind) === Node.DOCUMENT_POSITION_FOLLOWING,
          kindColor: !forced || getComputedStyle(kind).color === canvasText,
          legend: field('insured').shadowRoot.querySelector('legend').textContent,
          radios: radios.map((radio) => radio.labels[0].textContent), checked: radios.filter((radio) => radio.checked).map((radio) => radio.value),
          unknownBox: field('boxes').shadowRoot.querySelector('[part="unknown"]')?.labels[0].textContent,
          cardValues: [...card.shadowRoot.querySelectorAll('[part="value"]')].map((node) => node.textContent),
          parsed: parsed('deposit').textContent, parsedLive: parsed('deposit').getAttribute('aria-live'),
          parsedDescribes: (deposit.getAttribute('aria-describedby') ?? '').split(' ').includes(parsed('deposit').id),
          parsedColor: !forced || getComputedStyle(parsed('deposit')).color === canvasText,
          parsedEmpty: parsed('club_share').textContent,
        };
      })()`);
      check(mode, 'the accessible name of an amount has its label and its kind', start.name === 'Deposit EUR'
        && start.shareName === 'Share that the club pays %' && start.boxName === 'Weight of the boxes kg' && start.kindAfter && start.kindColor, start);
      check(mode, 'a yes or no field is a group of radios with the answer of the fill', start.legend === 'Does the club have insurance?'
        && JSON.stringify(start.radios) === JSON.stringify(['Yes', 'No', 'I do not know']) && JSON.stringify(start.checked) === '["no"]'
        && start.unknownBox === 'I do not know', start);
      check(mode, 'the form card shows each typed value as text', JSON.stringify(start.cardValues)
        === JSON.stringify(['EUR 120.00'.replace(' ', ' '), 'Not answered', 'Not answered', 'No']), start);
      check(mode, 'the parsed view shows the amount as the kit reads it, in the format of the read view', start.parsed === start.cardValues[0]
        && start.parsedLive === null && start.parsedDescribes && start.parsedColor && start.parsedEmpty === '', start);
      if (mode !== 'light') continue;

      // A necessary amount with no answer: a submit sends nothing, and the focus goes to the amount.
      await clear('deposit');
      await press('Backspace', 'Backspace', 8);
      await page(`(() => { ${helpers} form.shadowRoot.querySelector('button[type="submit"]').click(); return true; })()`);
      const empty = await page(`(() => { ${helpers}
        return { focus: focused() === input('deposit'), problem: field('deposit').shadowRoot.querySelector('[part="problem"]').textContent,
          sent: document.querySelector('#main pre').textContent };
      })()`);
      check(mode, 'a necessary amount with no answer sends nothing', empty.focus && empty.problem === 'Give an answer.' && empty.sent === '', empty);
      const noParsed = await page(`(() => { ${helpers} return parsed('deposit').textContent; })()`);
      check(mode, 'an empty amount shows no parsed text', noParsed === '', noParsed);

      // More decimals than the page permits: the field never rounds.
      await type('120.505');
      await tab();
      const decimals = await page(`(() => { ${helpers} return field('deposit').shadowRoot.querySelector('[part="problem"]').textContent; })()`);
      check(mode, 'an amount with too many decimals is refused, not rounded', decimals === 'Give at most 2 decimals.', decimals);
      const refusedParsed = await page(`(() => { ${helpers} return parsed('deposit').textContent; })()`);
      check(mode, 'an amount with a problem shows no parsed text', refusedParsed === '', refusedParsed);

      // The person types 120.5 and selects the edit type with the keyboard.
      await clear('deposit');
      await type('120.5');
      await tab();
      const typed = await page(`(() => { ${helpers} return { part: focused()?.closest?.('[part]')?.getAttribute('part') ?? focused()?.type,
        problem: field('deposit').shadowRoot.querySelector('[part="problem"]').textContent }; })()`);
      await space();
      check(mode, 'Tab goes from a changed amount to its edit type', typed.problem === '' && typed.part === 'edit-type', typed);
      // The share and the boxes: Tab moves to each input, and Space selects "I do not know".
      await page(`(() => { ${helpers} input('club_share').focus(); return true; })()`);
      await type('25');
      await page(`(() => { ${helpers} input('boxes').focus(); return true; })()`);
      await type('3');
      await tab();
      await space();
      const boxes = await page(`(() => { ${helpers} const node = input('boxes');
        return { disabled: node.disabled, value: node.value, checked: field('boxes').shadowRoot.querySelector('[part="unknown"]').checked,
          fieldValue: field('boxes').value }; })()`);
      check(mode, 'Space on "I do not know" clears and disables the amount', boxes.disabled && boxes.value === '' && boxes.checked
        && JSON.stringify(boxes.fieldValue) === JSON.stringify(UNKNOWN), boxes);
      // The insurance: the arrow key moves from No to "I do not know". A typed field then asks for the edit type.
      await page(`(() => { ${helpers} field('insured').shadowRoot.querySelector('input:checked').focus(); return true; })()`);
      await down();
      const insured = await page(`(() => { ${helpers} return field('insured').value; })()`);
      check(mode, 'the arrow key selects the answer "I do not know"', JSON.stringify(insured) === JSON.stringify(UNKNOWN), insured);
      await page(`(() => { ${helpers} field('insured').shadowRoot.querySelector('[part="edit-type"] input').focus(); return true; })()`);
      await space();
      await page(`(() => { ${helpers} form.shadowRoot.querySelector('button[type="submit"]').click(); return true; })()`);
      const sent = await page(`(() => { ${helpers} return lastRequest(); })()`);
      const expected = {
        arguments: { deposit: MONEY('120.50'), club_share: { kind: 'percent', amount: '25.0' }, boxes: UNKNOWN, insured: UNKNOWN, room_id: 'R-2' },
        edits: [
          { field: 'deposit', type: 'judgment', old_value: MONEY('120.00'), new_value: MONEY('120.50') },
          { field: 'insured', type: 'judgment', old_value: false, new_value: UNKNOWN },
        ],
      };
      const edits = (sent.edits ?? []).map(({ field, type, old_value: old, new_value: next }) => ({ field, type, old_value: old, new_value: next }));
      check(mode, 'the request has the typed values and the typed edits', JSON.stringify(sent.arguments) === JSON.stringify(expected.arguments)
        && JSON.stringify(edits) === JSON.stringify(expected.edits), sent);
    }

    // The locale de-DE: the comma is the decimal mark, and the point is refused, because 1.000 can mean one thousand there.
    await session.send('Emulation.setEmulatedMedia', { features: modes.light }, sessionId);
    await open(session, sessionId, `${base}/${ROOM_PAGE}?locale=de-DE`, problems);
    await ready();
    const german = await page(`(() => { ${helpers}
      return { value: input('deposit').value, card: card.shadowRoot.querySelector('[part="value"]').textContent };
    })()`);
    check('de-DE', 'the amount and the card use the decimal mark of the locale', german.value === '120,00'
      && german.card.replace(' ', ' ') === '120,00 EUR', german);
    await clear('deposit');
    await type('1.000');
    await tab();
    const point = await page(`(() => { ${helpers} return field('deposit').shadowRoot.querySelector('[part="problem"]').textContent; })()`);
    check('de-DE', 'a point is refused where it is the group mark', point === 'Do not use a group mark. Use , for decimals.', point);
    const pointParsed = await page(`(() => { ${helpers} return parsed('deposit').textContent; })()`);
    check('de-DE', 'a refused point shows no parsed text', pointParsed === '', pointParsed);
    await clear('deposit');
    await type('1000');
    const thousand = await page(`(() => { ${helpers} return parsed('deposit').textContent; })()`);
    check('de-DE', 'the parsed view of 1000 is 1.000,00 EUR', thousand === '1.000,00 EUR', thousand);
    await clear('deposit');
    await type('1,5');
    const comma = await page(`(() => { ${helpers} return field('deposit').value; })()`);
    check('de-DE', '1,5 is the amount 1.50', JSON.stringify(comma) === JSON.stringify(MONEY('1.50')), comma);
  } catch (error) {
    steps.push({ page: ROOM_PAGE, step: 'typed fields', ok: false, detail: String(error?.stack ?? error) });
  }
  return steps;
}
