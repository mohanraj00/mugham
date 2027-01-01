# Conformance set

This folder holds the conformance set of the stable contract. A consumer runs the set to show that a kit, an adapter or a second validator agrees with the contract of a pinned release. The [compatibility statement](../docs/COMPATIBILITY.md) gives the rules of the contract. [Decision 0008](../docs/decisions/0008-stable-contract.md) gives the design of the set.

This folder is a level 1 path. The owner merges each change.

## Layout

```text
conformance/
  README.md            this guide
  run.py               the runner, Python standard library only
  kit.mjs              the driver that lets the runner use a kit, for Node.js
  v1/
    manifest.json      the set number, the kit release and a SHA-256 for each file
    catalog/
      contracts.json   contracts in the full form, with the expected errors
      fills.json       fills, with the expected errors
      short.json       contracts in the short form, with the full form and the expected errors
      resolved.json    the full form of each contract of the kit catalog
      digests.json     contracts, with their digest
      manifest.json    a copy of the catalog manifest of the kit release, with the digest of resolved.json
    envelope/
      envelopes.json   envelopes, with the result of the reader
      streams.json     event streams, with the result of the reader
      generate.py      the script that writes the two envelope files
    queue/
      records.json     stored records of the offline queue, with the state that the queue shows
    arrange/
      arranges.json    arrange fills for one surface declaration, with the expected errors
      bound-values.json arrange fills for a surface with bound values, with the expected errors
    action/
      receipts.json    an action with its receipts, retries and cancels, with the expected requests and states
      elements.json    a fill, a binding and the events of a person, with the expected requests and states
      edits.json       the typed edits of a request, with the decision
    compose/
      composes.json    compose trees for one surface declaration, with the expected errors
    view/
      operations.json  bound source views, with the expected rows, groups and errors
    surface/
      parts.json       each element, each declared part with its guardrail value, and the exported parts
      tokens.json      the token names and the values of the page attributes
      refusal.json     the refusal sentence, the next step, the disclosure label and the event name
      exports.json     the stable exports of the kit modules that the docs name, and the experimental exports of src/kit.js
      error-codes.json the stable codes for fill, contract and Arrange errors
      texts.json       the key, the placeholders and the plural type of each kit text
```

Each major version of the contract has one folder. A major release starts a new folder, for example `v2/`. The old folder stays in the tree for one major release.

The data of each case is synthetic. The source view cases in `v1/view/operations.json` cover the bound data and its
view operations. The checkout runs them through `tests/render-source.test.mjs`.

## Run the set against a pinned release

A release has two assets: the kit archive `mugham.tar` and the conformance archive `mugham-conformance-<version>.tar`. Each asset has a SHA-256 file.

1. Pin the release: the tag, the commit and the SHA-256 of each asset.
2. Get the two assets of that tag. Compare the SHA-256 of each asset with its SHA-256 file.
3. Unpack the two archives into one empty folder. The folder then has the folders `mugham` and `conformance`.
4. Run the set against the kit of the same release. This step needs Python 3 and Node.js.

   ```sh
   python3 -I conformance/run.py --kit mugham
   ```

5. To test a second validator, for example a validator on a server, give its command.

   ```sh
   python3 -I conformance/run.py --kit mugham --validator "my-validator --conformance"
   ```

6. To run only the cases of a release and the earlier releases, add `--since`, for example `--since 1.0.0`.

The runner prints a JSON report. The exit code is 0 if each case passed, 1 if a case failed, and 2 if the run stopped before a result. The runner first compares each file of the set with the manifest. If a file does not agree, the run stops.

In a checkout of the repository, the kit is the root folder: `python3 -I conformance/run.py --kit .`.

The one-file conformance test runs with `node --test tests/bundle/bundle.test.mjs`. It builds the same kit modules with an entry that also gives the test driver its validators. The driver runs that build in Node.js. The short contracts for the `resolve` cases come from the kit checkout.

## Options

| Option | Result |
|---|---|
| `--kit FOLDER` | The folder of the kit, with its `src` and `catalog` folders. With no `--validator`, the runner tests this kit. |
| `--bundle FILE` | Load a conformance test bundle in the kit driver. Use with `--kit`. |
| `--validator COMMAND` | The command of a second validator. The runner starts it one time, with no shell. |
| `--since RELEASE` | Run only the cases that have a `since` value of this release or of an earlier release. |
| `--browser FILE` | A Chrome or Chromium program. The kit driver then also runs the cases that need a page. |
| `--kind KIND` | Run only one kind of case. You can give the option more than one time. |
| `--full-text` | Compare the full text of each error. The default compares only the error paths. |
| `--codes` | Also compare error codes in each case that gives them. |
| `--timeout SECONDS` | The time limit of the command. The default is 120. |
| `--set NAME` | The folder of the set. The default is `v1`. |

## What the runner compares

From release 1.0.0, the path of a validator error is stable, and the words after the path are not. [The schema guide](../catalog/schema/README.md#error-paths) gives the grammar of a path.

- By default, the runner changes each list of error texts to the sorted list of its paths, in the expected answer and in the answer of the command. Then it compares the two answers. Thus the words and the order of the errors do not count. The number of errors for each path counts.
- With `--full-text`, the runner compares the full texts in their order. The kit tests use this mode, because the two validators of the kit give the same texts. A second validator can have different words.
- With `--codes`, the runner compares the code for each error in a fill, contract, short contract or Arrange case. It pairs each path with its code before sorting. With both `--codes` and `--full-text`, it compares the texts and the codes in their order. A case without expected codes keeps its usual comparison.
- The runner compares each other value as JSON data. The order of the keys of an object does not count.

## The cases

Each case has a `name` and a `since` key. `since` is the release that added the case. These rules apply to the set:

- A minor release adds cases. It does not change the expected result of an earlier case.
- A security fix can change the expected result of a case. The case then gets a `changed` key with the release, and the changelog lists it.
- `resolved.json` has no cases. It holds the full form of each contract of the kit catalog of the release that the manifest names.

In `arrange/bound-values.json`, a case with the key `page` takes its `catalog` and its `surface` from that page in `pages`, and each other case takes them from the file.

The runner makes one request for each case. The `kind` of the request tells what the validator must do.

| Kind | File | Keys of the request | Keys of the answer |
|---|---|---|---|
| `fill` | `catalog/fills.json` | `catalog`, `fill` | `errors` |
| `contract` | `catalog/contracts.json` | `catalog`, `contract` | `errors` |
| `short` | `catalog/short.json` | `catalog`, `contract` | `resolved`, `errors` |
| `resolve` | `catalog/resolved.json` and the kit catalog | `contract` | `resolved`, `errors` |
| `envelope` | `envelope/envelopes.json` | `envelope`, optional `options` | `result` |
| `stream` | `envelope/streams.json` | `events` | `result` |
| `record` | `queue/records.json` | `record` | `state` |
| `arrange` | `arrange/arranges.json` and `arrange/bound-values.json` | `catalog`, `surface`, `arrange` | `errors` |
| `compose` | `compose/composes.json` | `catalog`, `surface`, `compose` | `errors` |
| `action` | `action/receipts.json` | `binding`, `events` | `requests`, `states` |
| `action` | `action/elements.json` | `fill`, `binding`, `events` | `requests`, `states` |
| `action` | `action/edits.json` | `request` | `accepted` |
| `catalog` | `catalog/digests.json`, and `catalog/manifest.json` with `catalog/resolved.json` | optional `contracts` | `digest` |

- `fill`: validate `fill` against the contracts in `catalog`. `errors` is the list of the errors.
- `contract`: validate `contract` as a contract in the full form. `catalog` holds the contracts that it can refer to.
- `short`: get the full form of `contract`. If the short form has errors, `resolved` is `null` and `errors` holds them. If not, `resolved` is the full form, and `errors` holds the errors of the full form against `catalog`.
- `resolve`: get the full form of `contract`, which is one contract file of the kit catalog. `errors` holds only the errors of the short form. This kind needs `--kit`.
- `envelope`: read `envelope` with the catalog of the kit. If the request has `options`, give them to the reader, for example `{"requireActor": true}`. `result` is the envelope that the reader gives.
- `stream`: read `events` with the catalog of the kit. `result` has the keys `runs`, `messages`, `ignored` and `errors`.
- `record`: open an offline queue on a store that holds only `record`, for the principal of the record and with no connection. `state` is the state of the entry that the queue shows: `queued` for a record that stays a pending action, and `unreadable` for a record that the queue does not send. A record with rich text of the contract version `0.1.0` stays `queued`, because an earlier kit stored that version.
- `arrange`: check the arrange fill `arrange` against the surface declaration `surface` and the contracts in `catalog`. `errors` is the list of the errors. The [tree contract](../docs/contracts/tree.md) gives the rules.
- `compose`: check the compose tree `compose` against the surface declaration `surface` and the contracts in `catalog`. `errors` is the list of the errors. The [tree contract](../docs/contracts/tree.md#compose) gives the rules. The kind is new in release 1.3.0 and experimental.
- `action`: do the events on an action, or check the typed edits of a request. [Action cases](#action-cases) gives the format. The kind is new in release 1.6.0.
- `catalog`: calculate the digest of `contracts`, which maps each name to a contract in the full form. [The catalog manifest](../docs/contracts/catalog-manifest.md#the-digest) gives the serialization. `digest` has 64 lowercase hexadecimal digits. A request with no `contracts` asks for the digest that the kit gives for its own catalog. The runner sends that request only with `--kit`. The digest of `resolved.json` belongs to the release of the set. The kind is new in release 1.6.0.

A validator that does not have a reader for a kind cannot pass that kind. Select the kinds that it has with `--kind`.

## Action cases

These cases have the exact form of a request and the rules of a receipt. A service, an adapter or a second kit can use them as data, with no browser. [The catalog guide](../catalog/README.md#the-request-and-the-receipt) gives the rules.

### Events

`events` is a list of objects. `do` names the event.

| `do` | Other keys | What occurs |
|---|---|---|
| `press` | | The person presses the action control: the button of an action button, or the submit button of a form. |
| `confirm`, `dismiss` | | The person presses the confirm button or `Cancel` in the confirm step. |
| `change` | `field`, or `row` and `column`, and `value` | The person gives a value as text. In a form card and in a data grid, this opens the editor of the field or of the cell and does not save. |
| `edit-type` | `type`, and `field` in a form | The person selects an edit type. |
| `save` | `field`, or `row` and `column` | The person saves the open editor of a form card or of a data grid. |
| `no-receipt` | | The wait time of the current try ends with no receipt. |
| `retry`, `cancel` | | The person presses `Retry` or `Cancel` of a pending action. If the element does not show the control, the event does nothing. |
| `receipt` | `receipt` | The application gives the receipt to the element. |

### Answer

- `requests` has each request in the order in which the element sent it.
- `states` has the state after each event: `default`, `confirm`, `pending`, `done`, `error` or `refused`. `error` is the state that shows `Not done`. `refused` is the state of an element that does not show its fill.

An id, a key and a time are different in each run. Thus a case has these names in their place, in the requests and in the receipts:

- `try-1` is the `id` of the first request, `try-2` is the `id` of the second request.
- `key-1` is the first `key`, `key-2` is the second different `key`. Two requests with `key-1` are two tries of one action.
- `time` is a time in the form that an edit has, for example `2026-11-15T09:30:00.000Z`.

Each other `id` or `key` in a receipt is the text that the case gives.

### Typed edit cases

`request` has `arguments` and `edits`. `accepted` is `true` if the edits agree with the rules. If a case in the file has `copies`, the runner makes that number of arguments and edits from the first edit, so the request has the full lists.

### Run the cases

The kit driver runs `receipts.json` and `edits.json` in Node.js. A case of `elements.json` needs the elements of the kit in a page, so the runner needs `--browser`:

```sh
python3 -I conformance/run.py --kit . --kind action --browser /path/to/chrome
```

The driver gives the page to the browser from a server on `127.0.0.1`. With no `--browser`, the runner does not run these cases and says so in `skipped`. `tests/browser/action-cases.html` runs the same cases in the browser check of the kit. The runner sends each case to a second validator.

### The rules and their cases

Each rule has a case that obeys it and, if the rule can refuse something, a case that breaks it.

| Rule | Cases |
|---|---|
| A press sends one request with the tool and the bound arguments, and the state is `pending`. | `receipts.json`: a press sends the tool and the bound arguments. `elements.json`: a button sends its request and shows done after the receipt. |
| A pending action sends no second request. | `receipts.json`: a second press of a pending action sends nothing. `elements.json`: a second submit of a pending form sends nothing; a grid sends the next cell after the receipt. |
| A receipt needs the id of a try, the key of the action, or both. | `receipts.json`: a positive receipt with the id of the try gives done; a positive receipt with the key of the action gives done; a positive receipt with the id and the key gives done; a receipt with a different id leaves the action pending; a receipt with a different key leaves the action pending; a receipt with the key in the place of the id leaves the action pending; a receipt with no id and no key leaves the action pending. |
| If a receipt has an id and a key, both must match. | `receipts.json`: a positive receipt with the id and the key gives done; a receipt with the id of the try and a different key leaves the action pending; a receipt with the key of the action and a different id leaves the action pending. |
| `ok` is `true` or `false`. `true` gives `done`, and `false` gives `error`. | `receipts.json`: a positive receipt with the id of the try gives done; a positive receipt with the key of the action gives done; a positive receipt with the id and the key gives done; a negative receipt gives error; a receipt with no ok leaves the action pending; a receipt with ok as a text leaves the action pending; a receipt with ok as a number leaves the action pending. `elements.json`: a button sends its request and shows done after the receipt; after a negative receipt, the next submit is a new action with the same old value; a form card shows done after the receipt. |
| `message` is a text of 200 characters maximum. `reference`, `service` and `code` are texts of 80 characters maximum. | `receipts.json`: a receipt with a message of 201 characters leaves the action pending; a receipt with a message that is not a text leaves the action pending; a receipt with a reference of 81 characters leaves the action pending; a receipt with a service of 81 characters leaves the action pending; a receipt with a code of 81 characters leaves the action pending; a receipt with a negative result and a message of 201 characters leaves the action pending; a receipt with each text at its limit gives done; the limit of a message counts characters and not UTF-16 code units. |
| A refused receipt leaves the action pending. | `receipts.json`: a receipt with a different id leaves the action pending; a receipt with a different key leaves the action pending; a valid receipt after a refused receipt gives done. `elements.json`: a button with a receipt for a different action stays pending. |
| A receipt with no pending action has no effect. | `receipts.json`: a receipt before the press has no effect; a second receipt has no effect. |
| A retry keeps the key and has a new id. It sends the same arguments and edits. | `receipts.json`: a retry keeps the key and has a new id; two retries keep the key; a receipt for the retry gives done. `elements.json`: a button retries with the same key; a retry of a form sends the same edits; a retry of a cell sends the same edit. |
| A receipt for an earlier try, or after the wait time, is valid. | `receipts.json`: a receipt for an earlier try gives done; a receipt after the wait time gives done. |
| Only an action with no receipt after the wait time has `Retry` and `Cancel`. | `receipts.json`: a retry before the wait time ends sends nothing; a cancel before the wait time ends does nothing; a cancel after the wait time ends the action. |
| After a cancel, a receipt has no effect, and the next press is a new action with a new key. | `receipts.json`: a cancel after the wait time ends the action; a receipt with the id after a cancel has no effect; a receipt with the key after a cancel has no effect; a press after a cancel is a new action; a receipt of a canceled action does not complete the next action. |
| A field list is valid only with `ok: false`, and names each sent field or cell one time. | `elements.json`: a field list that names a sent field gives error; a field list that names two sent fields gives error; a field list that names a field with no value in the request leaves the form pending; a field list that names a bound argument leaves the form pending; a field list that names one field two times leaves the form pending; a field list with no entry leaves the form pending; a field list with a message of 201 characters leaves the form pending; a field list with a code that is not a contract name leaves the form pending; a field list on a positive receipt leaves the form pending; a field list that names the sent cell gives error; a field list that names a different cell leaves the grid pending. |
| A confirm step sends the action only after the confirm button. | `elements.json`: a button sends nothing before the confirm button; a button sends after the confirm button; a button sends nothing after a dismissed confirm step; a form sends after the confirm button. |
| An edit closes the confirm step of a form. | `elements.json`: an edit closes the confirm step of a form and sends nothing. |
| An editable form sends the value of each field that a person can edit, and no value of a disabled field. | `elements.json`: a form with no typed names sends each value and no edits; a form sends the values that did not change; a form does not send the value of a disabled field. |
| A form refuses a fill that does not agree with the title, the labels, the names and the typed names of the binding. | `elements.json`: a form refuses a fill with a different title; a form refuses a fill with a field label that the binding does not give; a form refuses a fill with a field name that the binding does not give; a form refuses a fill with a typed field that the binding does not make typed; a form refuses a fill with no typed mark on a typed name. |
| A receipt confirms only the values of its request. An edit during the wait or after `done` needs a new request. | `elements.json`: after done, the old value is the value of the request; an edit during the wait needs a new save. |
| A form card sends only the changed fields, and sends nothing with an open editor or with no change. | `elements.json`: a form card sends only the changed field; a form card with no change sends nothing; a form card with an open editor sends nothing; a form card with the old value again sends nothing. |
| A data grid sends each saved cell as one action with `row`, `column` and `value`, one at a time. | `elements.json`: a grid sends a saved cell as one action; a grid sends nothing for a save of the same value; a grid sends nothing for a value of the wrong type; a grid sends the next cell after the receipt. |
| A changed typed value needs an edit type. With no type, no request goes out. | `elements.json`: a typed form edit with a changed value and the type judgment; a typed form edit with a changed value and the type correction; a typed form edit with a changed value and the type override; a typed form edit with a changed value and no type; a typed edit of a form card has its type; a typed edit of a form card with no type sends nothing; a typed edit of a cell has its row and its type; a typed edit of a cell with no type sends nothing. |
| A request of a binding with typed names has `edits` with one edit for each changed typed value. A value that did not change has no edit. | `elements.json`: a typed form edit with a changed value and the type judgment; a typed form edit with a changed value and the type correction; a typed form edit with a changed value and the type override; a typed form with no change has an empty list of edits; a change of a field that is not typed has no edit; a typed value that is the old value again has no edit; a typed edit of a form card has its type; a form card with typed names and a different change has no edit; a typed edit of a cell has its row and its type; a column that is not typed has an empty list of edits. |
| A request of a binding with no typed names has no `edits`. | `elements.json`: a form with no typed names sends each value and no edits; a form card sends only the changed field; a grid sends a saved cell as one action. |
| `old_value` is the value that the control showed from the fill, or the value of the last request with `ok: true`. | `elements.json`: the old value of a long text has the line breaks of the control; after done, the old value is the value of the request; after a negative receipt, the next submit is a new action with the same old value. |
| A change of only the edit type during the wait needs a new request with the new type and the same old value. | `elements.json`: a change of only the edit type during the wait sends the edit again. |
| A typed edit has the revision token in `base_revision`. A different changed value has it in `base_revisions`. | `elements.json`: a form has the token of a typed edit in the edit and the token of a different change in the map; a form with no change sends no token; a typed edit of a cell has the token of the cell; a cell with no typed edit has the token in the map. |
| An edit has each of its keys and no other key. | `edits.json`: one edit with each key; an empty list of edits; an edit with no field; an edit with no type; an edit with no old_value; an edit with no new_value; an edit with no actor; an edit with no time; an edit with an unknown key; edits that are not a list; an edit that is not an object. |
| An edit names one argument of the request, one time. | `edits.json`: one edit with each key; two edits of two arguments; two edits of one argument; an edit of a field that is not an argument. |
| `type` is `judgment`, `correction` or `override`. | `elements.json`: a typed form edit with a changed value and the type judgment; a typed form edit with a changed value and the type correction; a typed form edit with a changed value and the type override. `edits.json`: an edit with the type correction; an edit with the type override; an edit with an unknown type. |
| `actor` is a person with an id of 1 to 128 characters. | `edits.json`: an editor id of 128 characters; an agent as the actor; an actor with an empty id; an actor with an id of 129 characters; an actor with no type; an actor with an unknown key; an actor as a text. |
| `time` is an ISO 8601 time in UTC. | `edits.json`: an edit with a time with an offset; an edit with a time with no milliseconds; an edit with a date with no time; an edit with a time that does not exist. |
| `new_value` is the value of the argument, and it is not the old value. | `edits.json`: a new value that is not the argument; a new value that is the old value; a list as the old value and the new value. |
| `old_value` is a value that a request can send. | `edits.json`: a list as the old value and the new value; an old value with no data; an old value that is a plain object; an old value that is unknown and a new value that is an answer. |
| `binding` is a name of 1 to 40 characters. `base_revision` is a text of 1 to 128 characters. | `edits.json`: an edit of a bound value with its token; an edit with a binding with a capital letter; an edit with a binding of 41 characters; an edit with an empty token; an edit with a token of 129 characters; an edit with a token that is a number. |
| An edit with `row` is the only edit, and it agrees with `row`, `column` and `value` of the arguments. | `elements.json`: a typed edit of a cell has its row and its type. `edits.json`: an edit of a cell; an edit of a cell that was empty; an edit of a cell in a different row; an edit of a cell in a different column; an edit of a cell with a different value; an edit of a cell with the same value; an edit of a cell with a second edit; an edit of a cell for a request with no cell; an edit of a cell with a list as the old value. |
| An edit of a repeated group names its operation, its item and its field, and agrees with the list of the request. | `edits.json`: a change, an addition and a removal of an item; an edit of a group with no operation; an unknown operation; a change of an item with no field; a change of a field that the item does not have; a change of an item that is not in the list; a change with a value that is not in the list; a change with the same value; two changes of one field of an item; a change of an added item; an addition with the type correction; an addition of an item that is not in the list; an addition with a value that is not in the list; a removal of an item that is in the list; two removals of one item; a removal with the type override; a removal and a change of one item; a change of a field with the name of a bound value; an edit of an item of a field that is not a group. |
| A request has 400 edits maximum. | `edits.json`: 400 edits; 401 edits. |

## The surface snapshots

The files in `v1/surface/` are snapshots of the stable surface. The runner does not send them to a validator. They list part names, token names, refusal text, exports, validation error codes and the keys of the kit texts.

In the repository, `python3 -B tools/surface.py` compares the snapshots with the kit, and `tests/test_surface.py` runs the same check. The check fails if a listed item is not in the kit, has a new name or has a different guardrail value. These changes need a major release. The check also fails for a new item, until `python3 -B tools/surface.py --write` adds it to the snapshot. The tool never removes an item.

## The format of a second validator

The runner starts the command one time. It writes each request as one line of JSON on the standard input of the command, and then it closes the input. The command writes one line of JSON on its standard output for each request. The lines can come in a different order.

A request has the keys `id` and `kind`, and the keys of its kind:

```json
{"id": "catalog/fills.json#3", "kind": "fill", "catalog": {"...": "..."}, "fill": {"component": "...", "version": "...", "data": {}}}
```

An answer has the same `id` and the keys of the answer of its kind:

```json
{"id": "catalog/fills.json#3", "errors": ["data.title: a required field is missing"]}
```

In code mode, also give one `errorCodes` entry for each text in `errors`, in the same order. Use an empty list for a coded case with no errors. The [validation contract](../docs/contracts/composition.md#validation-error-codes) gives the permitted codes.

```json
{"id": "catalog/fills.json#3", "errors": ["data.title: supply the title"], "errorCodes": ["missing-required"]}
```

These rules apply to the command:

- End each answer with a line feed. Do not put a line feed inside an answer.
- Give one answer for each request, and no other line on the standard output. Write messages for a person on the standard error.
- Exit with the code 0. A different code stops the run.
- One case has a number that is larger than the range of a 64-bit float. The request has it as `1e999`. The expected answer refuses the value, because it is not a finite number.

`tests/conformance_validator.py` in the repository is an example. It answers with the Python validator of the kit tools.

## For a maintainer

- Add a case to the file of its kind, with a `since` key that names the next release. Add an envelope case in `v1/envelope/generate.py`, then run `python3 -B conformance/v1/envelope/generate.py --write`.
- Do not change the expected result of an earlier case, apart from a security fix.
- After each change of a file of the set, write the manifest again: `python3 -B conformance/run.py --write-manifest`. `tests/test_conformance.py` and `tools/build.py` fail if the manifest is not current.
- The manifest names the release that the set goes out with. To change it, give the release: `python3 -B conformance/run.py --write-manifest 1.3.0`. When you prepare a release, give the manifest the version of that release. The release workflow stops if the manifest names a different release than the tag.
- A new part, token, export, validation code or text key changes a snapshot in `v1/surface/`. Run `python3 -B tools/surface.py --write`, then write the manifest again.
- A change of a catalog contract changes `v1/catalog/resolved.json`. Thus it changes this folder, and it is a level 1 change.
- `make check` runs the set against the kit and against the Python validator. `tools/build.py` writes the conformance archive, and the byte check covers it.
