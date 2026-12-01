# 0010: A setting that requires the actor check

Status: accepted, 2026-11-30. Issue: mohanraj00/mugham#234.

The owner accepted option A on 2026-11-30.

## Context

The application sets the actor of each message. The reader checks only the shape of the actor that an envelope or a stream event states. Page code can give the reader a hook, `actorFor`, that returns the trusted actor of a message. If the hook is `undefined` or `null`, the reader uses the stated actor.

Thus a page that sets no hook shows a stream event with the actor `{ "type": "human", "id": "person-1" }` as a message of a person, also if an agent wrote the event. `SECURITY.md` and the guides tell the application to set the actor from trusted context. This is a duty of the application. But the default fails open on principle 3: "The kit never shows the content of an agent as the content of a person." The kit gives no signal when a thread runs with no actor check. The security review of the release candidate found this (#207).

The envelope contract is stable from release 1.0.0. The [compatibility statement](../COMPATIBILITY.md) permits a new refusal rule only in a major release or as a security fix. A page that gets its actors from an authenticated transport and sets no hook is correct, and a new default refusal stops that page.

## Options

### Option A: an opt-in setting that requires the check

- The reader gets the option `requireActor`. The thread gets the property `requireActor`.
- With the setting on and no hook, the reader refuses each message with the text `Actor check failed.`
- Advantages: the application can make a missing hook fail closed. The default does not change, so the change is compatible in 1.x. The refusal is the same refusal that a failed hook gives, so the thread needs no new display.
- Disadvantages: the application must turn the setting on. A page that does not know the setting gets no signal.

### Option B: one console warning

- The thread writes one warning to the console when it reads an event with no hook.
- Advantages: each page gets a signal with no change of its code.
- Disadvantages: a warning refuses nothing. A page with an authenticated transport gets a warning that is not true for it. The kit has no other console output, and a test cannot see a warning that a person does not read.

### Option C: refuse each message with no hook by default

- Advantages: the default fails closed.
- Disadvantages: each page with no hook shows only refusals after the update. This needs a major release, or a security fix that stops correct pages.

## Decision

Implement option A.

- `readEnvelope(value, catalog, { actorFor, requireActor })` and `reader.push(event, { actorFor, requireActor })` read the setting. The thread has the property `requireActor` and gives it to its reader with `actorFor`. Page code sets the property in the same way as `actorFor`.
- The setting is off if its value is `false`, `undefined` or `null`. Each other value turns the setting on. Thus a value of a wrong type fails closed.
- With the setting on and a hook that is `undefined` or `null`, each actor check fails. A message that starts gets a refused envelope with the error `Actor check failed.` A later event of an open message changes nothing and adds an error to the stream, as for a failed hook.
- With the setting on and a hook, the rules of the hook do not change.
- A refused envelope, for example from the history, needs no actor check. It stays refused and keeps its errors.
- With the setting off, the reader works as in release 1.0.0.

The setting `requireActor` becomes a stable item of the envelope group, next to the hook `actorFor`.

`readStream` gets no option. It takes no hook in release 1.0.0. A page that needs the check for a list of events uses `createReader` and `push`.

The conformance set gets no case in this change. The setting is an input of the reader call, and a case has only the data of the envelope. Each case also names the release that added it, and that release cannot be later than the release of the set. The preparation of the next minor release adds the case, when the manifest of the set names that release: an `envelope` case with an `options` key that holds `requireActor: true`, and the refused envelope as its result. The runner and the driver then give the options to the reader. The kit tests and the browser check hold the rule until then.

Review: a later major release can make option C the default. This record leaves that choice open.

## Checks

Write these expected results before the implementation runs:

| Input | Expected result |
|---|---|
| A valid envelope, no setting, no hook | The envelope, as in release 1.0.0 |
| A valid envelope, `requireActor: false`, no hook | The envelope |
| A valid envelope, `requireActor: true`, no hook | A refused envelope with `Actor check failed.` and its ids |
| A valid envelope, `requireActor: true`, a hook that gives the same actor | The envelope |
| A valid envelope, `requireActor: true`, a hook that gives a different actor | A refused envelope with `Actor check failed.` |
| A valid envelope, `requireActor: 'no'`, no hook | A refused envelope with `Actor check failed.` |
| A refused envelope from the history, `requireActor: true`, no hook | The refused envelope with its own errors |
| A text start and a snapshot in a stream, `requireActor: true`, no hook | Two refused messages. The later text events are ignored |
| A text message that is open, then `requireActor: true`, no hook | The content event and the end event change nothing. Each adds a stream error |
| A thread with `requireActor = true` and no hook | Each message shows as refused, with no actor name and no content |
| A thread with `requireActor = true` and a hook that gives the stated actor | The message shows |
