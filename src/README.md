# Kit source

- [Kit helpers](kit.md) in `kit.js` build fills, mount elements, send receipts and export JSON Schema.
- `tokens/tokens.json`: the design tokens. Each token has a light value and a dark value. `tools/tokens.py --write` writes `tokens/tokens.css` from it.
- `render/validate.js`: the browser validator of a fill and of a contract. It gives the same errors as `tools/catalog.py` for each case in `conformance/v1/catalog/fills.json` and `conformance/v1/catalog/contracts.json`.
- `render/rich-text-value.js` checks nested rich text values for the editor, the action path and the offline queue. It also checks heading order, inline limits and link policy for the rich text display.
- `render/dom.js`: the only way the kit makes DOM nodes. Data goes only into text nodes and into a short list of attributes.
- `locale.js`: the locale and the kit texts. `locale/texts.json` has the key and the English text of each kit text. [docs/contracts/locale.md](../docs/contracts/locale.md) gives the rules.
- `styles/page.css`: the default page style. It uses only the tokens. [docs/guides/theme.md](../docs/guides/theme.md#the-default-page-style) gives its rules.
- `render/catalog.js`: the contracts that the kit knows, in the full form.
- `render/resolve.js`: the resolver of the short form of a contract. It gives the same full form as `tools/catalog.py` for each case in `conformance/v1/catalog/short.json`.
- `render/registry.js`: the registration call for an application contract and its element. [catalog/README.md](../catalog/README.md#application-contracts) gives the rules.
- `render/bind.js`: the values that the page bound in code. It checks a binding, the bound fields of a region and each `{ "bind": "<name>" }` of a fill, and it gives the fill that the kit shows. [docs/guides/adaptive.md](../docs/guides/adaptive.md#bind-a-checked-value) gives the rules.
- `render/brief.js`: the text of `brief` in `kit.js`, which tells a model how to fill the selected components. [docs/guides/operations/brief-a-model.md](../docs/guides/operations/brief-a-model.md) gives its use.
- `render/locator.js`: the check of a citation and of its locator. The card provenance and a bound value use the same check.
- `render/source.js`: the data source engine. A page binds a source in code with `bindSource`. The engine checks the view value of a fill and applies the view to the resolved rows. [docs/guides/adaptive.md](../docs/guides/adaptive.md#bind-a-data-source) gives the rules.
- `session.js`: the session of a page part. `bindSession` binds a session value, and a change or a sign-out discards the late results of the old session. [docs/contracts/session.md](../docs/contracts/session.md) gives the rules.
- `replay/record.js`: the replay record. `captureReplay` makes it and `validateReplay` checks it. `replay/show.js` shows a record read-only. [docs/contracts/replay.md](../docs/contracts/replay.md) gives the rules. `version.js` has the release of the kit for the record.
- `render/follow-up-view.js`: the follow-up button of a row of `mu-table` and `mu-data-grid`, and of a `mu-card`. It finds the binding above the element, and only a press of the person sends the event.
- `render/freshness.js`: the freshness state of a saved result: the check of a record, the hold of a blocked action and the entries of a replay. It loads with no DOM. [docs/contracts/freshness.md](../docs/contracts/freshness.md) gives the rules.
- `render/freshness-view.js`: the line of a freshness state, and the line of a region or an area of a surface.
- `render/source-view.js`: the view of a bound source in `mu-table`, `mu-data-grid`, `mu-chart` and `mu-card-grid`. It finds the source above the element, and it makes the sort, filter and page controls.
- `primitives/`: the custom elements `mu-text`, `mu-button`, `mu-stack` and `mu-grid`. `primitives/fields.js` has the input fields `mu-field`, `mu-long-text-field`, `mu-number-field`, `mu-date-field` and `mu-choice-field`.
- `components/`: the custom elements `mu-card`, `mu-action-button`, `mu-editable-form`, `mu-form-card`, `mu-card-grid`, `mu-citation`, `mu-excerpt`, `mu-diff`, `mu-source-status` and `mu-action-queue`.
- `envelope/envelope.js`: the message envelope and the reader of an AG-UI 1.0 stream. [docs/contracts/envelope.md](../docs/contracts/envelope.md) gives the rules. A component part goes to `render/validate.js`.
- `thread/index.js`: the custom element `mu-thread`. It reads AG-UI 1.0 events through `envelope/` and shows each message with its actor. [thread/README.md](thread/README.md) is its contract.
- `offline/source.js`: the kit side of the offline data source interface. It checks each request and each result of a source. [docs/contracts/data-source.md](../docs/contracts/data-source.md) gives the rules.
- `offline/queue.js`: the offline queue of pending actions. It keeps each action on the device, shows it as pending and sends the queue in order after the device reconnects. `offline/worker.js` is the service worker part: it keeps the files that the application lists, so a page loads offline. [docs/contracts/offline-queue.md](../docs/contracts/offline-queue.md) gives the rules.
- `actions/action.js`: the action path. A request stays pending until a receipt of the action comes back. An action has one key for all its tries, and a pending action with no receipt offers a retry and a cancel.

## Use

1. Load `tokens/tokens.css` in the page.
2. Import `define` from `components/index.js` and call it. It also defines the primitives.
3. Use `mount` from [kit.js](kit.md), for example `mount('button', { label: 'Renew' }, { parent: document.body })`.

If the fill has an error, the element shows a refusal as text and keeps no data. A button sends a `mu-press` event. A field sends a `mu-edit` event. Neither sends an action.

The guides give the full steps, with code that a check runs:

- [Contracts](../docs/guides/contracts.md)
- [Include the kit in a page](../docs/guides/one-file.md)
- [Assemble a page](../docs/guides/assemble.md)
- [Theme the kit](../docs/guides/theme.md)
- [For coding agents](../docs/guides/agents.md)
- [Adaptive screens](../docs/guides/adaptive.md)
- [Design](../docs/guides/design.md)

## Checks

`make check` runs the checks. `tools/browser_check.mjs` starts headless Chrome and runs each check page in `tests/browser/` in four media modes: light, dark, forced colors and reduced motion. It also reads the accessibility tree and sends real key events. CI uses Chrome for Testing 157.0.8103.50. The CI step checks the SHA-256 of the archive and the version before the check runs. An AppArmor profile for that binary only lets the Chrome sandbox run on Ubuntu 24.04.
