# Upgrade to release 1.0.0

This guide is for an application, an adapter or a service dashboard that uses release 0.9.0. Release 1.0.0 is the first stable release. The [compatibility statement](COMPATIBILITY.md) tells which items are stable from this release.

If you use a release before 0.9.0, first do the upgrade steps of each later release up to 0.9.0. The first paragraph of each entry in the [changelog](../CHANGELOG.md) gives them. The entries `0.7.0`, `0.8.0` and `0.9.0` give the steps from 0.6.0 to 0.9.0.

Release 1.0.0 removes no item of release 0.9.0. One change needs work in most applications: the version of each fill.

## 1. Pin the release

1. Pin release 1.0.0 with its tag and its commit.
2. Get the two assets of the release: the kit archive `mugham.tar` and the conformance archive `mugham-conformance-1.0.0.tar`.
3. Compare the SHA-256 of each asset with its SHA-256 file.
4. If your service worker lists kit files for offline use, change its cache version. No kit file is new since 0.9.0.

## 2. Read the compatibility statement

Read the [compatibility statement](COMPATIBILITY.md) and its list of stable items. Use only stable items in code that must stay correct across minor releases. A provisional item can change in a minor release, and the changelog lists each change.

## 3. Change the version of each fill

Each catalog contract now has the version `1.0.0`. In release 0.9.0 it was `0.1.0`. A fill with the version `0.1.0` is refused for a catalog component.

1. Change the `version` of each fill of a catalog component from `0.1.0` to `1.0.0`. This applies to each fill that a model, a service or an adapter gives.
2. Change each nested fill also, for example each card of a card grid and each node of a rich text value.
3. If your application keeps fills, for example the messages of a thread history, change the stored fills or change each fill when you read it.
4. Code that makes fills with the `fill` helper or with a kit of `createKit` needs no change. The helper sets the version from the contract.
5. Give each agent a new tool schema from `toolSchema`. The schema gives the version `1.0.0`.

From release 1.0.0, this work is not necessary again for a minor release. A fill agrees with a contract of major version 1 or more if it has the same major version and a minor version that is not larger. [The schema guide](../catalog/schema/README.md#the-fill-version) gives the rule with examples.

## 4. Check the contracts of your application

The default version of a contract in the short form is now `1.0.0`. It was `0.1.0`.

- If a contract of your application states no version, its version is now `1.0.0`. Change its fills to `1.0.0`, as in step 3. The contract then uses the new match rule.
- To keep the version `0.1.0`, state `"version": "0.1.0"` in the contract. A contract of major version 0 keeps the exact match: the fill version must be equal to the contract version.
- A contract that states its version needs no change.

A contract, a part and a data field can now have the optional key `deprecated`. Use it when you replace an item of your own contract.

## 5. Check the API of your service

A rich text value in an action has the version of the rich text contracts in each node. An editor of release 1.0.0 sends the version `1.0.0`.

- If your API checks the version of a rich text value, accept `1.0.0`.
- Accept `0.1.0` also in an action that a device queued before the upgrade. The offline queue sends such an action with its stored values.

The request and the receipt of an action do not change.

## 6. Check the page styles

1. Run `python3 -B tools/theme_parts.py path/to/theme.css` on each style sheet. The check warns about a rule that can hide a guardrail part, about a deprecated part and about the old name of a renamed token.
2. Use only the declared parts and the exported parts in `::part()` rules. `conformance/v1/surface/parts.json` lists them. The [theme guide](guides/theme.md#declared-parts) gives the same list.
3. Set only the token names of `conformance/v1/surface/tokens.json`. The token names and the page attributes are stable. The token values are provisional.
4. Do not select an element inside a shadow root in a different way. The DOM inside a shadow root is provisional, apart from the declared parts.

## 7. Check the tests of your application

- The refusal sentence, the next step and the label `Technical details` do not change from 0.9.0. They are now stable, and a test can match them. `conformance/v1/surface/refusal.json` holds the texts.
- Match the path of a validator error, not the full text. The path is the text before the first colon and space, for example `data.title`. The words after the path can change in a minor release. [The schema guide](../catalog/schema/README.md#error-paths) gives the grammar.
- The error of a refused fill version has new words for a contract of major version 1 or more. Its path stays `version`.

## 8. The offline queue

- Version 1 records stay valid. A device needs no migration.
- Pending actions go out after the upgrade. A record with rich text of the contract version `0.1.0` stays valid in the queue.
- The queue options, the send function and the store methods do not change.

## 9. The data source

The data source does not change.

## 10. Run the conformance set

Run the conformance set of release 1.0.0 against the kit, and against each adapter and each second validator that you have. [The conformance guide](../conformance/README.md) gives the steps.

```sh
python3 -I conformance/run.py --kit mugham
```

## 11. Read the changelog

Read the entry `1.0.0` of the [changelog](../CHANGELOG.md). From release 1.0.0, each entry lists the deprecated items under `Deprecated` and the security fixes under `Security`.
