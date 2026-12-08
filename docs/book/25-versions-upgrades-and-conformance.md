# Chapter 25. Versions, upgrades and conformance

A developer plans to install a new kit release. The loan desk still has a saved card with the earlier contract version and can still have requests in its offline queue. If the upgrade refuses the saved card or cannot read an earlier queue record, the person can lose an answer or leave a renewal waiting. The developer needs a way to check what the release promises and whether the new kit still keeps that promise.

## Read the stable contract

The [stable contract](glossary.md#stable-contract) lists the interface that the release rules protect. It covers such things as the fields of a fill and a receipt, the names of design tokens and documented parts of elements, and the shape of a stored action. The list tells you which features you can use when you plan an upgrade. Other items can change in a minor release. For example, the Compose interface described in chapter 17 is experimental. The [compatibility statement](../COMPATIBILITY.md#the-stable-surface) gives the stable items and the rules.

A patch release can fix a defect or a document. It adds no stable item. A minor release can add an optional component field or a new token name. Removing a stable token name or adding a required field to a component needs a major release. A security fix can refuse input that an earlier patch or minor release accepted. Read the release changes for that exception.

The kit release version and the component's [contract version](glossary.md#contract-version) have different jobs. The release version identifies the kit. A fill's `version` says which component contract it used. From contract major version 1, the major version must match and the fill's minor version must be no larger than the contract's minor version. The patch number does not decide the match. A contract with major version 0 requires an exact match. The rule applies to nested fills too.

## Try a fill from another version

The card in this checkout has contract version `1.1.0`. The same fields can appear in a saved fill labeled `1.0.0`. The kit can check that fill with its newer card contract because the rules allow the earlier minor version. If the fill claims `1.2.0`, that version can use fields or rules the card cannot know. The kit refuses the version even if the fields in that particular fill are familiar.

Copy the chapter 24 page to `25-loan-desk.html` and change the script path. Add the version section inside `main`, after the production section. The element keeps the same actor, title, date and label when the person selects another version.

<!-- source: examples/book/25-loan-desk.html -->
```html
    <section class="loan-group" aria-labelledby="version-heading">
      <h2 id="version-heading">Check a saved fill</h2>
      <label for="fill-version">Fill version</label>
      <select id="fill-version">
        <option value="1.0.0">Earlier minor version</option>
        <option value="1.1.9">Same minor version</option>
        <option value="1.2.0">Later minor version</option>
      </select>
      <mu-card id="version-card"></mu-card>
    </section>
```

Start `25-loan-desk.js` with these imports. The first keeps the checked thread and the rest of the desk. The second gives the script `createKit` so it can make fills with the helper as the author.

<!-- source: examples/book/25-loan-desk.js -->
```js
import './24-loan-desk.js';
import { createKit } from '../../src/kit.js';
```

Keep the `helper` import from chapter 24 next. Create the kit with that actor, find the version selector and card, and give the card the same actor so it can check the fill. Give the card a new fill each time the selected version changes. This uses the same check the earlier card uses when it receives data.

<!-- source: examples/book/25-loan-desk.js -->
```js
const kit = createKit({ actor: helper });
const version = document.getElementById('fill-version');
const card = document.getElementById('version-card');
card.actor = helper;

function showSavedFill() {
  card.fill = kit.outer('card', { title: 'Saved return date', date: '2026-05-06', date_label: 'Due' }, {
    version: version.value,
  });
}
version.addEventListener('change', showSavedFill);
showSavedFill();
```

Open `/examples/book/25-loan-desk.html`. The earlier minor version shows `Due: 2026-05-06`. Select **Same minor version**. The date still shows even though the patch number is `9`.

## Check an upgrade with known results

A [conformance set](glossary.md#conformance-set) gives inputs and expected results for a versioned contract. A runner checks each result against that set. This is a different question from chapter 18. A case for a model answer asks whether the answer meets this desk's needs. A conformance case asks whether an implementation follows the shared contract, for example whether it accepts the earlier fill or reports the correct error path.

The set has a manifest of file hashes. Pin the release, its kit archive and its conformance archive. Use the set of that release to check the kit or a second validator. The runner checks the files against the manifest before it runs the cases. Each case has a `since` value. A minor release can add cases. It keeps the earlier results except when a security fix needs a new result.

From the root of this checkout, run the [checked command](../../examples/book/25-conformance.txt) to use the local kit. It selects fill cases added through release `1.2.0` and asks for error paths and the codes that the cases supply. It needs no network or model. The book test runs this command and checks the report.

<!-- source: examples/book/25-conformance.txt -->
```sh
python3 -I -B conformance/run.py --kit . --kind fill --since 1.2.0 --codes
```

The runner reports that the selected cases passed. The default compares error paths. With `--codes` it also compares the codes in cases that give them. Use `--full-text` only when you need the same words and order of errors. A second validator can use different words for the same stable path and code. For a full upgrade, run the set for the pinned release, then check the application with its own saved data and flows. The [conformance reference](../../conformance/README.md) gives the options. The [upgrade guide](../UPGRADE.md) gives the changes for each release it covers.

Include the queue in that check if your application keeps actions on a device. The conformance set has stored action records as well as fills. Those records let an upgrade test check what the new queue does with actions saved before the change.

## Limits and common errors

Do not change the version of a saved fill just to make it look current. Select **Later minor version** in the desk. The card refuses it. **Technical details** says `card: version: must have the major version 1 and a minor version of 1 maximum`. The book test checks this exact text and both accepted versions. A passing fill check covers that input and contract. It does not test a completed action at your service or the data it returns.

## What you know now

The stable contract gives the rules for changes. The version check tells the kit which fills it can read. The conformance set lets you compare a release or a validator with a record of expected results.

Return to the [contents](README.md) to review a concept or use the [operation pages](../guides/README.md#operations) for the API reference.
