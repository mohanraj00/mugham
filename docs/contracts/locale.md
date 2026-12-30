# Locale

This page gives the rules of `setLocale`, of the kit text table and of the numbers and the dates. [Set a locale](../guides/operations/set-a-locale.md) gives an example. [Kit texts](texts.md) lists each key with its English text.

## What has a key

A kit text is a text that the kit writes and a person reads, for example the label `Retry`, the state `Pending` or the sentence of a refusal. The page can give a translation for each key in the list.

These texts have no key, and the kit never translates them:

- the texts of a fill, a binding, a source and a receipt, because the page, the model or the service owns them;
- the errors for a developer, also in the details of a refusal, the correction lines and the brief of a model;
- the names of components, columns, time zones and file types.

## The call

`setLocale(locale, { texts, timeZone })` sets the language of the kit texts and the form of the numbers and the dates in the document. It does not change the `lang` attribute of the page.

1. Call `setLocale` before `define`. An element in the markup shows its texts at `define`.
2. Give all the translations in one call. A second call before the first kit text replaces the locale and the full table.
3. To use a different locale, load the page again. After the kit showed a text from the list, a call causes a `TypeError`.
4. If the page does not call `setLocale`, each text is in English, and the kit adds no element and no attribute for the language.

The locale must be a valid language tag of 255 characters or less, for example `de-DE`. A replay record has the same limit. The kit does not read the language of the browser or of the page.

## The table

`texts` is an object with a key and its translation. The kit checks the full table first. One error refuses the full call with a `TypeError` that gives each key with an error. The check for equal state labels runs only after the table has no other error, so a corrected table can give a second error.

- A key must be in the list. A key that the kit no longer shows stays in the list.
- A translation is plain text of 1 to 300 characters. It has no markup, no control character and no direction mark. `approval.approve` and `approval.reject` have a maximum of 40 characters, the limit of an action button. `common.yes`, `common.no` and `common.no_value` have a maximum of 80 characters, the limit of a category in a chart.
- A translation has a minimum of one letter or digit, if the English text has one.
- A translation has each placeholder of the English text, for example `{name}`, and no other placeholder. Each placeholder is in the text one time only. The order can change.
- A text with a count is an object with the plural forms of the locale, for example `{ one, other }`. The form `other` is necessary. Each other form can leave a placeholder out.
- The labels of the states of one thing are different, and also the labels and the accessible names of controls that show together. The kit compares them in upper case, with no extra space, no invisible character and no punctuation at the end. The check includes the English text of a key with no translation. In a set with a count, the check compares each plural form, and it ignores each number. The list below gives the sets.
- The label of an actor type is not the start or the end of the label of another type, unless a letter, a mark or a digit is next to it. The kit compares the labels in the form of the rule above. For example, the kit refuses `Agent` for a person with `Agent IA` for an agent, because a person with the name `IA Tray` then looks like the agent `Tray`. It also refuses `Person` with `Person, A` or `Person-A`. It accepts `人` with `人工知能`.
- A text that has the placeholder `{type}` has a character between two placeholders.

A key with no translation shows the English text.

Each line has the keys of one set:

- `action.pending`, `action.done`, `action.not_done`
- `actor.human`, `actor.agent`, `actor.system`
- `author.human`, `author.agent`, `author.system`
- `approval.approved`, `approval.pending`, `approval.rejected`
- `approval.awaiting`, `approval.confirm_approve`, `approval.confirm_reject`, `approval.approved`, `approval.rejected`, `approval.unavailable`, `action.pending`, `action.not_done`
- `approval.approve`, `approval.reject`
- `diff.added`, `diff.removed`, `diff.changed`, `diff.unchanged`
- `diff.count_added`, `diff.count_removed`, `diff.count_changed`, `diff.count_unchanged`, `diff.no_changes`
- `diff.before`, `diff.after`
- `replay.full`, `replay.partial`, `replay.refused`
- `action.pending`, `action.not_done`, `queue.unreadable`
- `action.retry`, `action.cancel`, `queue.dismiss`, `upload.remove`
- `action.retry_name`, `action.cancel_name`, `queue.dismiss_name`, `upload.remove_name`
- `action.cancel`, `form.save`
- `action.cancel`, `rich_text.link_apply`
- `card.expand`, `card.collapse`
- `card.expand_name`, `card.collapse_name`
- `card.expand_all`, `card.collapse_all`
- `nav.previous`, `nav.next`
- `nav.previous_name`, `nav.next_name`
- `field.minimum`, `field.maximum`
- `field.minimum_name`, `field.maximum_name`
- `field.start_date`, `field.end_date`
- `rich_text.paragraph`, `rich_text.heading_one`, `rich_text.heading_two`, `rich_text.heading_three`, `rich_text.bullets`, `rich_text.numbers`, `rich_text.quote`, `rich_text.code_block`, `rich_text.strong`, `rich_text.emphasis`, `rich_text.code`, `rich_text.link`
- `grid.changed`, `action.pending`, `action.not_done`
- `grid.changed`, `action.pending`, `action.not_done`, `field.state_invalid`, `field.state_proposed`, `field.state_stale`
- `form.changed`, `action.pending`, `action.not_done`, `field.state_invalid`, `field.state_proposed`, `field.state_stale`
- `action.pending`, `upload.uploading`, `action.done`, `action.not_done`
- `source.ready`, `source.stale`, `source.empty`, `source.error`
- `check.pending`, `check.passed`, `check.failed`, `check.unknown`
- `service.up`, `service.refused`, `service.unreachable`
- `run.pending`, `run.running`, `run.done`, `run.failed`
- `run.pending`, `run.in_progress`, `run.done`, `run.failed`, `run.skipped`
- `nav.done`, `nav.current`, `nav.later`
- `form.judgment`, `form.correction`, `form.override`
- `field.on`, `field.off`
- `common.yes`, `common.no`
- `table.ascending`, `table.descending`
- `upload.to_upload`, `upload.uploading_files`, `upload.no_receipt`, `upload.done_files`, `upload.not_done_files`
- `queue.count_pending`, `queue.count_not_done`, `queue.count_unreadable`, `queue.none`
- `table.sorted_ascending`, `table.sorted_descending`
- `copy.copied`, `copy.not_copied`

A key that ends in `_name` gives the accessible name of a control. Put the visible label of the control in the name, with the same words. Then a person who uses speech can say the label. The kit does not check this rule. Translate the two keys together, for example `upload.remove` and `upload.remove_name`. If only one has a translation, the other is in English.

## The display

With a locale, the kit shows each kit text in an element with the attributes `lang` and `dir`. An English text in a page with a different locale has `lang="en"`. A value of the page in a kit text shows in a `bdi` element, so its direction does not change the order of the kit text. An accessible name is plain text. A tooltip shows the accessible name of its control, so it is also plain text with no language. In a locale that goes from right to left, the name has isolate characters around each value, also in an English text.

The kit stores and sends its own texts in English, and it translates them only at the display. These places keep an English text:

- the state and the events of an action, and the entries of the offline queue, also the label of a decision in an approval queue;
- the reason of a source that has no data;
- the label and the details of the run steps, also in a replay record;
- the fallback texts and the errors of the message reader.

A text of the page or of a service in such a place shows as it is, with one exception. If it is exactly equal to a kit text of the same place, the kit shows the translation, because the meaning is the same.

## Numbers and dates

With a locale, the kit shows a number, a date and an amount in the form of the locale. The page gives the format of a value in code. A fill cannot set a format, a currency or a time zone.

| Type | Format | Raw value | In `de-DE` |
|---|---|---|---|
| `number`, `integer` | none | `1234.5` | `1234,5`, with no grouping, because a number such as `2026` can be a year |
| `number`, `integer` | `number` | `1234.5` | `1.234,5` |
| `number`, `integer` | `percent` | `0.07` | `7 %` |
| `number`, `integer` | `currency`, with `currency: 'EUR'` | `1234.5` | `1.234,50 €` |
| `date` | none or `date` | `2026-12-01` | `01.12.2026` |
| `text` | `date-time` | `2026-12-01T23:30:00Z` | `02.12.2026, 00:30:00 MEZ`, with `timeZone: 'Europe/Berlin'` |

The page gives a format in these places:

- A column of a source: `{ name: 'fee', type: 'number', format: 'currency', currency: 'EUR' }`.
- A field of a registered contract, with the same two keys. The element of the component shows the value with `formatValue(data.fee, CONTRACT.data.fee)`. The brief and the tool schema tell the model the meaning of the format, for example that `0.07` is 7 %.

`currency` is a code of 3 capital letters. It is necessary with the format `currency`, and each other format refuses it. If `formatValue` gets a `type`, it refuses a format that the type does not have.

These rules apply to each format:

- The kit does not round a value. `1234.567` in EUR shows 3 decimals.
- `timeZone` of `setLocale` is the name of a time zone, for example `Europe/Berlin`. The default is `UTC`. An unknown name causes a `TypeError`. A date with no time has no time zone, so its day never changes.
- The calendar is the Gregorian calendar, unless the locale names a calendar, for example `th-TH-u-ca-buddhist`.
- A number in a translated kit text has the form of the locale. An English kit text keeps its digits.

The kit shows the raw text in these conditions:

- The page has no locale, or the browser has no data for the locale.
- The text of the number has an exponent, for example `1e-7`, or more than 20 decimals.
- The year is before 1000, the date does not exist, or a date and time has no offset.
- A date and time has a part of a second that is not zero, for example `23:30:00.5`.

### Values that stay raw

A format changes only the text that a person sees. These values never have a format:

- the values that sort, filter, group and page use, and the keys of rows;
- the arguments of an action, the request of a cell, the row of a follow-up and the source rows of a replay record;
- the value of an input and of a form line, and the limits in the error of an input;
- a bound value, the cells of a table with no source, and the value of a `fact`, because the page or the model gives them as text.

A replay record keeps the `format` and the `currency` of each column next to the raw values ([replay](replay.md#the-locale)).

To show a bound value in the form of the locale, call `formatValue` after `setLocale`, and give the result as the `value` of the binding. That value is a text for a person. A replay record keeps the value that the page gave to the binding, so it then has this text and not the raw number.

With a locale, a chart value with the format `percent` or `currency` shows with no `units`, because the column gives its meaning. If such an amount shows its raw text, the currency code of the column comes after it, for example `1e-7 EUR`. Each other value keeps `units`. The title of the axis has no `units` if each series has one of these two formats. The ends of the axis have a format only if each series has the same one.

Use the result of `formatValue` only as a text for a person. Do not compare it, and do not store it as the data of your application. It can have invisible direction marks, and it can change with the version of the browser.

## Right to left

The page sets `dir` on its document, and the kit follows it. The left and right arrow keys go in the direction that a person sees. A code block and the plot of a chart go from left to right in each language.

## Compatibility

- A key name, its placeholders and its plural type are stable from release 1.3.0. A later release can add a key. The English words of a key can change, but not the words of a refusal in a page with no locale.
- `setLocale`, `kitTexts` and `formatValue` are experimental, and also the keys `format` and `currency` of a source column and of a number field.

## Add a kit text

1. Add the key and the English text to `src/locale/texts.json`, in the order of the keys. Use a full sentence or a full label. Do not make a text from parts.
2. Show the text with `t('<key>', values)` from `src/locale.js`.
3. If the labels of two states show in the same place, or if two controls show together, add their keys to `STATE_SETS` in `src/locale.js` and to the list on this page.
4. Run `python3 -B tools/texts.py --write`, `python3 -B tools/surface.py --write` and `python3 -B conformance/run.py --write-manifest`.

`tests/test_texts.py` finds most new texts in `src/` that have no key, but not each one. For example, it does not find the label `OK`. Two lists in `tools/texts.py` give the exceptions:

- `NO_KEY` gives each file with texts that no person reads, the number of these texts and the reason. Change the number only for such a text.
- `STORED` gives the files that keep an English sentence in the source, because they cannot import the table. The check compares each sentence with the table.
