# Catalog manifest, format 1

The catalog manifest is one JSON file of a release. A build tool of an application reads it and checks each value that the application binds, before a person sees the page. The manifest also has a digest of the catalog, so an application can compare the kit at run time with the kit that its build tool checked.

The file is `catalog/release/manifest.json`, in the repository and in the kit archive. The `manifest.json` of the archive gives its SHA-256. [manifest.schema.json](../../catalog/schema/manifest.schema.json) is the schema. The contract files stay the source of each fact in the manifest.

## The keys

| Key | Value |
|---|---|
| `format` | `1`. |
| `kit` | The release of the kit, for example `1.6.0`. |
| `digest` | An object with `algorithm` (`SHA-256`), `serialization` (`RFC 8785`) and `value`, the digest in 64 lowercase hexadecimal digits. See [The digest](#the-digest). |
| `bound_value` | The limits of the display text of each bound value: `min_length` and `max_length`. |
| `contracts` | An object. Each key is the name of a contract of the release. |
| `actions` | An object. Each key is the name of an action component. |

### A contract

| Key | Value |
|---|---|
| `version` | The version of the contract. |
| `kind` | The kind of the contract, as in [the contract format](../../catalog/schema/README.md). |
| `fields` | An object. Each key is the name of a data field that is editable or that can take a bound value. It is empty for a contract with no such field. |

Each entry of `fields` has the keys of the field in the full form of the contract, with no `label`. These are for example `type`, `required`, `format`, `min_length`, `max_length`, `minimum`, `maximum`, `min_items`, `max_items`, `values`, `items` and `bind`. An absent limit means that the contract has no such limit. The entry also has these keys:

| Key | Value |
|---|---|
| `editable` | `true` if a person can edit the field. Always present. |
| `model_text` | `false` if a fill cannot give a literal. Always present. |
| `limited_by` | For an editable field: the other data fields of the same contract that limit the value in a fill, in alphabetical order. For example, `choices` of a `select-field` holds the permitted values, and `minimum` of a `number-field` is the smallest one. Absent if there is none. |
| `accepts` | Only for a field that holds components: the names of the contracts with a value that the field accepts. |

### An action component

| Key | Value |
|---|---|
| `binding` | The keys that [the action binding](../../catalog/README.md#the-binding) of the component accepts. |
| `accepts` | The names of the kit contracts with a value that a fill can put in the component, in alphabetical order: the fields of a form, or the cells of a grid. Absent if the component has no such value. A form also accepts each registered contract with `field: true`. |

## How to check a declaration

For a value of an application that goes to a field, for example `date-field.value`:

1. Find the entry of the field in `contracts`. If it is not there, a page cannot bind a value to it.
2. For a bound value, the entry has `bind`. For a value of a person, `editable` is `true`.
3. Compare the type and each limit. A bound value also has the limits of `bound_value` for its display text. For example, `long-text-field.value` accepts 10000 characters, and a bound text has 200 characters at most.
4. Compare the value with the values of the fields in `limited_by`, which the application gives in its fill.

The manifest does not hold each rule of a control. For example, a `time-field` needs a valid time. [Typed bound values](../../catalog/schema/README.md#typed-bound-values) gives these rules, and the page checks them when it binds a value.

## The digest

The digest is the SHA-256 of one text. The text is an object that maps the name of each contract to its full form, in the serialization of RFC 8785 (JSON Canonicalization Scheme) and in UTF-8:

- The keys of each object are in the order of their UTF-16 code units. A list keeps its order.
- There is no space and no line break between two tokens.
- A text has the short escapes `\b`, `\t`, `\n`, `\f`, `\r`, `\"` and `\\`. Each other control character below U+0020 has the form `\u00xx` in lowercase. Each other character has no escape.
- A number has the form that ECMAScript gives it. For example, `1.0` is `1` and `0.00001` is `0.00001`.

`conformance/v1/catalog/resolved.json` holds the full form of each contract. Thus a second tool can calculate the digest from that file. The cases of the kind `catalog` in the [conformance set](../../conformance/README.md) check a serialization.

A change of one character in a contract changes the digest, also in a description. Thus a patch release can have a new digest.

## The digest of a running kit

`catalogDigest()` of `src/kit.js` gives a promise of an object with two digests of the contracts in the running kit:

| Key | Value |
|---|---|
| `catalog` | The digest of the contracts of the release. It is equal to `digest.value` of the manifest of that release. |
| `registered` | The digest of the same contracts together with each [registered contract](../../catalog/README.md#application-contracts). With no registered contract, it is equal to `catalog`. |

```js
import { catalogDigest } from 'mugham';

const { catalog } = await catalogDigest();
if (catalog !== PINNED) throw new Error('The kit has a different catalog.');
```

The function uses the Web Crypto API of the browser, which needs a secure context: HTTPS or `localhost`. In a different context, the promise rejects with an `Error`.

The digest shows that the kit has the same contracts. It does not show that the code of the kit is the code of the release, because the running kit calculates the digest. For that, compare the SHA-256 of the files, for example with the `integrity` attribute.

## Stable items

These items are stable from the next release: the place of the file, the format number, each key of this document, the serialization and `catalogDigest()` with its two keys. A minor release can add a key, a contract, a field and a binding key, and can make a limit larger. Thus a tool ignores a key that it does not know. The values come from the contracts, and [the compatibility statement](../COMPATIBILITY.md) gives their rules. The value of the digest is not stable: pin it for one release.
