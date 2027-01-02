# Compatibility statement

This statement applies from release 1.0.0. It tells you which changes a patch release, a minor release and a major release can make. Before release 1.0.0, a 0.x release can change each item. The [changelog](../CHANGELOG.md) gives the upgrade steps of each 0.x release. The [upgrade guide](UPGRADE.md) gives the steps from release 0.9.0 to release 1.0.0, from release 1.0.0 to release 1.1.0, from release 1.1.0 to release 1.2.0, from release 1.2.0 to release 1.2.1, and from release 1.2.1 to release 1.3.0.

[Decision 0008](decisions/0008-stable-contract.md) gives the design, the reason for each item and the owner answers.

The kit does not decide. The application or the service decides. The stable contract gives only the shapes that the kit reads and shows, not the decisions of an API.

## Terms

- **Stable**: the item is in the list of [the stable surface](#the-stable-surface). The rules of [Releases](#releases) apply to each change of the item.
- **Provisional**: the item can change in a minor release. The changelog lists each change.
- **Consumer**: an application, an adapter, a service dashboard or a second validator that uses the kit or its contract files.

## Releases

The kit follows semantic versions from 1.0.0. An item that is not in the stable surface is provisional.

### A patch release

A patch release fixes a defect or a document. It adds no stable item.

### A minor release

A minor release can make these changes:

- Add a component, an optional data field, a field type, an optional contract key, a state name or a binding key.
- Add an envelope part type. An older kit shows it as a `fallback` part.
- Add an optional envelope field. An older kit ignores the field ([decision 0013](decisions/0013-producer-record.md)).
- Add a declared part to a contract.
- Add an exported part.
- Add a token name.
- Make a limit larger.
- Add a record version of the offline queue. The kit still reads each earlier record version of the same major version.
- Add a contract format number, while the kit still reads formats 2 and 3.
- Mark an item as deprecated.
- Change a provisional item.

### A major release

A major release is necessary for these changes:

- Remove a stable item, or give it a new name.
- Remove a declared part, or give it a new name.
- Change the `guardrail` value of a part, from `false` to `true` or from `true` to `false`.
- Remove an exported part of `mu-card-grid` (`card-title`, `card-status`, `card-toggle`, `card-tooltip`) or of a different element, give it a new name, or change its guardrail value.
- Add a required data field, or make an optional field required.
- Make a limit smaller, or remove a value from an `enum`.
- Add an actor type or an envelope state.
- Change a value of `catalog/schema/defaults.json`.
- Change the refusal sentence, the next step or the label `Technical details`.
- Add a rule that refuses a contract or a fill that was valid.
- Remove a token name, or give it a new name.
- Remove a page attribute or one of its values, or give it a new name.

### A security fix

A security fix can refuse an input that the kit accepted before. It can come in a patch release or a minor release. The changelog lists it under `Security`, with the steps for a consumer.

## Next release

- **The revision token.** The binding key `revisions` is new for `editable-form`, `form-card` and `data-grid`. With it, an edit can have the key `base_revision`, and a request can have the map `base_revisions`. Compatible: a minor release can add a binding key, and a binding with no token gives the same request as in release 1.5.0. The offline queue keeps a request with a token in record version `3`. A kit of release 1.5.0 does not read that version. It shows such a record as unreadable and does not send it.
- **The update of mounted values.** `element.update(values, sequence)` is new for `editable-form`, `form-card` and `data-grid`, with the parts `base-choices`, `base-keep` and `base-use` ([catalog rules](../catalog/README.md#updates-of-a-mounted-form)). `updateValues(values, sequence)` is new for a surface and for an element of `mount()` with bound values, and it is experimental, as the bound values are. Compatible: a page that never calls them gets the same view and the same requests as in release 1.5.0.
- **The typed edits of a grid.** The binding keys `typed` and `editor` are new for `data-grid`, with the part `edit-type` ([grid rules](../src/components/data-grid.md#typed-edits)). An edit of a grid cell has the new key `row`. Compatible: a minor release can add a binding key, and a grid with no `typed` gives the same view and the same request as in release 1.5.0. The offline queue keeps such an edit in record version `3`.
- **The source kinds.** The function `declareSourceKinds(kinds)` is new. The binding key `sources` is new for `editable-form`, `form-card` and `data-grid`, the key `source` for an update, and the key `source` for a bound value. The four components get the guardrail part `source` ([catalog rules](../catalog/README.md#source-kinds)). Compatible: a minor release can add a function, a binding key and a declared part, and a page that gives no kind sees no change. The key `source` of a bound value is in the experimental part of the bound values.
- **The bound values of form fields.** The field `value` of 12 form fields and of the 4 grid cells declares `bind` ([list](../catalog/README.md#bind-points)). A binding can have the key `data`, and `bind` can have `label_of` ([rules](../catalog/schema/README.md#typed-bound-values)). An edit of a bound value has the new key `binding`, and the offline queue keeps such an edit in record version `3`. The field components get the guardrail parts `subject`, `unit`, `source`, `citation`, `locator`, `open` and `provenance`. `editable-form`, `form-card` and `data-grid` get `subject` and `unit`. Compatible: a minor release can add an optional key and a declared part, and a page with no bound value gives the same view and the same requests as in release 1.5.0. A kit of release 1.5.0 does not read a contract with a `bind` on a field that is not a text.
- **The status of the bound values.** The contract keys `bind` and `model_text`, the keys of a binding, and `values` and `bound` of `mount()` and of a surface for an arrange fill are now stable. `updateValues`, the options of `brief`, `describe` and `toolSchema`, and each compose item stay experimental.
- **The catalog manifest.** The file `catalog/release/manifest.json` and the function `catalogDigest()` are new and stable ([manifest contract](contracts/catalog-manifest.md#stable-items)). The value of the digest is not stable, because each change of a contract changes it. The conformance set has the new kind `catalog`. Compatible: a minor release can add a file, a function and a kind of case. No earlier item changes.
- **The action cases.** The conformance set has the new kind `action` ([action cases](../conformance/README.md#action-cases)). The cases give the rules of the request and the receipt as data. Compatible: no rule changes. A second validator with no action path can omit the kind with `--kind`.
- **The disclosure card.** The component `disclosure-card`, its parts, its property `actions`, the argument `shown` and the serialization `mu-disclosure-card/1` are new and stable ([catalog rules](../catalog/README.md#disclosure-card)). The property `decision` is experimental. Compatible: a minor release can add a component.
- **The page-only key.** The contract key `page_only` is new ([rules](../catalog/schema/README.md#page-only-components)). The `max_length` of a text field can be 20000, and the maximum was 10000. Compatible: a contract with no such key keeps its meaning. A second validator needs the new schema files before it reads a contract with the key.

## Release 1.5.0

Release 1.5.0 is a minor release. It removes no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value of an earlier part and no refusal text of a page with no locale. This list gives each change of the release.

- **The form fields.** The optional fields `compact` and `explanation`, their parts and the larger limits of a label, a choice and a text in a list of a request are stable ([catalog rules](../catalog/README.md#compact-questions)). Compatible: a minor release can add an optional field and can make a limit larger. A fill with no new field gives the same view and the same request as in release 1.4.0. A kit of release 1.4.0 refuses a fill that is longer than its limits.
- **One question.** The field `question` of `editable-form`, its parts, the binding key `saved`, `element.proposal`, `thread.propose` with its option `session`, the discard kind `proposal` and the events `mu-question-skip` and `mu-question-form` are stable ([catalog rules](../catalog/README.md#one-question)). Compatible: these items are new. The thread moves the focus to a new question only from a question that the person answered or skipped. A thread with no question moves no focus, as in release 1.4.0.
- **The table.** The field `narrow` of `table` and the part `column-name` are stable. Compatible: the default keeps the scroll area. The citation of a cell, with the column key `citation` and the citations of a bound data source, is also stable.
- **The comparison and the step list.** The components `comparison`, `comparison-row`, `comparison-cell` and `step-list` and their parts are stable. Compatible: a minor release can add a component.
- **The freshness state.** `thread.freshness`, `card.freshness`, `citation.freshness` and the function `freshness` of a surface are stable ([freshness contract](contracts/freshness.md)). A replay record can have the optional key `freshness`. Compatible: a page that sets no state does not change.
- **The repeated group.** The key `items` of the binding `groups` is stable. Compatible: a binding with no `items` keeps the behavior of release 1.4.0.
- **The offline queue.** The queue sends a request with a typed value. Release 1.4.0 kept such a request as stalled. The record versions and their fields do not change. A text in a list of a request can have 160 characters, so a kit of release 1.4.0 does not read a record with a longer text than its limit.
- **The kit texts.** The release adds keys for the new items. Compatible: a minor release can add a key. No earlier key, placeholder or plural type changes.
- **The conformance set.** The manifest names release `1.5.0`. The release adds 2 cases of the kind `record` and 2 envelope cases, each with `since` `1.5.0`. They check the new limits. Compatible: a minor release adds cases, and it does not change the expected result of an earlier case.

The new examples are not stable items.

## Release 1.4.0

Release 1.4.0 is a minor release. It removes no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value of an earlier part and no refusal text of a page with no locale. This list gives each change of the release.

- **The typed fields.** The components `quantity-field` and `yes-no-field`, their parts, the binding keys `quantities` and `unknown`, and the typed values of the [catalog rules](../catalog/README.md#typed-values) are stable. Compatible: a minor release can add a component, a declared part and a binding key. A form with no typed field gives the same requests and the same edits as in release 1.3.0. The contract `form-line` has the version `1.1.0`, because a line can hold the two new fields. A line with only the earlier fields shows as before.
- **The repeated group.** The component `field-group`, its part `group-item`, the binding key `groups`, the group value and the edits of a group, with the keys `item`, `member` and `op`, are stable ([catalog rules](../catalog/README.md#repeated-groups)). Compatible: these items are new, and a form with no group does not change.
- **The parsed view.** The part `parsed` of `quantity-field` is a new guardrail part. It shows the amount as the kit reads it. Its text comes from `Intl` and can change with the browser version. Do not compare or store it.
- **The offline queue.** Record version `2` is new. The queue writes it only for a request with a typed value. Each other request gives a version 1 record, as in release 1.3.0. Compatible: a minor release can add a record version. A kit of release 1.3.0 does not read version 2. It shows such a record as unreadable and does not send it. The queue also refuses a field of a repeated group with a name that looks like a credential.
- **The kit texts.** The release adds keys for the new fields. Compatible: a minor release can add a key. No earlier key, placeholder or plural type changes.
- **The conformance set.** The manifest names release `1.4.0`. The release adds 56 cases of the kind `record`, each with `since` `1.4.0`. They check the typed values, the edits of a group and record version 2. Compatible: a minor release adds cases, and it does not change the expected result of an earlier case.

The examples `examples/forms/room.html` and `examples/forms/club.html` are new and are not stable items.

## Release 1.3.0

Release 1.3.0 is a minor release. It removes no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value and no refusal text of a page with no locale. This list gives each change of the release. An experimental item is not a stable item. It can change in a minor release, and the changelog lists each change.

- **The error codes.** Each validation error of a fill, a contract, Arrange and Compose has a code. Compatible: the code list is new. A minor release can add a code. It cannot change or remove a code. `checkFill` and `correction` are new stable functions. `validateFill` and `validateArrange` still give lists of texts.
- **Bound values.** The parts `bound`, `model-mark`, `subject` and `unit` of `mu-card` are new guardrail parts. Compatible: a minor release can add a declared part. The contract keys `model_text` and `bind`, and the keys and options `values` and `bound`, are experimental. A page with no `values` accepts the same fills and shows the same content. In an arrange fill, a bind object is still refused, with the same path and a more exact text.
- **Compose.** The parts `caption` and `model-mark` of `mu-stack`, `mu-grid` and `mu-tabs` are new guardrail parts. They show only with `values`. The data fields and the versions of the three contracts do not change. The surface keys `compose`, `fixed` and `sources`, the attribute `data-mu-fixed`, `surface.compose`, `surface.areas`, `validateCompose` and the schema `docs/contracts/compose-v1.schema.json` are experimental. In the surface declaration, `regions` is optional if `compose` is present. A page with no `compose` needs no change.
- **The model brief.** `brief` and the options `values` and `bound` of `describe` and `toolSchema` are experimental. With no options, a schema has no binding. It can have the new view operations of `table` and `data-grid`, and a description for a field with a `format`. The text of a brief can change in a minor release.
- **Group and expand.** `table` and `data-grid` accept the view operations `group` and `expand` on a bound source, and their contracts have the version `1.2.0`. They add the parts `group`, `group-toggle` and `expand`. The operations are in the existing field `source.view`. Compatible: a minor release can add an optional data key and a declared part. A bound fill of version `1.2.0` shows the Group by control and, for a source with a key, the Details buttons. `fill` and `mount` use the newest contract version. A fill of an earlier version with none of the two operations keeps its start view and its controls. In the view engine, the groups now come before the pages, and the details of a row have only the columns of the fill. No catalog contract of release 1.2.1 permits the two operations.
- **The session change.** The [session contract](contracts/session.md), `bindSession`, the `session` object, the event `mu-session-discard` and the option `session` of `thread.push`, `surface.arrange` and `surface.compose` are experimental. With no session bound, each stable item works as in release 1.2.1. The contract gives the rules of a page that binds a session.
- **The replay record.** The [replay contract](contracts/replay.md), the record format 1 with its schema `src/replay/record-v1.schema.json`, `captureReplay`, `validateReplay`, `showReplay` and the element `mu-replay` are experimental.
- **The locale.** The key names of the kit texts, their placeholders and their plural types are stable from this release ([kit texts](contracts/texts.md)). A later release can add a key. `setLocale`, `kitTexts`, `formatValue`, the option `timeZone`, and the keys `format` and `currency` are experimental ([locale contract](contracts/locale.md)). The text of a formatted value comes from `Intl` and can change with the browser version. Do not compare or store it. With no locale, the texts of the kit do not change.
- **The one-file kit.** The entry module `src/mugham.js` and the release files `mugham.js` and `mugham.css` are new. A name of the entry module is stable if the same function is stable in its separate module. The new names `defineComponents`, `defineThread` and `readOfflineSource` are stable. The stable exports of the separate modules keep their paths and their names. Four exports that were not stable items are removed: `REFUSED_REASON` and `REFUSED_NEXT` of `src/render/dom.js`, `RICH_TEXT_EDIT_LIMIT` of the rich text modules and `cellText` of `src/render/source-view.js`. The first three texts are now the keys `refusal.reason`, `refusal.next` and `rich_text.limit` of the kit texts.
- **The composition cases.** The case format and the runner `tools/run_cases.py` are not stable items. The Compose level has a new format, and a report of the draft format does not compare with a new report.
- **The conformance set.** The manifest names release `1.3.0`. The release adds the kind `compose` with 52 cases, 18 arrange cases of the bound values, 17 contract cases, 2 fill cases and 1 short form case, each with `since` `1.3.0`. The cases also have the expected error codes. The runner compares them only with `--codes`. The snapshot `surface/exports.json` lists the experimental exports of `src/kit.js` apart from the stable exports. `bindFollowUp` and `validateFollowUp` move to that list, because they are not stable items since release 1.2.0. Compatible: a minor release adds cases, and it does not change the expected paths of an earlier case.

The book, the tutorial, the cookbook and the examples are new and are not stable items.

## Release 1.2.1

Release 1.2.1 is a patch release. It removes no stable item, adds no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value and no refusal text.

- **The host options of the cited answer example.** The options `--snapshot`, `--answer`, `--route`, `--layer` and `--layer-header` of `tools/cited_answer_server.py`, the line adapter and its reply are part of the example app `examples/apps/cited-answer/`. The example app is not a stable item, so the options and the line reply are not stable items. With no option, the service is the same as in release 1.2.0.
- **The conformance set.** The manifest names release `1.2.1`. The release adds no case and changes no case.

## Release 1.2.0

Release 1.2.0 is a minor release. It removes no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value and no refusal text. This list gives each change of the release. For each change, it tells if the change is compatible under the rules above.

- **The producer record.** An agent message can have the optional field `producer` ([decision 0013](decisions/0013-producer-record.md)). Compatible: a minor release can add an optional envelope field. A message with no record is the same as in release 1.1.0. A kit of release 1.1.0 or earlier ignores the field. The kit refuses a message with a record that is not valid, or with a record on a message of a person or of the system. An envelope with a `producer` key did not agree with the schema of release 1.1.0, so this rule refuses no envelope that was valid. The record and its rules are stable items from this release.
- **The part `producer` of `mu-thread`.** A new guardrail part. Compatible: a minor release can add a declared part.
- **Arrange.** The kit helpers `surface` and `validateArrange`, and the arrange fill `{ arrange, items }` with its schema `docs/contracts/arrange-v1.schema.json` ([tree contract](contracts/tree.md), decision 0014). Compatible: a minor release can add a function and a new fill shape. A page that does not call `surface` does not change.
- **The conformance set.** The manifest names release `1.2.0`. The release adds 11 envelope cases and 3 stream cases, and the new kind `arrange` with 28 cases, each with `since` `1.2.0`. It adds 17 fill cases, 9 contract cases and 1 short form case of the bound data sources, and 7 fill cases and 2 contract cases of the follow-ups, with `since` `1.2.0`. Compatible: a minor release adds cases, and it does not change the expected result of an earlier case.
- **The composition rules.** The helper `validateComposition`, the optional region key `width` and the rules of `docs/contracts/composition.md` in Arrange. Compatible: a minor release can add a function, and Arrange is new in this release. `validateFill` and `fillErrors` do not apply the rules, because a new rule that refuses a valid fill needs a major release.
- **The density field.** `stack` and `grid` have the optional field `density`, and their contracts have the version `1.1.0`. Compatible: a minor release can add an optional data field and a value of the page attribute `data-mu-density`. The gap scale keeps its names.
- **Bound data sources.** `table` and `data-grid` have the optional field `source`, and their field `rows` is optional. A fill gives exactly one of the two fields. The contracts have the version `1.1.0`. Compatible: a minor release can add an optional data field, and each valid fill of release 1.1 has `rows`, so it stays valid. The contract format adds the field type `source` and the optional contract key `exactly_one`. The kit exports `bindSource`. The two components add the state `loading` and the parts `filter`, `page-next`, `page-previous`, `sort`, `view-controls` and `view-status` (guardrail). `data-grid` also adds the part `source-rows`. A minor release can add a declared part.
- **Bound sources in a chart and a card grid.** `chart` and `card-grid` have the optional fields `source` and `labels`, and their fields `series`, `categories` and `cards` are optional. A fill gives exactly one of `series` and `source`, or of `cards` and `source`. The contracts have the version `1.1.0`. Compatible: a minor release can add an optional data field, and each valid fill of release 1.1 has `series` or `cards`, so it stays valid. The contract format adds the optional list key `columns_of`. The two components add the state `loading` and the parts `filter`, `page-next`, `page-previous`, `sort`, `view-controls` and `view-status` (guardrail). `chart` also adds the state `empty` and the part `empty`, and `card-grid` adds the state `refused`.
- **Follow-ups from components.** `data-grid`, `table` and `card` have the optional field `follow_up`, and `card` has the version `1.1.0`. Compatible: a minor release can add an optional data field. The contract format adds the field type `follow_up`, and the kit exports `bindFollowUp` and `validateFollowUp`. The three components add the part `follow-up`, and `data-grid` and `table` add the part `follow-up-cell`. A minor release can add a declared part.
- **The parts of a follow-up message.** The follow-up message and the `mu-follow-up-message` event have the frozen list `parts`, with template parts and value parts in the order of the template. `text` is for display only. `bindFollowUp`, `validateFollowUp`, the follow-up message and its `parts` are not stable items in this release. They can change in a minor release, and the changelog lists each change.
- **The start tab.** `tabs` has the optional field `selected`, and its contract has the version `1.1.0`. Compatible: a minor release can add an optional data field.
- **The `oneOf` keyword of the kit validator.** `schemaErrors` and `tools/catalog.py` now also apply the other keywords of a schema that has `oneOf`, as JSON Schema does. The exported schema of `table` and `data-grid` uses this form. No schema of release 1.1 has `oneOf` next to another keyword, so no result of release 1.1 changes.
- **The one-column layout.** A `stack` with the direction `row` and a `grid` show one column below 30rem. This can change the look of a narrow layout part, not a stable item. Each child of a row stack then uses the full width of the column. In the gallery, the two buttons of the narrow "Desk actions" panel of `library-desk` now use the full width of the panel.
- **The default token values and the theme packs.** The default token values changed, and the token names do not change. Compatible: the token values are provisional. The theme packs `src/styles/theme-slate.css` and `src/styles/theme-harbor.css` are new and are not stable items. A pack sets only the stable token names, and its values are provisional.

The examples `examples/thread/producers.html` and `examples/screens/arranged-answers.html` are new and are not stable items. The sections of the tree contract for Compose are a draft and are not stable items.

## Release 1.1.0

Release 1.1.0 is a minor release. It removes no stable item and gives no stable item a new name. It changes no value of `catalog/schema/defaults.json`, no `guardrail` value and no refusal text. This list gives each stable contract that the release changed. For each change, it tells if the change is compatible under the rules above.

- **The envelope actor check.** The setting `requireActor` is new on `readEnvelope`, on the stream reader and on `mu-thread`. It is off by default, so a page with no change works as in release 1.0.0. Compatible: a minor release can add an optional setting. With the setting on and no `actorFor` hook, the kit refuses each message with `Actor check failed.` The setting is a stable item from this release. Also, `mu-thread` keeps a value that page code set before the element definition. This change is a security fix.
- **The action receipt.** `receiptFromResponse` stops the read of a receipt body at 4096 bytes of UTF-8, and `serviceHandler` gives no receipt for a final URL outside its base. The receipt keys do not change. Compatible as a security fix, because it refuses an input that the kit accepted before. The steps for a consumer are in the changelog and in the [upgrade guide](UPGRADE.md).
- **`perform` and the envelope.** `perform` gets a copy of the envelope that the person saw. The signature does not change. Compatible as a security fix.
- **The offline queue.** The record version stays `1`. A device needs no migration, and each earlier record stays valid, apart from a record with a typed edit that breaks the typed edit rules. That record shows as unreadable. This is a security fix.
  - `openQueue` has the new optional setting `maxAge`. With no value, the queue has no age limit. Compatible: a minor release can add an optional setting.
  - `openQueue` has the new optional setting `retention`. With no value, the queue removes no record. Compatible: a minor release can add an optional setting. The record version stays `1`.
  - The send function gets the key `queued` in its second argument. Compatible: the new key is optional for the function, and the first argument does not change.
  - The queue checks each typed edit with the check of the action path. Compatible as a security fix.
  - A refusal that comes back through the queue keeps the `service` and the `code` of its receipt. Compatible: the receipt keys are the optional keys of release 0.8.0.
- **The citation locator.** The `locator` part of a citation slot shows the parsed URL. The part name and its guardrail value do not change. The text of a part is provisional, so this change is compatible. It is also a security fix.
- **The stream data limit.** The stream reader checks the limit before it validates a fill, and the validator keeps 100 errors at most. Compatible as a security fix. The error paths stay stable.
- **The conformance set.** The manifest names release `1.1.0`. The release adds one case with `since` `1.1.0`, and it adds the optional request key `options` to the kind `envelope`. Compatible: a minor release adds cases, and it does not change the expected result of an earlier case. A second validator that answers the kind `envelope` must give `options` to its reader.
- **The build.** `tools/build.py` stops for a tracked file behind a symbolic link, and each release has a build provenance attestation. No stable item changes.

The example app `examples/apps/cited-answer/` is new and is not a stable item.

## The fill version

Each catalog contract has the version `1.0.0` in release 1.0.0. These rules match the `version` of a fill to the `version` of its contract:

- The major version of the fill must be equal to the major version of the contract.
- The minor version of the fill must not be larger than the minor version of the contract.
- A contract of major version 0 keeps the exact match. The fill version must be equal to the contract version.

A new optional data field increases the minor version of its contract. Thus a fill that was valid stays valid after a minor release.

The same rule applies to each nested fill, for example each node of a rich text value. One exception keeps the pending actions of a device: the offline queue also accepts the exact version `0.1.0` in the rich text of a stored record. An earlier kit stored that version. The queue sends such an action with its stored values, so an API must accept the two versions in a queued action. Each new fill and each new value needs the version rule above.

## The validator errors

Each validator error starts with a path, for example `data.title`, then `: `, then words for a person. The path is stable. The words after the path are provisional. From release 1.3.0, each error also has a stable code, which `checkFill` gives. Match the path or the code in a test, not the full text. [The schema guide](../catalog/schema/README.md#error-paths) gives the grammar of a path.

The refusal that a person sees is a different item. Its sentence, its next step and its label `Technical details` are stable.

## The tokens

The names of the CSS custom properties in `src/tokens/tokens.json` are stable. The page attributes that select a set of tokens are stable with their values. The token values are provisional. The contrast tests and the guardrails of the [theme guide](guides/theme.md) apply to each value.

## Deprecation

A deprecation follows these steps:

1. A minor release adds the replacement, if one exists.
2. The same release marks the old item as deprecated. The contract or the token file gives the mark and the replacement: the key `deprecated` of a contract, a part or a data field, or an entry in `renamed` of the token file. The changelog lists the item under `Deprecated`.
3. The old item keeps its behavior until the next major release. A part with a new name carries the two names in its `part` attribute, for example `part="card-title title-text"`. For a renamed token, the token stylesheet sets the default under the old name. The component reads the new name first, for example `gap: var(--mu-new-name, var(--mu-old-name, 1rem))`. A page can set either name. If the page sets both names, the new name takes priority.
4. The check tools warn about a deprecated item.
5. Only a major release removes the item. The item is deprecated in at least one earlier minor release.

## The conformance set

The folder [`conformance/`](../conformance/README.md) holds the conformance set of the stable contract. Each release has the set as a second asset, `mugham-conformance-<version>.tar`. A consumer runs the set against the kit of a pinned release, or against a second validator. These rules apply to the set:

- Each case has a `since` key with the release that added it.
- A minor release adds cases. It does not change the expected result of an earlier case.
- A security fix can change the expected result of a case. The case then gets a `changed` key with the release, and the changelog lists it.
- A major release starts a new folder, for example `v2/`. The old folder stays in the tree for one major release.
- The runner compares the error paths by default.
- The files in `conformance/v1/surface/` are snapshots of the declared parts, the token names, the refusal text and the stable exports. A check in the kit tests fails if a listed item disappears, gets a new name or gets a new guardrail value.

## The stable surface

Decision 0008 has one table for each group, with the reason for each item. This list gives the stable items of each group.

### The envelope

- The `envelope` field with the value `1`, and the `agui` field with the value `"1.0"`.
- `threadId`, `runId`, `messageId` and `role`.
- The actor types `human`, `agent` and `system`, the actor `id` and the optional actor `name`, with their limits.
- The states `partial`, `final` and `refused`.
- The part types `text`, `component`, `status`, `refusal` and `fallback`, with their fields.
- The stream rules: the seven AG-UI 1.0 events and the limits.
- The actor check hook `actorFor`.
- The setting `requireActor`, which makes the kit refuse each message that has no actor check hook ([decision 0010](decisions/0010-require-actor.md)). The setting is off by default.
- From release 1.2.0, the optional producer record of an agent message, with its keys, its limit of 80 characters for each text and its rules ([decision 0013](decisions/0013-producer-record.md)).

[The envelope contract](contracts/envelope.md) gives the shapes.

### The fill format and the contract format

- Fill format `2`: the keys `component`, `version`, `data` and `slots`, and no other key.
- The rule that a fill has no markup, style or script.
- The match of the fill version to the contract version, as [The fill version](#the-fill-version) says.
- Contract format 2 (the full form) and format 3 (the short form).
- The values of `catalog/schema/defaults.json`.
- Format 1 stays refused.

[The schema guide](../catalog/schema/README.md) gives the formats.

### The catalog contract fields

- The keys `format`, `name`, `version`, `kind`, `description`, `field`, `ai_content`, `slots`, `parts`, `data`, `states`, `tokens` and `accessibility`.
- The field types `text`, `number`, `integer`, `number-or-pair`, `boolean`, `date`, `enum`, `list`, `record` and `component`, with their limit keys.
- The state names.
- The slots `authorship` and `citation`, with their limits.
- Rules 1 to 9 of `tools/catalog.py`.
- The data of each catalog component.

The `tokens` list of a contract and each `description` text are provisional.

### The declared parts and the exported parts

- Each `parts` item of each catalog contract: its `name` and its `guardrail` value.
- The `parts` key of the contract format, with its limits.
- The parts of `mu-thread`.
- The part names of a refusal: `reason`, `next`, `details`, `copy` and `copy-status`.
- The exported parts of `mu-card-grid`: `card-title`, `card-status`, `card-toggle` and `card-tooltip`.
- The `action-button-*` exported parts of `mu-approval-queue`.
- The prefix rule of an exported part: the inner element name without `mu-`, then a hyphen, then the inner part name.

The [theme guide](guides/theme.md) lists the declared parts, the guardrail parts and the exported parts. `tools/theme_parts.py` is provisional.

### The refusal

- The sentence `This content did not show because it did not match the rules of the application.`
- The next step `Ask for this content again. If the refusal shows again, tell the owner of the application.`
- The disclosure label `Technical details` and its content: the component name, `: `, then the errors.
- The `mu-refused` event with `detail.errors`, a list of texts.

A more specific refusal sentence of one component is provisional.

### The token names and the page attributes

- The names of the CSS custom properties in `src/tokens/tokens.json`.
- The page attributes `data-mu-theme`, `data-mu-mode`, `data-mu-density` and `data-mu-page`, and the `control-display` attribute. The [theme guide](guides/theme.md) gives the values of each attribute.

### The action request and the receipt

- The binding keys of [the catalog guide](../catalog/README.md).
- The request `id`, `key`, `tool`, `arguments` and the optional `edits`, with their limits.
- The rule that each try has a new `id` and the same `key`.
- The receipt `ok`, the optional `id`, `key`, `message` and `reference`, with at least one of `id` or `key`.
- The typed edits `judgment`, `correction` and `override`.
- The binding key `revisions`, the key `base_revision` of an edit and the map `base_revisions` of a request ([revision tokens](../catalog/README.md#revision-tokens)). A binding with no token gives the request of release 1.5.0.
- The function `update(values, sequence)` of `editable-form`, `form-card` and `data-grid`, its error list, its order rule and the two choices of the person ([updates of a mounted form](../catalog/README.md#updates-of-a-mounted-form)). The texts of the errors are not stable.
- The function `declareSourceKinds(kinds)`, the binding key `sources` and the key `source` of an update ([source kinds](../catalog/README.md#source-kinds)).
- The [typed values](../catalog/README.md#typed-values) and the edits of a [repeated group](../catalog/README.md#repeated-groups).
- `data-state="pending"` and `data-wait` with the values `sent`, `queued`, `stalled` and `unresolved`.
- The events `mu-action`, `mu-action-cancel`, `mu-receipt`, `mu-edit`, `mu-open`, `mu-queue-step`, `mu-upload`, `mu-question-skip` and `mu-question-form`, with their `detail` keys.
- `element.proposal` of a form with one question, and `thread.propose(messageId, proposal, options)`.
- `element.receipt(...)`, `element.hold(...)`, `element.cancel(key)` and `element.patience`. A change of the default of `patience` needs a minor release and a changelog entry.

### The approval revision

- The read-only `fillRevision` property of `mu-rich-text`.
- `setApprovals(list, revision)`. An absent or stale revision leaves the marks as they are and sends `mu-refused`.
- The rule that a new fill or a refused fill changes the revision.

The number value of a revision is provisional. Compare two revisions only for equality.

### The offline queue

- The record versions `1` and `2` and their required fields.
- The rule that a stored record can hold rich text with the contract version `0.1.0`.
- The rule for a new record version: the kit also reads each earlier record version of the same major version.
- The send function `send(request, { signal, principal, queued })` and its results.
- The `openQueue` options, including the optional age limit `maxAge` and the optional retention time `retention`, the queue methods, the store methods, `memoryStore` and `indexedDbStore`.
- The queue states `queued`, `sent`, `stalled`, `unresolved`, `stopped`, `rejected` and `unreadable`, with their exits.
- The limits: 100 actions, 200000 characters for each record and the credential name guard.
- The service worker function `serve(self, { version, files })`.

The update helper `watchUpdate`, its states, its reasons and its two messages to the worker are experimental. A minor release can change or remove them.

[The offline queue contract](contracts/offline-queue.md) gives the rules.

### The data source

- The source methods `get(key)` and `list(filter)`.
- The result keys `state`, `records`, `checked` and `reason`, and the states `ready`, `stale`, `empty` and `error`.
- The record limits and the filter limits.
- `read(source, request, options)` with its fixed reasons, and `statusFill(label, result)`.

[The data source contract](contracts/data-source.md) gives the rules.

### Other kit functions

- `readEnvelope`, `fillErrors`, `authorErrors`, `register` and `queueFill`.
- The helpers of `src/kit.js`: `fill`, `createKit`, `mount`, `onAction`, `queueActions`, `validateFill`, `describe`, `toolSchema` and `createRunSteps`.
- From release 1.2.0, `surface` and `validateArrange` of `src/kit.js`, the surface declaration and the arrange fill, with the rules of the [tree contract](contracts/tree.md) for Arrange.
- From release 1.3.0, `checkFill` and `correction` of `src/kit.js`, and the list of the error codes.
- From the next release, `catalogDigest` of `src/kit.js`, and the place, the format and the keys of the [catalog manifest](contracts/catalog-manifest.md).
- From release 1.3.0, the entry module `src/mugham.js` with `defineComponents`, `defineThread`, `readOfflineSource` and each name that is stable in its separate module.
- From release 1.3.0, the key names of the kit texts, their placeholders and their plural types.

These functions are stable for the names and the argument shapes that the docs give.

## Provisional items

These items can change in a minor release:

- The token values.
- The `tokens` list and the `description` text of a contract, and the `description` text of a part.
- `tools/theme_parts.py` and its warnings.
- The words of a validator error after the path.
- A more specific refusal sentence of one component.
- The number value of an approval revision.
- Module paths below `src/` that the docs do not name.
- The DOM inside a shadow root, apart from the declared parts.
- The English text of state labels, empty states and notices, apart from the refusal.
