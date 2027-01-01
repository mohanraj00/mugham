# Freshness state, version 1

An application can save a result and show it again later. In the meantime, an input or a source can change. The page can then give the result a freshness state. The kit shows the state as text, and it does not send the actions that the page does not permit on that result. This contract is the interface between the page and the kit. It starts in release 1.5.0.

The kit side is `src/render/freshness.js`. The tests are `tests/freshness.test.mjs` and `tests/browser/freshness.js`.

The kit does not find a change. The application or its store finds it, and the page gives the state.

## The record

The page gives a record, or `null` for no statement. No statement is the default. A view with no statement works as before.

| Key | Value |
|---|---|
| `state` | Required. `current`, `needs_check` or `replaced`. |
| `stated` | Required. The date of the statement, as `YYYY-MM-DD`. It must be a date of the calendar. |
| `reason` | Required for `needs_check` and `replaced`, optional for `current`. A text of 1 to 200 characters. |
| `replacement` | Optional, only with `replaced`. The new result: an object with `label`, `locator` or the two. `label` is a text of 1 to 80 characters. `locator` is an `https:` address with no user name, with the rules of a citation locator. |
| `blocked` | Optional, only with `needs_check` and `replaced`. A list of 1 to 40 tool names, each as the `tool` of an action binding. The kit does not send an action with one of these tools. |

A record has no other key. The kit keeps a frozen copy of the record. A later change of the object of the page changes nothing.

## Only the page sets the state

The page sets the state in code. A fill, a model and a stream cannot set it or remove it:

- No contract has a freshness field. A fill with a `freshness` key in `data` or in `slots` fails the check of its contract, as each other unknown key.
- The thread reads no freshness state from an envelope or from a stream event. A key `freshness` in an envelope, or in `metadata.mugham`, changes nothing.
- A new fill or a new snapshot keeps the state. Only the page changes it.

| View | The page sets the state with |
|---|---|
| A message of a thread | `thread.freshness(messageId, record)` |
| A card | `card.freshness = record` |
| A citation | `citation.freshness = record` |
| A compose area or an arrange region of a surface | `surface.freshness(name, record)` |

`thread.freshness(messageId, record)` also accepts the id of a message that is not in the thread yet. The state applies when the message comes. Each setter takes `null` to remove the state. `surface.freshness` needs the components of the kit: call `define()` first, or the method throws a `TypeError` and changes nothing.

## The rule for a record that is not valid

A record that breaks a rule of "The record" is not valid, for example a record with an unknown state. Then the setter throws a `TypeError` with the path of the first error, for example `freshness.state: must be current, needs_check or replaced`. The view does not keep its earlier state. It shows the state `unknown`:

- The text is `Not known if current: The page gave a state that this kit does not know.`
- The kit does not send any action of the view, because the list of blocked tools is not known.

Thus the kit never shows a result as current when the page gave a state that the kit cannot read.

## What shows

| State | Text |
|---|---|
| `current` | `Current`, then the reason if the record has one. |
| `needs_check` | `Needs a check: <reason>` |
| `replaced` | `Replaced: <reason>`, then `New result: <label>` and an `Open` button if the record has a locator. |
| `unknown` | `Not known if current: The page gave a state that this kit does not know.` |

Each state also gives `Stated <date>`. Each value shows as text. The locator opens only after a person clicks the button, with the `mu-open` event of a citation.

- **A message.** The line shows under the header of the message, in the part `freshness`. The name of the article ends with the state text, for example `Message from Desk agent, Agent, Needs a check`.
- **A card.** The line shows under the title, in the part `freshness`. A collapsed card also shows it. The name of the card ends with the state text. A card that is not on the page also gets the line.
- **A citation.** The line shows in the citation, in the part `freshness`. The old locator stays visible. The new locator shows as `New locator: <address>` with its own `Open` button.
- **A session change.** A change or an end of the session of a card, a citation or an area removes its state, because the statement of the page is about a result of the old session.
- **An area or a region.** The kit owns the content of the area element, so the line goes just before the area element, in a `div` with `data-mu-freshness` and its own shadow root. The line is in the part `freshness`. The page owns the name of the area, so the kit puts the state text at the start of `aria-description` of the area. A session change removes the state.

A message, a card, a citation and an area with the state `needs_check`, `replaced` or `unknown` have `data-freshness` with the state. The message, the card and the citation have a dashed edge. The line of an area has a dashed edge, and the page can style `[data-freshness]` of the area. The text stays at full contrast.

A part that the person opens alone also shows the state. A `mu-dialog` or a `mu-drawer` that opens in a view with a state shows the line at the start of its body.

## Actions

For a view with the state `needs_check` or `replaced`, the kit does not send a new action of an element in the view if the tool of its binding is in `blocked`. This applies to an `action-button`, an `editable-form`, a `form-card`, a `data-grid` and an `upload`. For the state `unknown`, this applies to each action of the view. The control shows as not active. The status of the element shows `Not permitted: <reason>`. A `data-grid` keeps the changed cells and sends them after the page removes the hold. A view inside a different view has the states of the two, so a tool that one of them blocks is blocked.

This is a guard of the page, not an access control. The service must still refuse an action on a result that is not current.

The state applies only to a new action. A pending action, a confirm step that shows and the exits of a pending action do not change. The kit cannot know if a result changed on the server after an action came into the offline queue, so this rule does not apply to a queued action. The send function of the page must check a queued action again before it sends it. The [queue contract](offline-queue.md#a-result-that-changed) gives the steps and the states.

## Replay

A record of a replay keeps the state of each view that has one, in the key `freshness`: a list of `{ at, state, stated, reason, replacement }`. `at` is `content` for the view of the content, or the path of a card or a citation. The list has no `blocked` key, because a replay sends no action. A replay shows each state as the page showed it. If the replay shows a card or a citation as text, the line of its state shows before the text. A kit of release 1.4.0 or earlier refuses a record with this key, so it never shows a result as current that was not current.

## Compatibility

The record, the states, the texts and the setters are stable from release 1.5.0, as the [compatibility statement](../COMPATIBILITY.md) says. A later minor release can add a key to the record only if a kit with no knowledge of the key cannot show a result as current that was not current.
