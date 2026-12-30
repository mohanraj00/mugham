# Status

2026-12-30. Release 1.5.0 is tagged as `v1.5.0`, and its GitHub release is published. Release 1.5.0 is a minor release. Release 1.0.0 is the first stable release. The [compatibility statement](COMPATIBILITY.md) gives the stable items, and the [upgrade guide](UPGRADE.md) gives the steps from release 1.4.0 to release 1.5.0, from release 1.3.0 to release 1.4.0, from release 1.2.1 to release 1.3.0, from release 1.2.0 to release 1.2.1, from release 1.1.0 to release 1.2.0, from release 1.0.0 to release 1.1.0 and from release 0.9.0 to release 1.0.0. The kit has contract format 2, the tokens, the primitives, the catalog components, the message envelope and the thread for people and agents. An application can register its own contract and element. The kit has no workbench shell and no panels. [Decision 0001](decisions/0001-build-tools.md) gives the build tools and the dependency rule.

## In release 1.5.0

- Compact questions, long questions and explanations in the form fields (#384, #385).
- One question at a time in a thread, with a proposed answer that the person confirms (#386).
- A table that shows each row as column names and values in a narrow space (#390).
- The components `comparison` (#349) and `step-list` (#350).
- A citation for each cell of a bound data source (#353).
- The freshness state of a saved result (part 1 of #354).
- The bound item IDs of a repeated group (#374).
- The offline queue sends a request with a typed value (#392).

## In release 1.4.0

- Typed form fields: `quantity-field` for a money amount, a percent or an amount with a unit, as exact decimal text, and `yes-no-field`. Each can permit the answer "I do not know". "Not answered", "I do not know", "no" and zero stay four different values in the request, the typed edit, the offline queue, the receipt and the replay (#347).
- Record version `2` of the offline queue, for a record with a typed value (#347).
- A repeated group of fields, `field-group`, with a stable ID for each item and one typed edit for each addition, change and removal (#348).
- The parsed view of a quantity field: the field shows the amount as the kit reads it, before the send (#373).
- 56 conformance cases of the kind `record` with `since` `1.4.0`, and the examples `examples/forms/room.html` and `examples/forms/club.html`.

## In release 1.3.0

- The one-file kit, for a page that loads the kit from a CDN or puts it inline (#326).
- Stable error codes and a correction message for a model (#272), and a model brief from the contracts (#271).
- Bound values: a fill names a checked value of the page (#313).
- Compose: a model gives a checked tree of layout parts and components for an area of the page (#315).
- A session change that discards the late results of the old session (#314).
- A replay record of the first screen of an answer, and its read-only view (#317, #330).
- Group and expand in the table and the data grid, on a bound source (#318).
- A locale with stable keys for the kit texts, and number, date and amount formats (#316).
- The [book](book/README.md) (#319), the [tutorial](../examples/tutorial/README.md) (#320) and the [prompt cookbook](cookbook/README.md) (#321).
- The conformance kind `compose`, the error codes of the cases, and a driver that also starts for an earlier kit (#334).

## In release 1.2.1

- Host options for the cited answer example: a fixed snapshot, an answer function of the host, a route with a line adapter, a layer for a label and a label from a request header. The example README lists each path that the example needs (#310).

## In release 1.2.0

- An optional producer record on an agent message, with the guardrail part `producer` and the example `examples/thread/producers.html` (#267).
- Decision 0014 and the [tree contract](contracts/tree.md) for composed screens (#276).
- Arrange: `surface` and `validateArrange`, the arrange schema, the conformance kind `arrange` and the example `examples/screens/arranged-answers.html` (#277). Each region stays bound to its newest surface (#297).
- Bound data sources in a table, a data grid, a chart and a card grid, with sort, filter and paging and no model call, and the start tab of `tabs` (#278). Each open aborts the earlier fetch, and a move clears the shown rows (#301).
- Follow-ups from a row or a card, with `bindFollowUp` (#279). The message marks each row value apart from the text of the person in `parts` (#306).
- Design rules: the token scales, the composition rules with their codes, `validateComposition`, the region `width` and the one-column default of the layout parts in the [composition rules](contracts/composition.md). The theme packs Slate and Harbor, new default token values, three gallery screens and a screenshot check in CI (#280).
- The composition cases in `cases/` and their runner `tools/run_cases.py` (#281).
- One example server for each example and its fixture APIs, and the guided tour `examples/tour/` (#288).
- The [adaptive screens guide](guides/adaptive.md) and the [design guide](guides/design.md) (#289).

## In release 1.1.0

- The setting `requireActor` of the thread and `readEnvelope` makes the kit refuse each message that has no actor check hook. It is off by default (#234). The thread keeps a value that page code set before the element definition (#253). `perform` gets the envelope that the person saw (#239).
- A citation slot shows the parsed form of its locator (#233). A large snapshot no longer stops the stream reader (#238).
- The offline queue checks each typed edit (#242), keeps the service and the code of a refusal (#243) and has an optional age limit (#235) and an optional retention time (#265). The receipt read stops at 4096 bytes (#241). `serviceHandler` gives no receipt for a response from outside its base (#240).
- Each release after 1.0.0 has a build provenance attestation (#236). The build stops for a tracked file behind a symbolic link (#244).
- The example app `examples/apps/cited-answer/` (#251, #258).
- One new conformance case, with `since` `1.1.0` (#234).

## In release 1.0.0

- The compatibility statement `docs/COMPATIBILITY.md` and the upgrade guide `docs/UPGRADE.md` (#17).
- A fill agrees with a contract of the same major version and a minor version that is not larger. Each catalog contract has the version `1.0.0` (#17).
- The versioned conformance set in `conformance/v1/`, with its own release asset, and snapshots of the stable surface (#17).
- An optional `deprecated` mark for a contract, a part and a data field. The error path of a validator is stable (#17).
- A phone check of the offline queue with a service worker (#205). A check of each component in forced colors and with reduced motion (#206, #232).
- A security review record of the release candidate (#207). The stream reader checks the actor of each event that changes an open message (#237).
- Short and current docs, with one page for each operation (#208).

## In release 0.9.0

- A compact visual design (decision 0009). New tokens set the control size, the touch size, the icon size and the field width. Each control is 32 CSS pixels with a mouse and 44 CSS pixels on a touch screen. The dialog and drawer close is an x, and the editable form can save with an icon (#204).
- The table and the data grid have a lighter style, and the table sort control has a sort mark (#204). Each table column takes the width of its text, and a narrow table scrolls in its own area (#193).
- The approvals example has an icon approve, an icon reject and a confirm step. The confirm step of a reject keeps its text (#204).
- A page override of an old token name still applies after a rename (#195).

## In release 0.8.0

- A receipt can give the optional fields `service` and `code`. A refusal shows them as text. `serviceHandler` binds one action handler to one base URL and one service name (#190).
- A service status strip shows the state of each service as text and announces changes (#191). Its details stay correct after a reorder, and a remade row keeps the focus (#197).
- The page style keeps a wide plain table in the scroll box `data-mu-scroll` and breaks a long token in plain page text (#194).
- An example page shows one region for each of three synthetic services, each with its own fixture API (#189).

## In release 0.7.0

- Compact icon controls for cards, card grids and the rich text link editor (#180). Their tooltip text floats, so no other control moves (#186).
- Completed buttons stay done when the same action returns after a refusal. Grid edits pause until a valid fill returns (#144).
- An image redirect policy example, one mailbox per mail link and an optional check of message actors (#144).
- Dismiss controls for unreadable queue records. The queue holds the owner lock after close while an active try finishes its storage work (#144).
- A run steps helper and a synthetic example. A thread shows `run-steps` fills (#168).
- Two browser checks wait for their elements (#141). Accessibility checks use the project page rules from [Decision 0006](decisions/0006-axe-core.md).

## In release 0.6.0

- Searchable select, multiple choice, toggle, range, date range, time and local date and time fields (#120, #121, #122, #123, #124, #150). An editable form also accepts registered fields (#125).
- Theme presets and a component gallery (#126). Each contract declares its style parts (#135).
- An app shell, navigation, page controls and state components (#127, #128).
- Run steps and a plan, with an approval queue for proposed actions (#129). Rich text shows approval marks from page code for the current fill (#137, #172).
- A rich text editor with symbols on its format buttons (#130, #175). The offline queue checks rich text without loading the catalog (#176).
- Clearer refusals and thread cards, a distinct style for completed actions, and retry and cancel controls for pending grid and upload actions (#132, #133, #134, #138).
- A long thread benchmark with a render time limit in the browser check (#131). Accessibility checks use the project page rules from [Decision 0006](decisions/0006-axe-core.md).

## In release 0.5.0

- The offline mode with a queue of pending actions, a service worker for page files and the `mu-action-queue` component (#12). [Offline queue contract](contracts/offline-queue.md) gives the rules.
- Security review fixes for pending actions, receipt checks and stored queue records (#15).
- An icon display for the action button (#118).
- A compact density preset and a full-width page option (#119).
- Documentation for server side rendering, browser support, action labels, narration claims and form choice (#136).

## In release 0.4.0

- Helper functions to build fills, mount components and export tool schemas (#104).
- The short contract form, format 3 (#103), and the default page style (#98).
- Collapsible cards (#96), a read more control for long text (#97) and the interaction details of the components (#101).
- One entry point for the examples (#99), a docs panel on each example (#100) and a reliable quickstart server (#111).

## In release 0.3.0

- Typed form edits (judgment, correction or override) and the input types number, date, choice and long text.
- The form card for long forms.
- The evidence components: `mu-diff`, `mu-table` and `mu-status`. The narration check for card claims.
- More components: `mu-image`, `mu-chart`, `mu-rich-text`, `mu-data-grid` and `mu-upload`.
- The offline data source interface (`read` and `mu-source-status`). The offline queue is not built.
- Decision 0006 on axe-core: the kit keeps zero development dependencies.
- Two examples on a fixture API: a review queue and a snapshot compare. The kit has no review panel and no knowledge panel. A service builds its own dashboard from an example.

## Plan

The GitHub milestones hold the issues of each release.

| Release | Scope |
|---|---|
| v0.1 | The component catalog and its contract format. Tokens, primitives, cards, action buttons, editable forms and card grids. The contract tests, the accessibility checks and the build check |
| v0.2 | The message envelope with actors and typed parts. A thread for people and agents, with streaming. A refusal of undeclared components. A receipt for each action |
| v0.3 | Typed form edits and more input types. Evidence components: a diff, a table and a status. More components, and examples on a fixture API. Complete, in release 0.3.0 |
| v0.4 | Usability: helper functions, the short contract form, the default page style, collapsible cards, the example entry point and docs panels. Complete, in release 0.4.0 |
| v0.5 | The offline mode, security review fixes, action button icons, compact density, full-width pages and design documentation. Complete, in release 0.5.0 |
| v0.6 | New form fields, support for registered fields and a rich text editor. Theme presets and a gallery, an application shell and page controls, views for agent work and document approvals, clearer thread cards and refusals, a long thread benchmark, declared part names, a distinct done style, and exits for pending grid and upload actions. Complete, in release 0.6.0 |
| v0.7 | Compact icon controls with floating tooltips, action and queue checks, link and image rules, a run steps helper and waits in browser checks. Complete, in release 0.7.0 |
| v0.8 | Service names and reason codes in refusals, a service handler, a service status strip, a page with one region for each service and page width rules. Complete, in release 0.8.0 |
| v0.9 | A compact visual design with icon controls, a lighter table and data grid, table column widths from the text, an icon approve and reject with a confirm step, and old token names after a rename. Complete, in release 0.9.0 |
| v1.0 | A stable envelope and catalog contract, with a compatibility statement, a conformance set and an upgrade guide. Complete, in release 1.0.0 |
| v1.1 | Fixes from the security review of release 1.0.0, a provenance attestation for each release and a cited answer example app. Complete, in release 1.1.0 |
| v1.2 | A producer record, Arrange of a region inside page bounds, bound data sources, follow-ups from components, design rules and theme packs, composition cases, one example server with a guided tour and guides for adaptive screens and design. Complete, in release 1.2.0 |
| v1.2.1 | Host options for the cited answer example. Complete, in release 1.2.1 |
| v1.3 | The one-file kit, error codes, bound values, Compose, a model brief, a session change, a replay record, group and expand, a locale, and the book, the tutorial and the prompt cookbook. Complete, in release 1.3.0 |
| v1.4 | Form fields for money, percent and units, an answer for an unknown value, a group of fields that repeats and the parsed view of an amount. Complete, in release 1.4.0 |
| v1.5 | Compact and long questions, one question at a time in a thread, a comparison, a step list, cited table cells, a narrow table and the freshness state of a saved result. In release 1.5.0. Part 2 of #354 is open |

## Next

1. The issues of the milestones v1.5 and v1.6 that are open. The owner gives their order.
