# Upgrade guide

This guide has seven parts. The first part is for a consumer that uses release 1.4.0. The second part is for a consumer that uses release 1.3.0. The third part is for a consumer that uses release 1.2.1. The fourth part is for a consumer that uses release 1.2.0. The fifth part is for a consumer that uses release 1.1.0. The sixth part is for an application, an adapter or a service dashboard that uses release 1.0.0. The seventh part is for a consumer that uses release 0.9.0. Do the parts from your release up. For example, from release 1.2.0, do the fourth part, then the third part, then the second part, then the first part. The [compatibility statement](COMPATIBILITY.md) tells which items are stable.

## Upgrade from release 1.5.0 to the next release

The next release is not ready. This section gives the steps that are known now.

### 1. Send the revision of a value with its edit (optional)

Give `revisions` in the action binding of a form, a form card or a data grid. The request of an edit then has the token in `base_revision` or in `base_revisions`. Change the API first, so that it accepts the new keys and compares the token with its current value. After each good receipt, give a new binding with the new tokens. If a model makes the fill, compare each value with the value of your API before you give its token. [Revision tokens](../catalog/README.md#revision-tokens) gives the rules.

Do not go back to release 1.5.0 while an action with a token waits in the offline queue, because release 1.5.0 does not read its record.

### 2. Give new values to a mounted form (optional)

If your page gives a new fill for each changed value, a person loses the started edits. Call `element.update(values, sequence)` of the form, the form card or the data grid in place of the new fill, with a sequence number that increases. Show each error of the returned list to your developers, because an update with an error changes nothing. [Updates of a mounted form](../catalog/README.md#updates-of-a-mounted-form) gives the rules. For a bound value, call `updateValues(values, sequence)` of the surface.

### 3. Record the type of an edit in a data grid (optional)

Give `typed` and `editor` in the action binding of a data grid. Each request then has the list `edits`. Change the API first, so that it accepts an edit with the key `row`. [Typed edits](../src/components/data-grid.md#typed-edits) gives the rules.

### 4. Show where a value comes from (optional)

Call `declareSourceKinds` one time before the first binding, and give `sources` in the action binding. Give a kind only for a value that your page knows. [Source kinds](../catalog/README.md#source-kinds) gives the rules. A page that gives no kind needs no change.

### 5. Bind the values of a form in a page with a model (optional)

If a model makes the fill of a form, give each checked value in `values`, and give `bound` for its field type. The fill then names the value and cannot write it. For a number, a boolean, a pair or a list, give the typed value in `data`. Change the API first, so that it accepts the key `binding` in a typed edit. [Bind the value of a form field](guides/adaptive.md#bind-the-value-of-a-form-field) gives an example.

Do not go back to release 1.5.0 while an action with `binding` waits in the offline queue, because release 1.5.0 does not read its record.

### 6. Check your declaration before the run (optional)

If your build tool knows which values go to which fields, read `catalog/release/manifest.json` of the release. Compare the type and the limits of each value with it. Put `digest.value` into your declaration, and compare it with `catalogDigest()` at the start of the page. [The catalog manifest](contracts/catalog-manifest.md) gives the steps and the limits of the check. Pin a new digest with each release of the kit.

### 7. Check the list of files of your service worker

If your service worker lists the kit files, add `src/actions/binding-keys.json`, `src/render/bound-view.js`, `src/render/digest.js`, `src/offline/update.js`, `src/components/disclosure-card.js`, `src/source-kinds.js`, `src/update-order.js` and `src/components/mounted-update.js`.

## Upgrade from release 1.4.0 to release 1.5.0

Release 1.5.0 is a minor release. It removes no stable item of release 1.4.0, and it changes no stable shape. A page that uses the kit as the docs say needs no change. The steps below tell what to check. Each step says if it is necessary.

### 1. Check the list of files of your service worker

If your service worker has its own list of kit files, add the new files that your modules import: `src/components/comparison.js`, `src/components/step-list.js`, `src/render/freshness.js` and `src/render/freshness-view.js`. Also change `version` in `mughamOffline.serve`, so that the new worker fills a new cache. If you use the one-file kit or have no such list, change only `version`.

### 2. Look for typed actions that wait in the offline queue

This step is necessary only if your page uses the offline queue and a typed field. Release 1.4.0 kept a request with a typed value as stalled and did not send it. After the upgrade, the queue sends such a request when the person or the queue tries it again. Thus make sure that your service still accepts an old request, or set `maxAge` in the queue. The key of a request does not change, so your service can find a request that it did before.

### 3. Check the limits of your service

This step is necessary only if you use the larger limits. A label can have 200 characters, a choice and a text in a list of a request 160, and an explanation 600. Make sure that your service accepts a value of that length. A kit of release 1.4.0 refuses such a fill, so give each page of your origin release 1.5.0 at the same time.

### 4. Make a long form shorter (optional)

Set `compact` to `true` in an editable form. Two to four short choices then show side by side. Put the text that helps the person into `explanation`, and not into the label ([compact questions](../catalog/README.md#compact-questions)).

### 5. Ask one question at a time in a thread (optional)

Set `question` to `true` in an editable form with one field. Use the same field name as in your form, and put the revision of the saved answer into the fixed arguments of the binding. If your application reads an answer from a written message, give it with `thread.propose`. The person must confirm it ([one question](../catalog/README.md#one-question)).

### 6. Show a table in a narrow space (optional)

Set `narrow` to `rows` in a table. In a space below 32rem, each row then shows as column names and values.

### 7. Run the conformance set

The manifest names release `1.5.0`. Update the kit and the conformance set together. The new cases have `since` `1.5.0`. To run only the cases of release 1.4.0 and the earlier releases, give `--since 1.4.0`.


## Upgrade from release 1.3.0 to release 1.4.0

Release 1.4.0 is a minor release. It removes no stable item of release 1.3.0, and it changes no stable shape. A page that uses the kit as the docs say needs no change. The steps below tell what to check. Each step says if it is necessary.

### 1. Check the list of files of your service worker

If your service worker has its own list of kit files, add the new files that your modules import: `src/offline/typed-value.js`, `src/primitives/amount.js`, `src/primitives/field-group.js` and `src/primitives/typed-fields.js`. Also change `version` in `mughamOffline.serve`, so that the new worker fills a new cache. If you use the one-file kit or have no such list, change only `version`.

### 2. Do not go back to release 1.3.0 with typed actions in the queue

This step is necessary only if your page uses the offline queue and a typed field or a repeated group. The queue keeps an action with a typed value as a version 2 record. A kit of release 1.3.0 does not read version 2. It shows the record as unreadable and does not send it. Thus give each page of your origin release 1.4.0 at the same time. If you must go back to release 1.3.0, first let the queue send each waiting action.

### 3. Ask for an amount or a yes or no answer (optional)

Add a `quantity-field` or a `yes-no-field` to an editable form. Give the kind, the currency or the unit and the decimals of each amount in the binding key `quantities`. To permit the answer "I do not know", give its text in the binding key `unknown`. Change your service so that it reads the typed values of the [catalog rules](../catalog/README.md#typed-values). An amount is a decimal text, not a number. Keep "not answered", "I do not know", `false` and `"0"` as four different values.

### 4. Ask for a list of items (optional)

Add a `field-group` to an editable form, and declare it in the binding key `groups` with its item label, its limits and its fields. Change your service so that it reads the group value and the edits of each item, with the keys `item`, `member` and `op` ([repeated groups](../catalog/README.md#repeated-groups)). An item keeps its ID when the person changes it or another item.

### 5. Check the look of a quantity field (optional)

A quantity field shows the amount as the kit reads it, below the input, in the part `parsed`. If your theme styles the parts of a field, check this part. The [theme guide](guides/theme.md) lists it.

### 6. Run the conformance set

The manifest names release `1.4.0`. Update the kit and the conformance set together. The new cases have `since` `1.4.0`. To run only the cases of release 1.3.0 and the earlier releases, give `--since 1.3.0`. A kit of release 1.3.0 fails 17 of the new cases, because it does not read version 2. With `--since 1.3.0`, it passes.

For a second validator, add record version 2 to the kind `record`: the typed values in `arguments`, in `old_value` and in `new_value`, and the edits of a repeated group. If your validator does not have it, give `--since 1.3.0`.

## Upgrade from release 1.2.1 to release 1.3.0

Release 1.3.0 is a minor release. It removes no stable item of release 1.2.1, and it changes no stable shape. A page that uses the kit as the docs say needs no change. The steps below tell what to check. Each step says if it is necessary.

### 1. Check the list of files of your service worker

If your service worker has its own list of kit files, add the new files that your modules import. For example, the kit texts are in `src/locale.js` and `src/locale/texts.json`. Read the list of requests of your page, or take the list from the example worker. Also change `version` in `mughamOffline.serve`, so that the new worker fills a new cache and the active worker keeps its own cache. If you do not have such a list, no step is necessary.

### 2. Change your own Compose cases

This step is necessary only if you wrote composition cases at the Compose level for release 1.2.1. Change each one to the new format of [cases/README.md](../cases/README.md), and add `{ "check": "kit-compose" }` to its `checks`. The runner stops with the exit code 2 for a Compose case with no such check.

### 3. Include the kit with one file (optional)

Copy the stylesheet link and the import map from the [include guide](guides/one-file.md). Put the map before the first module script, and import from `mugham`. Use the CDN include only with Chrome or Edge 127, Firefox 138, Safari 18 or a later version, because an earlier version does not check the module. For the earlier versions, serve a verified copy of the two files from the origin of the page, or put the kit inline. `define` of the components has the name `defineComponents`, `define` of the thread has the name `defineThread`, and `read` of the offline source has the name `readOfflineSource`. Serve the offline service worker from the origin of the page.

### 4. Use the error codes (optional)

1. Use `checkFill(value)` where your application counts or handles fill errors by type. Use the `message` of each error for display.
2. To ask a model to correct a fill, pass the errors to `correction(errors, { maxErrors: 5 })`.

### 5. Bind checked values (optional, experimental)

1. Add `values` to the surface declaration. Give each value a `label` and a `meaning`. If two values have the same meaning, set `subject` on each.
2. Add `bound` to the region or the area, for example `{ "fact.value": ["fee-due"] }`. A `fact` of the catalog takes a binding only with this key, because its contract gives no meanings. The field then also refuses text that a model writes.
3. Give the same `values` and `bound` to `toolSchema` or `brief`, so that the model knows the bindings.

### 6. Let a model compose an area (optional, experimental)

1. Add `data-mu-region` to the element of the area and put the fallback view in it. Add `data-mu-fixed` to each element that no tree can change.
2. Declare the area in `compose`, the fixed regions in `fixed` and the permitted columns in `sources`. Bind each source and each follow-up at or above the area before the first tree.
3. Give each tree to `surface.compose`. If the result has `late-result`, discard the tree. If it has `page-state`, the same tree can be valid later. For the other codes, use `correction`.

[Compose an area](guides/operations/compose-an-area.md) gives an example.

### 7. Group rows and open a row (optional)

Use the contract version `1.2.0` in a bound `table` or `data-grid` fill. To group rows at the start, set `source.view.group` to `{ "column": "status" }`. To open one row, bind a key column and set `source.view.expand` to `{ "key": "L-7" }`. Include the columns that the person can read in `source.columns`, because the details of a row show only these columns.

The view groups the rows before it makes the pages. The rows of a closed group do not count toward the page size. A row opens only on the page that shows it. To open a row at the start, select its page in `source.view.page` and leave its group open.

### 8. Bind a session (optional, experimental)

If more than one person or workspace uses the same page, read the [session contract](contracts/session.md) before you bind a session.

1. Bind the session on the root of the page before you show data of a person: `bindSession(root, { value, read })`.
2. Give `{ session: value }` to each `thread.push`, `surface.arrange` and `surface.compose` call, with the value of the call that started the result.
3. Call `session.change(next)` on a switch and `session.end()` at a sign-out. After a sign-out, `read` must give `null`.
4. After a change, connect the queue of the new principal, bind each source with `rows` again, call `surface` again and fill again the elements that the page filled.
5. Do not keep a draft of a person only in a kit field, because a change removes the typed text. Put a thread and the components that send follow-ups to it below the same session.
6. Send the page with `Cache-Control: no-store`, or change the session on `pageshow` with `persisted`.
7. For several tabs, take a Web Locks lock. In the lock, write the shared record, then call `session.change(next)` for a switch or `session.end()` for a sign-out. In each other tab, make the same call on the `storage` event of the record. `session.change(null)` gives an error and does not end the session.

### 9. Keep and show a replay (optional, experimental)

Read the [replay contract](contracts/replay.md).

1. After the first page of each source is open, call `captureReplay(target, { versions, theme })`. For a message of a thread, the message must be final. Call `captureReplay(thread, { messageId, versions, theme })`.
2. If `errors` is empty, keep `record` in a store that a model or another person cannot change. Keep a digest of its JSON text apart from the record.
3. Before a replay, check the access of the person and compare the digest.
4. Define the kit elements, then call `showReplay(parent, record, { theme })`. Import it from `mugham` if the page uses the one-file kit, or from `src/replay/show.js` if the page uses the separate modules. Do not use the two on one page, because each copy of the kit has its own sessions. With a session bound above `parent`, also give `session`, with the value from the start of the request.
5. Name a registered component in `components` only if its code reads no page data and calls no service.

### 10. Show the kit in the language of the page (optional, experimental)

Call `setLocale(locale, { texts, timeZone })` before `define`. `kitTexts()` gives the English table, and the [kit texts](contracts/texts.md) list the keys. With a locale, a number and a date show in the form of the locale. [Set a locale](guides/operations/set-a-locale.md) gives an example.

### 11. Run the conformance set

The manifest names release `1.3.0`. Update the kit and the conformance set together. The new cases have `since` `1.3.0`. To run only the cases of release 1.2.1 and the earlier releases, give `--since 1.2.1`.

For a second validator, do these steps:

1. In the kinds `contract` and `short`, check the contract keys `model_text`, `bind`, `format` and `currency`.
2. In the kinds `fill` and `arrange`, apply the rules of the bound fields.
3. Add the kind `compose`, which checks a compose tree with the same rules. If your validator does not have it, select its kinds with `--kind`.
4. To compare the error codes, add `errorCodes` to the answers and give `--codes`.

For a kit of release 1.2.1 or earlier, do not give `--codes`. The earlier cases also have expected codes, and such a kit gives only texts.

## Upgrade from release 1.2.0 to release 1.2.1

Release 1.2.1 is a patch release. It removes no item of release 1.2.0, and it changes no stable shape. It changes only the cited answer example `examples/apps/cited-answer/`. A page that uses the kit needs no change.

### 1. Use the host options of the cited answer example (optional)

The example service has new host options: `--snapshot`, `--answer`, `--route`, `--layer` and `--layer-header`. Each option is off by default. With no option, the service is the same as in release 1.2.0, so a host that does not use an option needs no change. "Host options" in the [example README](../examples/apps/cited-answer/README.md#host-options) gives each option.

If you use the options, do these steps:

1. Pin one commit of this repository, and keep each path of "The paths of the example" in the example README.
2. If you give an answer function with `--answer`, give a citation for each part. A part that does not pass the citation and excerpt contracts gives an `answer_error` refusal.
3. If you use the line route of `--route`, read `reply`, `snapshot` and `citations` of the reply.
4. If an auth proxy sets the scope of the user, give `--layer-header` with the name of the header. Then a request with no configured label in the header gets HTTP 403 and the reason `unknown_scope`.
5. Make the proxy remove that header from the request of the client before it sets its own header.

### 2. Run the conformance set

The manifest names release `1.2.1`. The release adds no case and changes no case.

## Upgrade from release 1.1.0 to release 1.2.0

Release 1.2.0 is a minor release. It removes no item of release 1.1.0, and it changes no stable shape. A page that uses the kit as the docs say needs no change. The steps below tell what to check. Each step says if it is necessary.

### 1. Show the producer of an answer (optional)

If your application gets answers from more than one producer, give each agent message a producer record. [The envelope contract](contracts/envelope.md#the-producer-record) gives the keys and the rules.

1. For a stream, put the record in `metadata.mugham.producer` of `TEXT_MESSAGE_START` or `ACTIVITY_SNAPSHOT`, next to the actor.
2. For the history, put the record in the `producer` field of the envelope.
3. Set the record only on a message of an agent. The kit refuses a message of a person or of the system with a record.
4. Keep each value at 80 characters or less. The kit refuses a message with a value that is not valid.
5. Get the values of the record from your application, not from the text of a model.

### 2. Check the code that reads envelopes

- `readEnvelope`, `thread.messages` and the `message` argument of `perform` can give an envelope with the key `producer`. If your code checks the keys of an envelope, accept it.
- `actorFor` gets the record in its copy of the message. No step is necessary.
- If your theme styles the parts of `mu-thread`, the part `producer` is new. It is a guardrail part. Do not hide it.

### 3. Let a model arrange a region (optional)

If a model must pick and order the components of a part of your page, declare a surface with `surface(root, { regions, actions, actor })`. [Arrange a region](guides/operations/arrange-a-region.md) gives the steps, and the [tree contract](contracts/tree.md) gives the rules. A page that does not call `surface` needs no change.

### 4. Bind a data source (optional)

A `table`, a `data-grid`, a `chart` or a `card-grid` can show the rows of a source that the page binds with `bindSource(root, name, spec)`. [Bind a data source](guides/adaptive.md#bind-a-data-source) gives the steps. A page that does not call `bindSource` needs no change.

1. Check the access of the person in the `fetch` of the spec, because each open of the source calls it.
2. Make the fetch settle when its signal aborts, for example with `fetch(url, { signal })`. A source has at most 4 fetch calls at the same time. A fetch that never settles holds its place, and later opens of the source wait.

### 5. Send a follow-up as intent and data (optional)

A `data-grid` row, a `table` row and a `card` can send a follow-up of the person, with `bindFollowUp(thread, id, { label, template })`. [Bind a follow-up action](guides/adaptive.md#bind-a-follow-up-action) gives the steps. A page that does not call `bindFollowUp` needs no change.

If you use follow-ups, do these steps:

1. Read `parts` of the message or of the `mu-follow-up-message` event, not `text`. `text` is for display only.
2. Send the template parts as the intent of the person.
3. Send each value part as quoted data in a separate field of the request, and tell the agent that a value is data. A row value can come from a model, a tool or a document.
4. Check the access of the person to the row before you send the message to the agent.

### 6. Use the design rules and the density field (optional)

The [composition rules](contracts/composition.md) have the codes `one-primary`, `heading-order`, `empty-section` and `grid-columns`. `surface.arrange` and `validateArrange` apply them to each arrange fill. To check a fill that you make in code, call `validateComposition(fill, { width })`. `validateFill` does not apply the rules, so no step is necessary for a page that does not arrange.

`stack` and `grid` have the optional field `density`, `compact` or `comfortable`. A fill with no `density` shows as before. A `stack` with the direction `row` and a `grid` now show one column below 30rem. If a test reads the layout of a narrow part, expect one column. The [design guide](guides/design.md) gives the token scales and the rules.

### 7. Name the start tab (optional)

A `tabs` fill can name its start tab in the optional field `selected`. The value must be the name of a tab. If no tab has this name, the kit refuses the fill with `data.selected: no tab has this name`. At the first fill, the page attribute `selected` comes before the start tab of the fill. After that, the selection of the person stays after a new fill, and only a new start tab of a fill replaces it. A fill with no `selected` works as before.

### 8. Check your own schemas for `oneOf`

The kit validator and `tools/catalog.py` now apply the other keywords of a schema that has `oneOf`, as JSON Schema does. Before, they read only the `oneOf` branches. No schema of release 1.1.0 has `oneOf` next to another keyword, so a fill of a kit contract gives the same result.

If you registered a contract or a schema of your own, do this check:

1. Find each schema that has `oneOf` next to other keywords, for example `required` or `properties`.
2. Validate your fills of that schema again. A fill can now fail a keyword that the validator did not read before.
3. Correct the fill or the schema.

### 9. Check the look of your page

The default token values changed: a smaller type scale, smaller corners, lighter shadows, a page width of 75rem and a compact body size of 13px. The token names do not change. The token values are provisional. If your page has screenshot tests, compare the screens again. If your theme sets token values, it keeps them.

Two theme packs are new: `src/styles/theme-slate.css` and `src/styles/theme-harbor.css`. To use one, link it after `tokens.css`. Link only one pack. [Theme packs](guides/theme.md) gives the steps. A page that links no pack needs no change.

### 10. Run the conformance set

The manifest names release `1.2.0`. The new cases have `since` `1.2.0`. A second validator that answers the kind `envelope` or `stream` must read the producer record. The new kind `arrange` checks an arrange fill against a surface declaration. A validator that does not have it can select its kinds with `--kind`. To run only the cases of release 1.1.0 and the earlier releases, give `--since 1.1.0`.

## Upgrade from release 1.0.0 to release 1.1.0

Release 1.1.0 is a minor release. It removes no item of release 1.0.0, and it changes no stable shape. A page that uses the kit as the docs say needs no change. The steps below tell what to check. Each step says if it is necessary.

### 1. Pin the release

1. Pin release 1.1.0 with its tag and its commit.
2. Get the two assets of the release: the kit archive `mugham.tar` and the conformance archive `mugham-conformance-1.1.0.tar`.
3. Compare the SHA-256 of each asset with its SHA-256 file.
4. Verify the origin of each asset. Release 1.1.0 has a build provenance attestation. Use `gh attestation verify`, or rebuild from the tag and compare the SHA-256 values. The README gives the steps.
5. If your service worker lists kit files for offline use, change its cache version. No kit file is new.

### 2. Require the actor check (optional)

The thread and `readEnvelope` have the new setting `requireActor`. It is off by default, so no step is necessary.

If your page gets the trusted actor from `actorFor`, set `thread.requireActor = true` before you give the thread events. Give `requireActor: true` to `readEnvelope` for the history. With the setting on and no `actorFor` hook, the kit refuses each message with `Actor check failed.` If your transport writes the actor from authenticated context and your page has no hook, do not set it. [Decision 0010](decisions/0010-require-actor.md) gives the reason.

### 3. Check the code that gives the actor, the envelope and the citation

- If your API uses the envelope for routing, authorization or audit, use the `message` argument of `perform`, not `thread.messages`. `perform` gets the envelope that the person saw.
- If a test reads the `locator` part of a citation slot, expect the parsed URL. A host that is not ASCII shows in its ASCII form.
- If your code counts the errors of a refused fill, expect 101 errors at most.
- If your page set `actorFor`, `bind`, `perform` or `bindCardAuthor` on `mu-thread` before `define()` ran, the value now stays. No step is necessary.

### 4. Check the service handler

1. If your transport uses `fetch` with `serviceHandler`, set `redirect: 'error'`. If you use a different transport, configure it to stop at a redirect. `serviceHandler` gives no receipt for a final URL outside the bound base.
2. Keep each receipt body at 4096 bytes of UTF-8 or less. The kit now stops the read at this limit.

### 5. Check the offline queue

- If your code calls `queue.perform` with its own `edits`, give each edit the six keys `field`, `type`, `old_value`, `new_value`, `actor` and `time`. Name an argument of the request in `field`, and give the value of that argument as `new_value`. A request with an edit that breaks the rules is refused with `The edits are not valid.` No step is necessary for a request that a form of the kit makes.
- A stored record with an edit that breaks the rules shows as unreadable after the upgrade, with the Dismiss exit. A record that a form of the kit made stays valid.
- A refusal that comes back through the queue now keeps the `service` and the `code` of its receipt. If your code reads the receipt of `queue.perform`, accept the optional keys `service` and `code`.
- The send function gets the key `queued` in its second argument. The queue has the new optional setting `maxAge`. With no `maxAge`, the queue has no age limit, and no step is necessary. To use the limit, give `maxAge` in milliseconds to `openQueue`. To let the service decide, send `queued` with the request. [The offline queue contract](contracts/offline-queue.md) gives the rules.
- The queue has the new optional setting `retention`. With no `retention`, the queue removes no record, and no step is necessary. On a shared device, give `retention` in milliseconds to `openQueue`. Select a time that is longer than the longest time that a person stays away, because the queue removes the pending action of a different person with no message. If you also use `maxAge`, `retention` must be more than `maxAge`.
- The record version stays `1`. A device needs no migration.

### 6. The conformance set and the build

- The conformance set has the manifest release `1.1.0`. It has one new case with `since` `1.1.0`. The `envelope` kind has the optional request key `options`. A second validator that answers the kind `envelope` must give the `options` to its reader. A validator that answers only the other kinds needs no change. Run the cases of release 1.0.0 only with `--since 1.0.0`.
- `tools/build.py` stops for a tracked file that is behind a symbolic link. The archive of a clean checkout does not change.

### 7. Run the conformance set

```sh
python3 -I conformance/run.py --kit mugham
```

### 8. Read the changelog

Read the entry `1.1.0` of the [changelog](../CHANGELOG.md). It lists each security fix under `Security`, with the steps for a consumer.

## Upgrade from release 0.9.0 to release 1.0.0

This guide is for an application, an adapter or a service dashboard that uses release 0.9.0. Release 1.0.0 is the first stable release. The [compatibility statement](COMPATIBILITY.md) tells which items are stable from this release.

If you use a release before 0.9.0, first do the upgrade steps of each later release up to 0.9.0. The first paragraph of each entry in the [changelog](../CHANGELOG.md) gives them. The entries `0.7.0`, `0.8.0` and `0.9.0` give the steps from 0.6.0 to 0.9.0.

Release 1.0.0 removes no item of release 0.9.0. One change needs work in most applications: the version of each fill.

### 1. Pin the release

1. Pin release 1.0.0 with its tag and its commit.
2. Get the two assets of the release: the kit archive `mugham.tar` and the conformance archive `mugham-conformance-1.0.0.tar`.
3. Compare the SHA-256 of each asset with its SHA-256 file.
4. If your service worker lists kit files for offline use, change its cache version. No kit file is new since 0.9.0.

### 2. Read the compatibility statement

Read the [compatibility statement](COMPATIBILITY.md) and its list of stable items. Use only stable items in code that must stay correct across minor releases. A provisional item can change in a minor release, and the changelog lists each change.

### 3. Change the version of each fill

Each catalog contract now has the version `1.0.0`. In release 0.9.0 it was `0.1.0`. A fill with the version `0.1.0` is refused for a catalog component.

1. Change the `version` of each fill of a catalog component from `0.1.0` to `1.0.0`. This applies to each fill that a model, a service or an adapter gives.
2. Change each nested fill also, for example each card of a card grid and each node of a rich text value.
3. If your application keeps fills, for example the messages of a thread history, change the stored fills or change each fill when you read it.
4. Code that makes fills with the `fill` helper or with a kit of `createKit` needs no change. The helper sets the version from the contract.
5. Give each agent a new tool schema from `toolSchema`. The schema gives the version `1.0.0`.

From release 1.0.0, this work is not necessary again for a minor release. A fill agrees with a contract of major version 1 or more if it has the same major version and a minor version that is not larger. [The schema guide](../catalog/schema/README.md#the-fill-version) gives the rule with examples.

### 4. Check the contracts of your application

The default version of a contract in the short form is now `1.0.0`. It was `0.1.0`.

- If a contract of your application states no version, its version is now `1.0.0`. Change its fills to `1.0.0`, as in step 3. The contract then uses the new match rule.
- To keep the version `0.1.0`, state `"version": "0.1.0"` in the contract. A contract of major version 0 keeps the exact match: the fill version must be equal to the contract version.
- A contract that states its version needs no change.

A contract, a part and a data field can now have the optional key `deprecated`. Use it when you replace an item of your own contract.

### 5. Check the API of your service

A rich text value in an action has the version of the rich text contracts in each node. An editor of release 1.0.0 sends the version `1.0.0`.

- If your API checks the version of a rich text value, accept `1.0.0`.
- Accept `0.1.0` also in an action that a device queued before the upgrade. The offline queue sends such an action with its stored values.

The request and the receipt of an action do not change.

### 6. Check the page styles

1. Run `python3 -B tools/theme_parts.py path/to/theme.css` on each style sheet. The check warns about a rule that can hide a guardrail part, about a deprecated part and about the old name of a renamed token.
2. Use only the declared parts and the exported parts in `::part()` rules. `conformance/v1/surface/parts.json` lists them. The [theme guide](guides/theme.md#declared-parts) gives the same list.
3. Set only the token names of `conformance/v1/surface/tokens.json`. The token names and the page attributes are stable. The token values are provisional.
4. Do not select an element inside a shadow root in a different way. The DOM inside a shadow root is provisional, apart from the declared parts.

### 7. Check the tests of your application

- The refusal sentence, the next step and the label `Technical details` do not change from 0.9.0. They are now stable, and a test can match them. `conformance/v1/surface/refusal.json` holds the texts.
- Match the path of a validator error, not the full text. The path is the text before the first colon and space, for example `data.title`. The words after the path can change in a minor release. [The schema guide](../catalog/schema/README.md#error-paths) gives the grammar.
- The error of a refused fill version has new words for a contract of major version 1 or more. Its path stays `version`.

### 8. The offline queue

- Version 1 records stay valid. A device needs no migration.
- Pending actions go out after the upgrade. A record with rich text of the contract version `0.1.0` stays valid in the queue.
- The queue options, the send function and the store methods do not change.

### 9. The data source

The data source does not change.

### 10. Run the conformance set

Run the conformance set of release 1.0.0 against the kit, and against each adapter and each second validator that you have. [The conformance guide](../conformance/README.md) gives the steps.

```sh
python3 -I conformance/run.py --kit mugham
```

### 11. Read the changelog

Read the entry `1.0.0` of the [changelog](../CHANGELOG.md). From release 1.0.0, each entry lists the deprecated items under `Deprecated` and the security fixes under `Security`.
