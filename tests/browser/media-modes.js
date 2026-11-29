// The fixture element of tests/browser/media-modes.mjs. Each part has one planned defect, and "good" parts have none.
// window.muWanted gives the text that the check must find for each defect.
const sheet = new CSSStyleSheet();
sheet.replaceSync(`
  :host { display: block; padding: 8px; }
  button { min-height: 32px; border: 1px solid #555; background: #fff; color: #111; }
  button:focus-visible { outline: 2px solid #1a5fb4; outline-offset: 2px; }
  [part="flat"] { border: 0; background: #1a5fb4; color: #fff; }
  [part="shadow-ring"]:focus-visible { outline: none; box-shadow: 0 0 0 3px #1a5fb4; }
  [part="fill"], [part="good-fill"] { display: block; width: 40px; height: 8px; background: #2e7d32; }
  [part="tab"] { border: 1px solid #555; }
  [part="tab"][aria-selected="true"] { background: #1a5fb4; color: #fff; }
  [part="good-tab"][aria-selected="true"] { border-width: 3px; }
  [part="framed"] { display: block; border: 2px solid #555; padding: 4px; }
  [part="slide"] { transition: transform 300ms ease; }
  @media (forced-colors: active) {
    [part="framed"] { border: 0; }
    [part="gone"] { display: none; }
    [part="blend-ring"]:focus-visible { outline-color: Canvas; }
    [part="good-fill"] { background: CanvasText; forced-color-adjust: none; }
  }
`);

class MediaFixture extends HTMLElement {
  connectedCallback() {
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    const add = (tag, attributes, text = '') => {
      const node = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      node.textContent = text;
      root.append(node);
      return node;
    };
    add('button', { type: 'button', part: 'good' }, 'Good button');
    add('button', { type: 'button', part: 'flat' }, 'Flat button');
    add('button', { type: 'button', part: 'shadow-ring' }, 'Shadow ring');
    add('span', { part: 'fill' });
    add('span', { part: 'good-fill' });
    const tabs = add('div', { role: 'tablist', 'aria-label': 'Fixture tabs' });
    for (const [part, selected] of [['tab', 'true'], ['tab', 'false'], ['good-tab', 'true'], ['good-tab', 'false']]) {
      const tab = document.createElement('button');
      Object.entries({ type: 'button', part, role: 'tab', 'aria-selected': selected }).forEach(([name, value]) => tab.setAttribute(name, value));
      tab.textContent = `${part} ${selected}`;
      tabs.append(tab);
    }
    add('span', { part: 'framed' }, 'Framed text');
    add('span', { part: 'gone' }, 'Gone text');
    add('button', { type: 'button', part: 'blend-ring' }, 'Blend ring');
    add('button', { type: 'button', part: 'slide' }, 'Slide');
  }
}
customElements.define('mu-media-fixture', MediaFixture);
window.muWanted = {
  forced: ['[part="flat"]: the control has no visible edge', '[part="shadow-ring"] "Shadow ring": no visible focus ring',
    '[part="fill"]: the mark is not visible', '[part="tab"][role="tab"]: aria-selected looks the same',
    '[part="framed"]: the top, right, bottom, left border is not visible', '[part="gone"]: the element is not visible',
    '[part="blend-ring"] "Blend ring": the focus ring has the color of its background'],
  motion: ['[part="slide"]: motion of 0.3 s'],
};
window.muFixtureReady = true;
