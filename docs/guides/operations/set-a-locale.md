# Set a locale

Release: v1.2.1

## Purpose

Show the texts of the kit in the language of the person. The page gives the translations.

## API call

`setLocale(locale, { texts })` from `src/kit.js` sets the language tag and the translations. Call it one time, before `define`. `kitTexts()` gives the English table, for a translation tool. The two functions are experimental, and the key names are stable.

## Example

<!-- source: tests/browser/locale.js -->
```js
setLocale('de-DE', {
  texts: {
    'action.retry': 'Erneut versuchen',
    'action.retry_name': 'Erneut versuchen: {name}',
    'action.pending': 'Ausstehend',
    'action.no_receipt': 'Es kam keine Quittung zurück.',
    'bound.model_text': 'Modelltext',
    'refusal.reason': 'Dieser Inhalt entspricht nicht den Regeln der Anwendung.',
  },
});
define();
```

## Result

Each kit text with a translation shows in the locale. Each other kit text shows in English with `lang="en"`. The texts of a fill, a binding and a service do not change.

## Errors

An invalid tag, an unknown key, a missing placeholder, markup or two equal labels of one state set cause a `TypeError`. Then the kit keeps no part of the table. A call after the kit showed a text also causes a `TypeError`. Load the page again to change the locale.

[Locale](../../contracts/locale.md) gives each rule. [Kit texts](../../contracts/texts.md) gives each key.
