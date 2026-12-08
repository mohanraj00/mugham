# Set a locale

Release: v1.3.0

## Purpose

Show the texts of the kit in the language of the person. The page gives the translations.

## API call

`setLocale(locale, { texts, timeZone })` from `src/kit.js` sets the language of the kit texts and their translations. Call it before `define`, with all the translations. A second call before the first kit text replaces the full table. `kitTexts()` gives the English table, for a translation tool. With a locale, each number and each date of a source also has the form of the locale. `formatValue(value, { format, currency })` gives the same form for an element of the application. The three functions are experimental, and the key names are stable.

## Example

<!-- source: tests/browser/locale.js -->
```js
setLocale('de-DE', {
  texts: {
    'action.retry': 'Erneut versuchen',
    'action.retry_name': 'Erneut versuchen: {name}',
    'action.pending': 'Ausstehend',
    'action.no_receipt': 'Es kam keine Quittung zurück.',
    'action.service': 'Dienst: {service}.',
    'bound.model_text': 'Modelltext',
    'refusal.reason': 'Dieser Inhalt entspricht nicht den Regeln der Anwendung.',
    'upload.to_upload': { one: '{count} Datei zum Hochladen.', other: '{count} Dateien zum Hochladen.' },
  },
});
define();
```

## Result

Each kit text with a translation shows in the locale. Each other kit text shows in English with `lang="en"`. The texts of a fill and a binding do not change. A text of a service changes only if it is equal to a kit text. A number, a date or an amount shows in the form of the locale. The events and the arguments have the raw value.

## Errors

An invalid tag, an unknown time zone, an unknown key, a missing placeholder, markup or two equal labels of one state set cause a `TypeError`. Then the kit keeps no part of the table. A call after the kit showed a text also causes a `TypeError`. Load the page again to change the locale.

Select labels for the actor types that do not start or end with each other, for example `Employé` and `Agent IA`. Translate a label and its name together, for example `action.retry` and `action.retry_name`.

[Locale](../../contracts/locale.md) gives each rule. [Kit texts](../../contracts/texts.md) gives each key.
