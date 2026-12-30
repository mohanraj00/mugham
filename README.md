<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logos/mugham-lockup-dark.svg">
  <img src="docs/brand/logos/mugham-lockup.svg" alt="mugham" width="224" height="64">
</picture>

# mugham

Release: v1.3.0

Mugham is a UI toolkit for agentic applications: a chat thread for people and agents, cards, action buttons, editable forms and card grids. Developers build the screens of an application from its component catalog, and agents fill the components with data. The page keeps control:

- A model fills only declared components, with data that the contract accepts. It never sends markup, style or code.
- Each message names its actor: a person, an agent or the system.
- The page binds each tool in code. A fill never names a tool.
- An action shows `Done` only after the receipt of your API comes back.

The kit has no runtime dependency and no build step. The name is the Tamil word for "face". Agents and LLMs: read [CONSTITUTION.md](CONSTITUTION.md) and [AGENTS.md](AGENTS.md) first.

## Quickstart

<!-- one-file:start -->
Save this page as `loan.html`. Open it in Chrome or Edge 127, Firefox 138, Safari 18 or a later version. An earlier version can run the online module without its integrity check.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Library loan</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.4.0/dist/mugham.css"
  integrity="sha256-SVxECoqNRfrch72YsC6LUFb6CgROHgJzdRLFkwPnupQ=" crossorigin="anonymous">
<main></main>
<script type="importmap">
{
  "imports": {
    "mugham": "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.4.0/dist/mugham.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.4.0/dist/mugham.js": "sha256-Ao5KjbZ8cogPOA92g8zjqy8j/QV96ZeU+QOOfZxMvWc="
  }
}
</script>
<script type="module">
import { defineComponents, mount, onAction } from 'mugham';
defineComponents();
const card = mount('card', { title: 'Field guide to moss' }, {
  actor: { type: 'agent', id: 'loan-helper' }, parent: document.querySelector('main')
});
onAction(card, (tool) => ({ ok: tool === 'loan.renew', message: 'The service processed the request.' }));
mount('action-button', { label: 'Renew' }, {
  parent: card, slot: 'actions', action: { tool: 'loan.renew', label: 'Renew' }
});
</script>
</html>
```

<!-- one-file:end -->

The card shows `Field guide to moss` and `Author: agent, loan-helper`. Press `Renew`. The button shows `Done: The service processed the request.` The example uses a synthetic service. In your application, return the receipt of your API.

The one-file kit comes with release 1.3.0. For CDN limits, a local copy or an inline page, read the [one-file guide](docs/guides/one-file.md).

The 1.3.0 CDN include uses an import map before the first module script. Use it only if each browser of your application enforces the `integrity` key of the map. The compatibility data lists this support from Chrome and Edge 127, Firefox 138 and Safari 18. The project tests this check only in Chromium. Chrome and Edge 123 through 126 and Safari 17.2 through 17.x ignore the key and run a changed module. If your application supports these versions, do not use the CDN include. Verify a copy of the release files and serve it from the origin of the page, or put the kit inline. If your page has a Content Security Policy, permit the inline import map with a nonce or a hash.

### Run the local examples

Clone the repository and go to its root.

```sh
git clone https://github.com/mohanraj00/mugham.git
cd mugham
```

Start the example server.

```sh
python3 tools/serve.py
```

Open `http://localhost:8000/examples/` in the browser. To build your first page, start with the [tutorial](examples/tutorial/README.md). The guided tour at `http://localhost:8000/examples/tour/` shows more examples. If port 8000 is in use, the server takes a free port and prints its URL. Then use that port in each URL. Each example has a docs panel with the element name, contract keys, events, actions and a sample fill.

The server listens on `127.0.0.1` only. It gives only the files of `src/`, `catalog/` and `examples/`, and the fixture APIs under `/api/`. It starts each API when an example first needs it, and stops each API when it stops. To select the port, use `python3 tools/serve.py --port 8001`. To list each API, its path and its state, use `python3 tools/serve.py --list`. In your application, you can serve `src/` and `catalog/` from the origin of your page.

## Docs

If you are new to the kit, start with the [tutorial](examples/tutorial/README.md). You write a loan desk in nine steps, and each step has a check. Read the [book](docs/book/README.md) for the concepts and their reasons. Use the [operation pages](docs/guides/README.md#operations) as the reference for API calls, examples and errors. The guides show how to build a page, and a check runs their code.

- [Include the kit in a page](docs/guides/one-file.md): the CDN include, its limits and the inline kit.
- [Contracts](docs/guides/contracts.md): what a contract declares, how the kit refuses a fill, and how to register an application contract.
- [Assemble a page](docs/guides/assemble.md): a stack, a grid of cards, an action with a receipt and a thread.
- [Adaptive screens](docs/guides/adaptive.md): how a model shows an answer as a screen of kit components inside the bounds of the page: the levels of control, a surface policy, the answers that the kit accepts, the refusal texts, a data source with its view operations, and a follow-up action.
- [Prompt cookbook](docs/cookbook/README.md): system prompts, sample questions and correction loops for five synthetic products.
- [Theme the kit](docs/guides/theme.md): each token, the two themes, forced colors, reduced motion and the parts a page must not change.
- [Design](docs/guides/design.md): how the look of a page stays the same across screens: the design scale, the theme packs, the gallery and the screenshot check.
- [For coding agents](docs/guides/agents.md): the rules, the file to read for each task and a checklist.
- [Operations](docs/guides/README.md#operations): one short page for each public operation, with its API call, an example and its errors.
- [Catalog](catalog/README.md): each component and its contract.
- [Kit helpers](src/kit.md) for fills, actions and tool schemas.
- [Compatibility](docs/COMPATIBILITY.md) and the [upgrade guide](docs/UPGRADE.md): what stays compatible from release 1.0.0, and the steps to upgrade from release 0.9.0.
- [Changelog](CHANGELOG.md) and [status](docs/STATUS.md): the changes of each release and the release plan.

## The thread

These four frames come from [examples/thread/thread.html](examples/thread/thread.html), in order. Two people and two agents talk about a synthetic library loan. If your viewer uses the dark theme, the images show the dark theme.

1. **People and agents.** Robin and Sam are people. The catalog agent answers and fills a declared card. Each message shows the name and the type of its actor, and each agent message has a mark at its left edge. The card shows `Author:` with the agent that filled it.

   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/thread-1-people-and-agents-dark.png">
     <img src="docs/screenshots/thread-1-people-and-agents-light.png" alt="Messages from Robin, Person and Sam, Person, then two messages from Catalog agent, Agent. The second message has the card Field guide to moss, with the facts Shelf B-14 and Renewals 1 of 3." width="520">
   </picture>

2. **A refused part.** The catalog agent sends a component with the name `banner`. No contract has this name, so the thread does not show the part. It shows the refusal as text.

   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/thread-2-refused-dark.png">
     <img src="docs/screenshots/thread-2-refused-light.png" alt="A message from Catalog agent, Agent, with the text: This content did not show because it did not match the rules of the application. Ask for this content again. If the refusal shows again, tell the owner of the application. A closed Technical details control follows." width="520">
   </picture>

3. **The action is pending.** The renewal agent proposes the Renew action. The page binds the tool `library.renew` in code. A person presses the button, and it shows `Pending` while the request goes to the API.

   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/thread-3-pending-dark.png">
     <img src="docs/screenshots/thread-3-pending-light.png" alt="A message from Renewal agent, Agent, with a Renew button and the status Pending" width="520">
   </picture>

4. **The action is done.** The receipt of the API comes back. Only then does the button show `Done`, with the message and the reference of the receipt.

   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/thread-4-done-dark.png">
     <img src="docs/screenshots/thread-4-done-light.png" alt="The Renew button in the done style, with the status Done: The loan is renewed to 2026-12-08. Below it, the text Reference: R-0001 and a Copy button." width="520">
   </picture>

`make screenshots` makes these images again from the example and its synthetic data. It uses Node.js, Python 3 and Chrome. If Chrome is not at its usual path, set `CHROME` to the path of the Chrome executable. The images are not in the package.

## Build a UI with a coding agent

Give the agent the task and the guide. For example:

```text
Build a page with the mugham kit that <your task>.
Read docs/guides/agents.md first and obey each rule.
Use only components that have a contract in catalog/ or a contract that you register.
Bind each tool in code. Show Done only after the receipt of the API.
Verify the page with the checklist of the guide.
```

The guide [docs/guides/agents.md](docs/guides/agents.md) gives the rules, the file to read for each task and a checklist. Then do these checks:

1. Verify the page with each item of the [checklist](docs/guides/agents.md#checklist).
2. Load the page in a browser. Make sure that no element shows `Refused`, except for each fill that you planned to refuse.
3. If the agent changes this repository, run `make check`. The checks need Python 3, Node.js and Chrome.

## Examples

All examples use synthetic data. With `python3 tools/serve.py`, open these pages below `http://localhost:8000/`:

- Cards and actions: [loans](examples/cards/loans.html), [primitives](examples/cards/primitives.html), [approval icons](examples/cards/approval-icons.html), [application contract](examples/cards/register.html), [offline source](examples/cards/offline.html), [service status](examples/cards/service-status.html), [dialog and drawer](examples/cards/dialogs.html), [menu, tooltip and toast](examples/cards/popovers.html), [saved plan](examples/cards/saved-plan.html), [settings](examples/cards/settings.html), [status](examples/cards/status.html).
- Inputs and forms: [input types](examples/forms/inputs.html), [notices](examples/forms/notices.html), [ranges](examples/forms/ranges.html), [branches](examples/forms/branches.html), [garden bed](examples/forms/garden.html), [booking](examples/forms/booking.html), [label color](examples/forms/colors.html), [contact card](examples/forms/contact.html), [membership form](examples/forms/membership.html), [room booking](examples/forms/room.html), [library card](examples/forms/library-card.html), [reading club members](examples/forms/club.html).
- Tables and grids: [table](examples/tables/table.html), [plan comparison](examples/tables/plans.html), [next steps](examples/tables/next-steps.html), [data grid](examples/tables/budget.html), [density](examples/tables/density.html), [review queue](examples/tables/review-queue.html), [snapshots](examples/tables/snapshots.html).
- Evidence: [citation](examples/evidence/citation.html), [excerpt](examples/evidence/excerpt.html), [provenance](examples/evidence/provenance.html), [diff](examples/evidence/diff.html), [narration check](examples/evidence/narration.html).
- Thread and media: [questions in a thread](examples/thread/questions.html), [rich text](examples/thread/rich-text.html), [run steps](examples/thread/run-steps.html), [two producers](examples/thread/producers.html), [image](examples/media/image.html), [charts](examples/media/chart.html).
- Apps: [library staff](examples/apps/library.html), [research](examples/apps/research.html), [note editor](examples/apps/library-note.html), [bound loans](examples/apps/loans-source.html), [loan follow-ups](examples/apps/loans-follow-up.html), [session change](examples/apps/session-change.html), [replay](examples/apps/replay.html), [newsletter](examples/apps/newsletter.html), [town services](examples/apps/services.html).
- Screens: [library desk](examples/screens/library-desk.html), [status page](examples/screens/service-status.html), [grant approvals](examples/screens/approval-queue.html), [grouped loans](examples/screens/grouped-loans.html), [composed loan](examples/screens/composed-loan.html), [right-to-left desk](examples/screens/rtl-desk.html), [arranged answers](examples/screens/arranged-answers.html), [composed answer](examples/screens/composed-answer.html). The first six screens show the default theme and the theme packs, in light and dark mode.

- Book chapters: [1](examples/book/01-loan-desk.html), [2](examples/book/02-loan-desk.html), [3](examples/book/03-loan-desk.html), [4](examples/book/04-loan-desk.html), [5](examples/book/05-loan-desk.html), [6](examples/book/06-loan-desk.html), [7](examples/book/07-loan-desk.html), [8](examples/book/08-loan-desk.html), [9](examples/book/09-loan-desk.html), [10](examples/book/10-loan-desk.html), [11](examples/book/11-loan-desk.html), [12](examples/book/12-loan-desk.html), [13](examples/book/13-loan-desk.html), [14](examples/book/14-loan-desk.html), [15](examples/book/15-loan-desk.html), [16](examples/book/16-loan-desk.html), [17](examples/book/17-loan-desk.html), [18](examples/book/18-loan-desk.html), [19](examples/book/19-loan-desk.html), [20](examples/book/20-loan-desk.html), [21](examples/book/21-loan-desk.html), [22](examples/book/22-loan-desk.html), [23](examples/book/23-loan-desk.html), [24](examples/book/24-loan-desk.html), [25](examples/book/25-loan-desk.html).
- [Prompt cookbook](examples/cookbook/try-it.html): the page for the answers of a model, for five synthetic products.
- [Use an answer in your own page](examples/cookbook/own-page.html). Show overdue loans from rows that the page binds.

Some examples need a fixture API. `python3 tools/serve.py` mounts each API on a path of the same origin, and the `needs` field of [examples/examples.json](examples/examples.json) gives the list. The server starts an API on its first request. If an API does not start, the request gives an error with the command of the API.

### Run one API alone

Each fixture API also has its own command and default port. Run the command, and open the URL that the command prints. If the default port is in use, the server takes a free port. The server alone also accepts each request below the path of its mount, so a page works with each of the two commands.

| Example | Command | Default port | Path in `tools/serve.py` |
|---|---|---|---|
| Thread | `python3 tools/thread_server.py` | 8765 | `/api/thread/` |
| Approvals | `python3 -B tools/approval_server.py` | 8766 | `/api/approval/` |
| Upload | `python3 tools/upload_server.py` | 8767 | `/api/upload/` |
| Offline queue | `python3 -B tools/queue_server.py` | 8769 | `/api/queue/` |
| Support desk, change review and field inspection apps | `python3 tools/apps_server.py` | 8770 | `/api/apps/` |
| [Cited answer app](examples/apps/cited-answer/README.md) | `python3 -B tools/cited_answer_server.py` | 8772 | `/api/cited-answer/` |

## Build and checks

Each release has the archive `mugham.tar` and its `mugham.tar.sha256` file as release assets. Two builds of the same source give the same bytes. The release publishes no package ([decision 0004](docs/decisions/0004-package.md)).

From release 1.3.0, the tag also has `dist/mugham.js`, `dist/mugham.css` and their manifest. The release assets include both kit files and their SHA-256 files. The release attestation covers the JavaScript and CSS files. [Decision 0015](docs/decisions/0015-one-file.md) gives the build and release steps.

### Verify a release archive

The SHA-256 file of an archive shows only that the download is complete. To verify the origin of an archive, first pin the release: its tag and the commit of the tag. Then use one of these two methods, or the two together ([decision 0011](docs/decisions/0011-release-provenance.md)). The steps are the same for the conformance archive `mugham-conformance-<version>.tar`.

**The attestation.** Each release after 1.0.0 has a build provenance attestation of its two archives. This method needs the [GitHub CLI](https://cli.github.com/). Give your tag and your commit in the place of `<tag>` and `<commit>`:

```sh
gh attestation verify mugham.tar --repo mohanraj00/mugham \
  --signer-workflow mohanraj00/mugham/.github/workflows/release.yml \
  --source-ref refs/tags/<tag> --source-digest <commit> --deny-self-hosted-runners
```

If the command passes, a run of the release workflow of this repository made the archive, for this tag and this commit. If the command fails, do not use the archive.

**The rebuild.** This method works for each release, also for release 1.0.0, which has no attestation. It needs Git and Python 3.

1. Get the source of the tag: `git clone --depth 1 --branch <tag> https://github.com/mohanraj00/mugham.git mugham-source`.
2. Make sure that `git -C mugham-source rev-parse HEAD` gives the commit that you pinned.
3. Build the archives: `python3 -B mugham-source/tools/build.py --out rebuilt`. The folder `rebuilt` must not exist or must be empty.
4. Compare the SHA-256 values: `shasum -a 256 mugham.tar rebuilt/mugham.tar`, or `sha256sum` on Linux. The two values must be the same. If they differ, do not use the archive.

Run the project checks with `make check`. The checks need Python 3, Node.js and Chrome. The browser check also runs the [long thread bench](src/thread/README.md#long-thread-bench).

## Limits

The kit renders each component in the browser when its JavaScript runs. It does not support server side rendering or declarative shadow DOM ([decision 0003](docs/decisions/0003-shadow-dom.md#effects)).

### Browser support

The separate modules load the catalog with JSON import attributes. Use one of these browser versions or a later version. The one-file module has the catalog in its JavaScript. The CDN include needs a later version, because an earlier version does not check the integrity of the module.

| Browser | Minimum version | Minimum version for the CDN include |
|---|---|---|
| Chrome and Edge | 123 | 127 |
| Safari | 17.2 | 18 |
| Firefox | 138 | 138 |

The checks of the project run in one pinned version of Chrome. They do not test the other browsers.

## Stability

Before v1.0, the element API, the events (`mu-press`, `mu-edit`, `mu-action` and `mu-refused`) and contract format 2 are **experimental**. Each of them can change in a minor release. The [changelog](CHANGELOG.md) lists each change. The [compatibility statement](docs/COMPATIBILITY.md) gives the rules that apply from release 1.0.0.

## Brand, contributions and license

The logo files, the colors and the type rules are in [docs/brand/](docs/brand/README.md). Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [constitution](CONSTITUTION.md) before you contribute. Report a possible vulnerability as [SECURITY.md](SECURITY.md) says. The license is Apache-2.0. See [LICENSE](LICENSE).
