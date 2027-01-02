# Contract format 2

This folder is a level 1 path. It holds the format of a component contract and the format of a fill. The owner merges each change.

From release 1.0.0, the [compatibility statement](../../docs/COMPATIBILITY.md) tells which parts of these formats are stable. The [conformance set](../../conformance/README.md) holds the shared cases of the two validators.

- [contract.schema.json](contract.schema.json): the shape of a contract in the full form, which is format 2.
- [short.schema.json](short.schema.json): the shape of a contract in the short form, which is format 3, and the shape of the defaults file.
- [defaults.json](defaults.json): the defaults of the catalog for the short form.
- [fill.schema.json](fill.schema.json): the outer shape of a fill. A fill is the data that a model, a service or an application sends for one component.
- [manifest.schema.json](manifest.schema.json): the shape of the [catalog manifest](../../docs/contracts/catalog-manifest.md) of a release, which a build tool reads.
- `tools/catalog.py` validates each contract and each fill, and it checks the catalog manifest. The rules below that a JSON schema cannot give are in that tool.

A contract file has the short form or the full form. The short form states only what is special about a component, and a resolver gives its full form. Each rule of the "Contract" section and of the "Fill" section applies to the full form. [Short form](#short-form-format-3) gives the defaults and the override rules.

## Contract

A contract is one JSON file in `catalog/`, for example `catalog/card.json`. The file name is the component name and `.json`. The full form of a contract declares these items:

| Key | Content |
|---|---|
| `format` | `2` in the full form. |
| `name` | The component name, in lower case with hyphens. |
| `version` | A version with three numbers, for example `1.0.0`. |
| `kind` | `primitive` or `component`. |
| `description` | One sentence about the component. |
| `deprecated` | Optional. A text that marks the component as deprecated and names its replacement. See "Deprecation marks". |
| `field` | Optional. Use `true` if the component follows the [field protocol](../../docs/guides/contracts.md#field-protocol). An absent flag or `false` leaves the component out of an editable form. |
| `ai_content` | `true` if the component can show content from a model. Then the contract must declare a required authorship slot. |
| `page_only` | Optional. Use `true` if only page code can fill the component. See "Page-only components". |
| `slots` | Optional. The provenance slots: `authorship`, `citation` or the two. Each slot has the `required` key. See "Slots". |
| `parts` | Optional. The part names that a page can use in `::part()` rules. See "Parts". |
| `data` | The data fields. Each field has a type, a label and the `required` key. |
| `exactly_one` | Optional. A list of one group of 2 or 3 optional field names. A fill gives exactly one field of the group, for example `[["rows", "source"]]`. |
| `states` | The states of the component: `default`, `empty`, `loading`, `disabled`, `confirm`, `pending`, `done`, `error`, `refused`, `expanded`, `collapsed` or `open`. A component shows `confirm` while a person decides on a confirm step. A collapsible card or an accordion uses `expanded` and `collapsed`. A dialog or drawer uses `open` while it is modal. A menu, tooltip or toast uses `open` while its popover shows. |
| `tokens` | The design tokens that the component uses. |
| `accessibility` | The role, the accessible name (not for the role `none`), the keys, and support for forced colors and reduced motion. |

### Parts

The `parts` list has at most 40 items. Each item has three keys, and the optional key `deprecated`.

- `name` gives one name from a `part` attribute or a name that the component exports from a nested element. Use only lower-case letters, digits and hyphens, with at most 40 characters. Use each name only once in a contract.
- `description` gives the use of the part in 1 to 300 characters.
- `guardrail` is `true` if a page must keep the part visible when the component shows it. Use `false` for other parts.

The short form copies the list to the full form. A contract can omit the key or use an empty list. A fill has no `parts` key. The [theme guide](../../docs/guides/theme.md#declared-parts) lists the parts and the rules for page styles.

### Deprecation marks

A contract, a part and a data field can have the optional key `deprecated`. Its value is a text of 1 to 300 characters. The text tells that the item is deprecated and names the replacement, for example `Use the field title.`

- The mark changes no behavior. The two validators accept a fill of a deprecated component and a value of a deprecated field. The component shows a deprecated part as before.
- The short form copies the mark to the full form.
- `python3 -B tools/theme_parts.py path/to/theme.css` warns about a style sheet that uses a deprecated part or the old name of a renamed token.
- The item stays until the next major release. The [compatibility statement](../../docs/COMPATIBILITY.md#deprecation) gives the steps of a deprecation.

### Field types

| Type | Value in a fill | Limits |
|---|---|---|
| `text` | A string. The kit always shows it as text, never as markup. | `max_length` is necessary. `min_length` is optional. Use `format: "name"` for a name of up to 40 characters. Start with a lower-case letter. Use lower-case letters and digits, with single underscores between groups. Use `format: "date-time"` for a date and time with an offset. The fill check does not read this time. |
| `number` | A number. | `minimum` and `maximum` are optional. `format` is optional: `number`, `percent` (0.07 is 7 %) or `currency`. `currency` is the code of 3 capital letters, only and always with the format `currency`. [Numbers and dates](../../docs/contracts/locale.md#numbers-and-dates) gives the rules. |
| `integer` | An integer. | The same keys as `number`. |
| `number-or-pair` | A finite number or an array of two finite numbers. | A field of this type can be editable. |
| `boolean` | `true` or `false`. | |
| `date` | A calendar date as `YYYY-MM-DD`. | The date must exist. `format: "date"` is optional and changes nothing: each date has this format. |
| `enum` | One string from `values`. | |
| `list` | An array of items. An item is a scalar field, a record or a component field. | `max_items` is necessary. Use `min_items` for a lower limit and `unique_items` to require distinct items. An optional list of text items can state `columns_of: {field, skip}`, where `field` names a `source` field and `skip` is 0 or 1. Then the list goes only with that field, and it has one item for each source column after the first `skip` columns. For example, a `chart` gives one series label for each column after the first. |
| `record` | An object with the scalar fields declared in `fields`. | For list items only. Include each required field. Each key must be in `fields`. |
| `follow_up` | A follow-up reference: `{ followUp, label }`. The page binds the follow-up with `bindFollowUp`. The fill gives only the id and the label. | The fill check reads only the shape: the two keys, an id of 1 to 64 letters, digits, `.`, `_` or `-` that starts with a letter or a digit, and a label of 1 to 80 characters. The element checks the binding. [docs/guides/adaptive.md](../../docs/guides/adaptive.md#attach-a-follow-up-to-a-row-or-a-card) gives the rules. |
| `source` | A bound data source: `{ source, columns, view }`. The page binds the source in code. The fill gives the source name, the shown columns and an optional start view. | `operations` is necessary: 1 to 5 of `sort`, `filter`, `group`, `expand` and `page`. The view can use only these operations. A value that looks like an expression, a formula or a function name is refused. [docs/guides/adaptive.md](../../docs/guides/adaptive.md#bind-a-data-source) gives the shapes. |
| `component` | A fill of the named component. | `name` names one component. `names` names 2 to 12 components, and the fill can be of each of them. Each named component must be in the catalog. Use `field: true` in place of `name` or `names` to accept components whose contracts declare `field: true`. |

A field with `editable: true` is a form input. A component field cannot be editable.

### Model text and bound values

A top-level field of the type `text`, `number`, `integer`, `number-or-pair`, `boolean`, `date` or `enum` can declare two optional keys. A `list` of texts, dates or numbers can also declare them. The keys are stable from the next release. Releases 1.3 to 1.5 had them as experimental keys of a `text` field.

| Key | Value |
|---|---|
| `model_text` | `false`: a model fill cannot give a literal in this field. It gives only a value that the page bound, as `{ "bind": "<name>" }`. An absent key or `true` permits model text, as in release 1.2. |
| `bind` | `{ "label": "<field>", "meanings": ["<meaning>", ...] }`: the field can take a value that the page bound. `label` names a different top-level `text` field of the same contract, which shows the label of the binding. In place of `label`, a cell of a grid has `"label_of": "column"`: the label of its column must be equal to the label of the binding. A `bind` has exactly one of `label` and `label_of`. `meanings` is an optional list of 1 to 20 lowercase names. The page can give a list for a region in its place. |

A field with `model_text: false` needs `bind`, because it can take nothing else. With a bound value, the `label` field of the binding is optional, and if the fill gives it, it must be equal to the label of the binding. [The catalog README](../README.md#bind-points) lists each field of the kit that declares `bind`. No field of the kit declares `model_text`, so each one still takes model text, until a page bounds it. [The adaptive screens guide](../../docs/guides/adaptive.md#bind-a-checked-value) gives the binding of the page and the checks. A binding can also give the [source kind](../README.md#source-kinds) of its value.

#### Typed bound values

A binding has the display text `value`. The optional key `data` gives the same value with the type of the field. The display text must give the typed value again in exactly this form:

| Type of `data` | Display text in `value` | Example |
|---|---|---|
| Text, or a date as text | The same text | `2027-03-01` for `"2027-03-01"` |
| Number | A decimal number with no space, no group separator and no unit | `80.00` for `80` |
| Boolean | `true` or `false` | `true` for `true` |
| Pair of numbers, or list of texts | The items in their order, with a comma and one space between two items | `10, 20` for `[10, 20]` |

These are the rules:

1. The kit checks the form when the page gives the values. A binding with a `data` that the text does not give causes a `TypeError`.
2. A field gets its value by its type:

   | Type of the field | The value of the field |
   |---|---|
   | `text`, `enum` | The display text |
   | `date` | `data`, or the display text if the binding has no `data` |
   | `number`, `integer`, `number-or-pair`, `boolean`, `list` | `data`, which is necessary |

3. The value must fit each field that accepts its meaning: its type, its limits and the rules of its control. For example, a `time-field` needs a valid time, a date range needs its start before its end, and a `field` takes no line break. A value that does not fit causes a `TypeError`.
4. The control shows the value of the field in its own form. For example, a `number-field` shows `80` for the text `80.00`. The unit is in the key `unit` and not in the text.
5. The text has 1 to 200 characters. Thus an empty list, an empty text and a longer text cannot be a bound value. An item with a comma and a space is not permitted in a list.

### Actions

A contract declares no action, and a fill names no action. The application binds the tool, the arguments and the confirm step in code. Thus a model cannot select a tool. [The catalog README](../README.md#actions) is the one description of the action model.

Format 1 had an `actions` block in a contract and an `actions` list in a fill. They had no effect, so format 2 removes them. A fill with an `actions` key is refused.

### Slots

A slot tells where the content of a fill comes from. A contract declares each slot that its fill can have:

```json
"slots": { "authorship": { "required": true }, "citation": { "required": false } }
```

| Slot | Value in a fill | Limits |
|---|---|---|
| `authorship` | The actor that wrote the content: `type`, `id` and an optional `name`. `type` is `human`, `agent` or `system`, as the actor of the [message envelope](../../docs/contracts/envelope.md). | `id` has 1 to 128 characters. `name` has 1 to 80 characters. |
| `citation` | The source of the content: `source`, the name of the source, and `locator`, an address of the source. | `source` has 1 to 120 characters. `locator` is an `https:` address of 2000 characters maximum, with no user name, no space and no control character. |

The kit shows each filled slot as text, for example `Author: agent agent-check (Checker)` and `Source: Synthetic loan rules`. The kit shows the locator as text too, and makes no link. The kit shows the parsed form of the locator, with the ASCII form of the host. The locator opens only after a person clicks the `Open source` button. Then the element sends a cancelable `mu-open` event with the locator. If the application does not cancel the event, the browser opens the locator in a new tab with no opener and no referrer. A slot value is never markup.

The authorship in a fill is a claim of its sender, and a model can send a false claim. Thus each element has an `actor` property. The application or the thread sets it to the trusted actor, for example the actor of the envelope. A fill cannot set it. The element refuses a fill with an authorship slot if no actor is bound, or if the `type`, the `id` or the `name` of the authorship is not the bound actor. A fill can leave out the `name`, and then the kit shows only the type and the id. Thus the kit never shows the content of an agent as the content of a person. The validator `fillErrors` and the envelope reader do not know the trusted actor, so they do not check this rule. `authorErrors(fill, actor)` in `src/render/validate.js` checks it. `mu-card-grid` gives its actor to each card.

Only the outer fill has slots. A component field takes the slots of its outer fill, so a nested fill with a `slots` key is refused. The required slots of a contract apply only when its fill is the outer fill. `mu-card-grid` gives its slots to each card, so each card shows them.

A contract with `ai_content` set to `true` must declare the authorship slot with `required` set to `true`. Thus a fill of such a component always names the actor of its content.

### Page-only components

A contract with `page_only` set to `true` has data that a model must never write, for example the data that a person agrees to. The kit refuses such a component in each place that takes model output: a part of an envelope, a region or an area of a surface, and `mount`. `describe`, `toolSchema` and `brief` give no schema and no text for it. Page code creates the element and sets its fill. `validateFill` still checks the data against the contract, and its result does not say who wrote the fill.

### Rules in tools/catalog.py

1. The `name` agrees with the file name.
2. The states include `default`.
3. A component with the role `none` has no accessible name. Each other role needs one. If the accessible name comes from a field, that field is a required text field.
4. Each lower limit is at most its upper limit. This applies to length, item count and number limits.
5. Each named component reference points to a contract in the catalog. The named references cannot form a cycle. A component reference with `field: true` is checked against the catalog when the validator reads a fill.
6. If `ai_content` is `true`, the contract declares the authorship slot with `required` set to `true`.
7. In the short form, each `size` names a size of the defaults file.
8. In the short form, a list of `states` or `tokens` has the `+` mark on each item or on no item.
9. Each part name occurs only once in a contract.
10. A field with `model_text` set to `false` declares `bind`.
11. Only a top-level field declares `bind`, and its type is `text`, `number`, `integer`, `number-or-pair`, `boolean`, `date`, `enum`, or `list` with items of the type `text`, `date` or `number`. Its `label` names a different top-level `text` field of the contract, which does not declare `bind`. That label field is not in an `exactly_one` group, and no other `bind` names it. A `bind` with `label_of` has no `label`.
12. A contract with `page_only` has `ai_content` set to `false` and no `field` key, and no other contract refers to it.

## Short form (format 3)

The short form is a second way to write a contract. It omits each value that is equal to a default. A resolver adds the defaults and gives the full form, which is format 2. The registry, the validator, the elements and the tests read only the full form. Thus the short form changes no rule for a fill and no behavior of the kit.

A contract with no `format` key, or with `format` set to `3`, has the short form. A contract with `format` set to `2` has the full form, and it stays valid. Each contract in `catalog/` has the short form. `register` accepts the two forms for an application contract.

The resolvers are `resolve` in `tools/catalog.py` and `resolveContract` in `src/render/resolve.js`. `conformance/v1/catalog/short.json` shows that the two give the same full form and the same errors. The full form has the key order of [contract.schema.json](contract.schema.json).

### Defaults of the catalog

[defaults.json](defaults.json) holds the defaults. A short contract needs only `name`, `description` and `data`. These three keys have no default.

| Key | Default | Override |
|---|---|---|
| `version` | `1.0.0` | A stated value replaces the default. |
| `kind` | `component` | A stated value replaces the default. |
| `ai_content` | `true` | A stated value replaces the default. |
| `page_only` | Absent. | A stated `true` stays in the full form. |
| `slots` | The `authorship` slot with `required` set to `true`. | Only a contract with `ai_content` set to `true` gets the default slot. A stated slot adds to the default slot. A stated `authorship` slot replaces it. |
| `states` | `["default"]` | A stated list replaces the default list. If each item has the `+` mark, the items extend the default list. |
| `tokens` | `["color.text", "color.border", "type.body"]` | The same as `states`. |
| `accessibility` | The role `none`, no keys, and `forced_colors` and `reduced_motion` set to `true`. | Each stated key replaces the default of that key. |

`"states": ["+expanded", "+collapsed"]` gives `["default", "expanded", "collapsed"]`. `"states": ["default", "empty"]` replaces the default list. A list with the `+` mark on only some items is refused.

### Defaults of a field

- `required` is `false` if a field does not state it. In the `items` of a list, `required` is `true` if the item does not state it.
- `label` comes from the key if a field does not state it. Each `_` becomes a space, and the first letter becomes a capital letter. The key `date_label` gives the label `Date label`. The `items` of a list use the key of the list.
- A text field can state `size` in place of `max_length`. If a field states the two, `max_length` wins. An unknown size name is refused.

| `size` | `max_length` |
|---|---|
| `short` | 40 |
| `line` | 80 |
| `title` | 120 |
| `summary` | 200 |
| `long` | 2000 |

### Example

This is a contract in the short form:

```json
{
  "name": "seed-tray",
  "description": "A tray of seedlings with its label and a note about its stage.",
  "data": {
    "label": {"type": "text", "required": true, "size": "line"},
    "stage_note": {"type": "text", "size": "summary"}
  },
  "states": ["+empty"]
}
```

This is its full form:

```json
{
  "format": 2,
  "name": "seed-tray",
  "version": "1.0.0",
  "kind": "component",
  "description": "A tray of seedlings with its label and a note about its stage.",
  "ai_content": true,
  "slots": {"authorship": {"required": true}},
  "data": {
    "label": {"type": "text", "label": "Label", "required": true, "max_length": 80},
    "stage_note": {"type": "text", "label": "Stage note", "required": false, "max_length": 200}
  },
  "states": ["default", "empty"],
  "tokens": ["color.text", "color.border", "type.body"],
  "accessibility": {"role": "none", "keyboard": [], "forced_colors": true, "reduced_motion": true}
}
```

### Upgrade from the full form

1. Remove the `format` key.
2. Remove `version`, `kind`, `ai_content`, `states` and `tokens` if the value is equal to the default. Remove a slot and an `accessibility` key if it is equal to the default.
3. If a list of `states` or `tokens` starts with the default list, keep only the other items and put the `+` mark on each of them.
4. In each field, remove `required` and `label` if the value is equal to the default. Replace `max_length` with `size` if a size has that value.
5. Run `make check`.

`python3 -B tools/catalog.py --resolved` prints the full form of each catalog contract, one contract on each line. `conformance/v1/catalog/resolved.json` holds that output, and a test compares the two key for key. The file started as the exact content of the catalog before the short form. After a change to a contract, write the file again and read its diff:

```sh
python3 -B tools/catalog.py --resolved > conformance/v1/catalog/resolved.json
python3 -B conformance/run.py --write-manifest
```

The second command writes the manifest of the conformance set again.

A test also refuses a catalog file that states a default.

## Fill

A fill has the keys `component`, `version` and `data`, and the optional key `slots`. It has no other key.

- `component` names a contract in the catalog. If no contract has that name, the kit refuses the fill and shows the refusal.
- `version` agrees with the version of the contract. [The fill version](#the-fill-version) gives the rule.
- `data` has only declared fields. Each required field is present. Each value agrees with its field.
- `slots` has only the slots that the contract declares. If the fill is the outer fill, each required slot is present. A nested fill has no `slots` key.
- A fill never contains markup, style or script. The validator does not read a string as markup. The kit shows each text value as text.

The validator gives each error with a path, for example `data.title`. It does not change a fill.

### The fill version

A version has three numbers: the major version, the minor version and the patch number. These rules match the `version` of a fill to the `version` of its contract:

- For a contract of major version 1 or more, the major version of the fill must be equal to the major version of the contract. The minor version of the fill must not be larger than the minor version of the contract. The patch number does not count.
- For a contract of major version 0, the fill version must be equal to the contract version.

| Contract version | Valid fill versions | Refused fill versions |
|---|---|---|
| `1.2.0` | `1.0.0`, `1.1.4`, `1.2.0`, `1.2.9` | `1.3.0`, `2.0.0`, `0.1.0` |
| `0.1.0` | `0.1.0` | `0.1.1`, `0.2.0`, `1.0.0` |

A contract increases its minor version when it gets a new optional field. Thus a fill that was valid stays valid. The rule also applies to each nested fill. Each catalog contract of the kit has the version `1.0.0`, which is the default of the short form.

The `fill` helper of `src/kit.js` sets the version from the contract. `toolSchema` gives the current version of the contract as the only value of `version`, so a model sends the current version. The error of a refused version has the path `version`.

### Error paths

Each error of the two validators is one text: a path, then a colon and a space, then words for a person. An example is `data.items[1].id: must be unique`. The path is stable from release 1.0.0. The words after the path can change in a minor release. In a test, compare the path and not the full text.

The path is the text before the first colon and space. This is its grammar:

```text
path  = root / step *( "." step / index )
root  = "(fill)" / "(contract)"
step  = key / cut-key
index = "[" number "]"
```

- `root` is the path of an error about the full fill or the full contract, for example `(fill): must be an object`.
- `key` is a key of the fill or of the contract. The first step of a fill error is `component`, `version`, `data` or `slots`, or a key that the fill must not have.
- `index` is the position of an item in a list. The first position is 0.
- A nested fill adds its steps to the path of its field, for example `data.cards[0].data.due`.
- `cut-key` is the first 40 characters of a longer key, then `...`. A declared name has 40 characters at most, so only a key that the contract does not declare can be cut.

An error for a key that the contract does not declare can have that key in its path. Such a key comes from the input and can contain each character. If it contains a colon and a space, the path ends before them. The error for an unknown key below a path names the key in the words, for example `slots: unknown key stamp`.

The envelope reader gives its errors in the same form, for example `actor.type: must be human, agent or system` and `events[1]: no run is active`. `tests/test_conformance.py` checks the form of each expected error of the conformance set. `conformance/run.py` compares the paths by default, and the full texts with `--full-text`.
