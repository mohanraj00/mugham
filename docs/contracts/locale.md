# Locale

This page gives the rules of `setLocale` and of the kit text table. [Set a locale](../guides/operations/set-a-locale.md) gives an example. [Kit texts](texts.md) lists each key with its English text.

## What has a key

A kit text is a text that the kit writes and a person reads, for example the label `Retry`, the state `Pending` or the sentence of a refusal. The page can give a translation for each key in the list.

These texts have no key, and the kit never translates them:

- the texts of a fill, a binding, a source and a receipt, because the page, the model or the service owns them;
- the errors for a developer, the correction lines and the brief of a model.

Not all kit texts have a key yet. A kit text that is not in the list shows in English.

## The call

`setLocale(locale, { texts })` sets the language of the kit texts in the document. It does not change the `lang` attribute of the page.

1. Call `setLocale` before `define`. An element in the markup shows its texts at `define`.
2. Give all the translations in one call. A second call before the first kit text replaces the locale and the full table.
3. To use a different locale, load the page again. After the kit showed a text from the list, a call causes a `TypeError`. A kit text with no key does not cause this error.
4. If the page does not call `setLocale`, each text is in English, and the kit adds no element and no attribute for the language.

The locale must be a valid language tag, for example `de-DE`. The kit does not read the language of the browser or of the page.

## The table

`texts` is an object with a key and its translation. The kit checks the full table first. One error refuses the full call with a `TypeError` that gives each key with an error. The check for equal state labels runs only after the table has no other error, so a corrected table can give a second error.

- A key must be in the list. A key that the kit no longer shows stays in the list.
- A translation is plain text of 1 to 300 characters. It has no markup, no control character and no direction mark.
- A translation has a minimum of one letter or digit, if the English text has one.
- A translation has each placeholder of the English text, for example `{name}`, and no other placeholder. The order can change.
- A text with a count is an object with the plural forms of the locale, for example `{ one, other }`. The form `other` is necessary. Each other form can leave a placeholder out.
- The labels of the states of one thing are different. The kit compares them in upper case, no extra space and no invisible character. The set is `action.pending`, `action.done` and `action.not_done`, and a second set is `copy.copied` and `copy.not_copied`. The check includes the English text of a key with no translation.

A key with no translation shows the English text.

A key that ends in `_name` gives the accessible name of a control. Put the visible label of the control in the name, with the same words. Then a person who uses speech can say the label. The kit does not check this rule.

## The display

With a locale, the kit shows each kit text in an element with the attributes `lang` and `dir`. An English text in a page with a different locale has `lang="en"`. A value of the page in a kit text shows in a `bdi` element, so its direction does not change the order of the kit text. An accessible name is plain text. In a locale that goes from right to left, the name has isolate characters around each value, also in an English text.

The state of an action, its events and the stored records keep the English sentence of the kit. The kit translates the sentence only at the display. A message of a service shows as the service gave it, with one exception: if the message is exactly equal to a kit sentence of an action, the kit shows the translation of that sentence.

## Compatibility

- A key name, its placeholders and its plural type are stable from release 1.3.0. A later release can add a key. The English words of a key can change, but not the words of a refusal in a page with no locale.
- `setLocale` and `kitTexts` are experimental.

## Add a kit text

1. Add the key and the English text to `src/locale/texts.json`, in the order of the keys. Use a full sentence or a full label. Do not make a text from parts.
2. Show the text with `t('<key>', values)` from `src/locale.js`.
3. Run `python3 -B tools/texts.py --write`, `python3 -B tools/surface.py --write` and `python3 -B conformance/run.py --write-manifest`.

`tests/test_texts.py` finds most new texts in `src/` that have no key, but not each one. For example, it does not find the label `OK`. `tools/texts.py` gives the files with texts that have no key yet.
