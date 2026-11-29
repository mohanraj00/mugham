# Security review of the release candidate of 1.0.0

This record is the full security review of the kit before the stable release. Issue: [#207](https://github.com/mohanraj00/mugham/issues/207). It is row C3 of the maturity bar: no P0 or P1 finding can be open at the stable tag.

| Item | Value |
|---|---|
| Release candidate | `main` at `de23bd649cd8d5c15f2f9782eb4c521f17be1353` |
| Date | 2026-11-28 |
| Review of record | The Codex security review of the release candidate. It gave findings F1 to F9. |
| Finding check | A Claude Code session read the cited code of each Codex finding at the release candidate and gave a verdict. |
| Added findings | An earlier pass of the same Claude session gave four findings that Codex did not give: #233 to #236. |
| Earlier review | [#15](https://github.com/mohanraj00/mugham/issues/15), before release 0.5.0 |
| Result | 0 P0, 1 P1, 2 P2, 9 P3 |

The reviews used only the files of this commit. This record changes no code. Each finding has its own issue in milestone v1.1.

## Severity scale

- **P0**: an attacker can run script, steal data or send an action that a person did not make, with the default configuration.
- **P1**: the same result with a configuration that the documents permit, or a break of a principle of the constitution in the default configuration.
- **P2**: a weakness that helps an attack, for example a display that can deceive a person or one event that stops the thread, with no direct break of a boundary.
- **P3**: defense in depth, a gap between the code and its contract, or a duty of the application that the kit can make easier.

## Threat model

### Assets

- The page of the application: its DOM, its script context and its origin.
- The decision of a person: what the person reads before a press, and the action that the press sends.
- The identity of each actor: a person, an agent or the system.
- The availability of the thread.
- The pending actions of a person on the device, the arguments of each action, and the credentials that the application adds at the time of each try.
- The release archive that a consumer copies into an application.

### Trust levels

| Source | Trust |
|---|---|
| Page code of the application: bindings, `perform`, `send`, `actorFor`, registered contracts and elements, page style and tokens | Trusted. The application owns it. |
| The transport of the application and the history of the application | Trusted only as far as the application makes it trusted. |
| Model output, tool output and document text: fills, stream events, text, links, locators, image URLs | Untrusted data. |
| Clipboard and drop data in the rich text field | Untrusted data. |
| Receipts of the service | Untrusted for their shape. Trusted for the decision, because the service decides. |
| IndexedDB records of the queue | Untrusted for their shape. A different version of the kit or a different person can have written them. |
| The local build workspace and the Git tag of a release | Trusted. The owner makes the release. |

### Attacker goals

1. Put markup, style or script into the page from untrusted data.
2. Make a person open a destination that the person did not read.
3. Show the content of one actor as the content of a different actor.
4. Make an action show as done before the receipt, or send an action that the person did not start.
5. Send the pending action of one person with the credentials of a different person.
6. Make the page or the queue stop with very large or very deep data.
7. Change the release archive between the source and the consumer.

Out of scope: the API of the application or the service, the sign-in, the transport, and code of a registered application element. The constitution gives these to the application.

## Paths and checks

### 1. The renderer (`src/render/`, the envelope, the thread and the components)

Checks done:

- A search of `src/` for each markup, script and address sink, for example `innerHTML`, `insertAdjacentHTML`, `DOMParser`, `eval`, `new Function`, `href`, `src`, `window.open` and `style`. Each result was read.
- `el()` permits a fixed list of attribute names, with no event handler, no `href`, no `src` and no `style`. Data goes into text nodes only.
- Each CSS sheet interpolates only constants of the kit. Layout values select fixed tokens from an enum.
- The one parser of markup is the inert `DOMParser` of a paste or a drop in the rich text field. The field builds its content again from a fixed list of elements, with no `href`. `tests/test_sinks.py` permits only this line.
- The validator: unknown keys, the depth limit, the key count limits, the length limits before a copy, and own-property checks. The regular expressions of the kit were timed on long crafted input with no slow case.
- Links: the rich text link checks the scheme policy of the page at render time and again at the click, shows the parsed URL, and opens it with `noopener,noreferrer`. Probes confirmed the refusal of credentials in the URL, of `http:` by default, and of a mail link with a query.
- Breadcrumbs accept only a relative path or an `https:` URL with a DNS host. Probes confirmed the refusal of script schemes, network-path forms, IP hosts, non-ASCII hosts, and control or space characters.
- Images: the list of origins is empty by default. The element checks the URL again before it loads the image, and it sends no referrer.
- Citations open only an `https:` URL with no credentials. See #233.
- Envelope and stream: limits on parts, text, messages, runs and stream data. An actor cannot change in a replaced snapshot. Errors from page hooks are not shown. See #234, #237 and #238.
- Card authorship: an agent message cannot bind a person as the author of a card.

### 2. The actions (`src/actions/`, the action controls and the thread)

Checks done:

- The application gives the binding. The fill cannot select the tool. Bound arguments take precedence over editable values.
- A bound confirm step must pass before the kit makes a request. A pending or confirm element stays on the page when a new snapshot comes. See #239.
- The state shows `done` only after a receipt with `ok: true` that matches a pending key or the id of one of its tries. Retry keeps the key and makes a new id.
- `serviceHandler`: probes confirmed the refusal of dot segments, encoded dot segments, network-path forms and sibling prefixes of the base path. The base cannot have credentials. A 3xx or 5xx status gives no receipt. See #240 and #241.
- The upload checks the name, type, size and count only. Its document tells the API to check each file again.

### 3. The offline queue and the service worker (`src/offline/`)

Checks done:

- Records: the full shape, the keys, the size limit, the version, the principal, and a screen of argument names for likely credentials. A record of a different principal stays hidden and is never sent. See #235 and #242.
- Replay: one try at a time, in order, with the same key and a new id. Web Locks stop a second page from taking a record that the first page can still update. See #243.
- Cross-person safety: `send` gets the principal. The contract tells the application to compare it with the active session.
- Service worker: only listed files of the same origin, read with no credentials and with no redirect. The cache name has the scope and the version. The worker uses the cache only after a network failure on a listed GET. It keeps no API response and sends no action.

### 4. The theme and token input

Checks done:

- No fill, stream event or receipt can set a token, a CSS custom property or a page attribute. The only `style` writes in `src/` use constants or checked numbers.
- `tools/tokens.py` limits each token value to a short set of characters when it writes `tokens.css`.
- Page overrides are page code. `tools/theme_parts.py` warns about a page rule that hides a guardrail part.

Result: no finding.

### 5. The release tools and the release archive

Checks done:

- `build.py` reads only files that Git tracks under its inputs. It refuses a symbolic link and a file that is not regular at the file path. Each member has fixed metadata. See #244.
- One build of the release candidate was inspected. `mugham.tar` has 148 regular files under `mugham/`. `mugham-conformance-1.0.0.tar` has 16 regular files under `conformance/`. No member has an absolute path or a `..` part. No member is a test, a tool, an example, a screenshot or a credential. Two builds gave the same bytes.
- The release workflow pins each action to a full commit SHA, keeps no credentials in the checkout, and builds two times. It stops before the upload if the conformance archive does not name the release of the tag.
- `catalog.py` reads only the files of the repository, and its JSON reader refuses duplicate keys. `conformance/run.py` runs only the command that the consumer gives, with no shell. See #236.

## Ledger

| Source | Finding | Verdict | Final severity | Reason for the severity | Issue |
|---|---|---|---|---|---|
| Codex F1 | Message actor and stream events | Part duplicate. The default actor part is #234. The delta and end part is confirmed and new. | P1 for the delta and end part. The default actor part stays P3 in #234. | With `actorFor` set, the host turns on the actor check for principle 3. But a second writer in one stream can still put text under the byline of a different actor. A later change of the hook coverage changes the stable contract, so the fix must come before the stable tag. The PR review raised this finding from P2. | [#234](https://github.com/mohanraj00/mugham/issues/234), [#237](https://github.com/mohanraj00/mugham/issues/237) |
| Codex F2 | Validation of a very large snapshot | Confirmed | P2 | One large snapshot with many invalid nested values stops the stream reader, and the thread reads no later event. It is availability only. | [#238](https://github.com/mohanraj00/mugham/issues/238) |
| Codex F3 | Envelope at the time of dispatch | Confirmed | P3, lowered from P2 | `perform` gets the newest envelope as context, but the tool and the arguments stay those that the person confirmed. It needs a host that uses the context envelope for a decision. | [#239](https://github.com/mohanraj00/mugham/issues/239) |
| Codex F4 | Redirect of an action transport | Confirmed | P3, lowered from P2 | The documented transport follows redirects, but only the bound service, which is trusted, can send the redirect. No fill or envelope data can start it. | [#240](https://github.com/mohanraj00/mugham/issues/240) |
| Codex F5 | Receipt body limit | Confirmed | P3 | The helper reads the full body before the limit check. It needs a service that sends a large body. | [#241](https://github.com/mohanraj00/mugham/issues/241) |
| Codex F6 | Typed edits in the queue | Confirmed | P3 | The queue does not check the required fields and the type set of an edit. It needs a bad record of the same principal or host code. | [#242](https://github.com/mohanraj00/mugham/issues/242) |
| Codex F7 | Queued refusal fields | Confirmed | P3 | The queue drops `service` and `code` from a refusal, against its contract. The action still shows `Not done`, so the state stays honest. | [#243](https://github.com/mohanraj00/mugham/issues/243) |
| Codex F8 | Release upload at a `v0.9.0` tag | Not real | None | `v0.9.0` is already released at a different commit. The next tag is `v1.0.0`, which matches the conformance manifest. The workflow stop on a wrong tag is the intended gate. | None |
| Codex F9 | Build input through a linked parent folder | Confirmed | P3 | The build follows a symbolic link on a parent folder of a tracked file. It needs control of the local workspace. A release from CI builds from a clean checkout. | [#244](https://github.com/mohanraj00/mugham/issues/244) |
| Claude | Citation host | Confirmed | P2 | A citation shows the Unicode host of its locator, but the button opens the ASCII form. A host can look like a trusted host. | [#233](https://github.com/mohanraj00/mugham/issues/233) |
| Claude | Default actor check | Confirmed | P3 | With no `actorFor`, the thread accepts the actor that the envelope states. The duty is documented, but the default fails open. | [#234](https://github.com/mohanraj00/mugham/issues/234) |
| Claude | Queue record age | Confirmed | P3 | A queue record has no age limit. An old action goes out with no new confirmation when the same person signs in again. | [#235](https://github.com/mohanraj00/mugham/issues/235) |
| Claude | Release archive origin | Confirmed | P3 | The checksums are in the same release as the archives. A consumer cannot verify the origin of an archive. | [#236](https://github.com/mohanraj00/mugham/issues/236) |

Totals: 0 P0, 1 P1 (#237), 2 P2 (#233, #238), 9 P3 (#234 to #236, #239 to #244). F8 is not real.

#237 (P1) must be fixed before the stable tag.

## Risks that stay

These are not findings. The constitution or `SECURITY.md` gives them to the application or to the service.

- A link can go to any `https:` host. The kit shows the destination and opens it only after a press. It cannot verify the destination of a redirect.
- A new snapshot can change the values of a form in the default state before a person presses Save. A bound confirm step stays open across snapshots. Use it for an action with a high risk.
- The credential screen of the queue reads argument names only, not values.
- The kit cannot authenticate a receipt. The service decides, and the kit shows the result.
- Code of a registered application element can write to the DOM.

## Conclusion

The review of record and the check of each finding found no P0 finding on the release candidate. The PR review of this record raised the delta and end part of F1 to P1. Thus the security row C3 blocks the stable tag until #237 is fixed. #237 is in milestone v1.0. The P2 and P3 findings wait for milestone v1.1.
