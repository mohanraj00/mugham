# Guides

Release: v1.2.1

If you are new to the kit, start with the [tutorial](../../examples/tutorial/README.md) and build a loan desk in nine steps. Read the [book](../book/README.md) for the concepts and their reasons. Use the [operation pages](#operations) as the API reference.

Each guide states facts that the code proves. The code of each guide is in [examples/guides/](../../examples/guides/). `tools/browser_check.mjs` runs each guide page and checks the expected results. `tests/test_guides.py` checks that each code block is part of a checked file. `tests/adaptive-guide.test.mjs` checks each code block of the adaptive screens guide and the design guide.

- [Contracts](contracts.md): what a contract declares, how the kit checks and refuses a fill, the slots, the action binding and an application contract.
- [Include the kit in a page](one-file.md): the CDN include, its limits and the inline kit.
- [Assemble a page](assemble.md): the tokens, `define`, a stack and a grid of cards, an action with a receipt, a thread with an event source, and an image origin policy.
- [Adaptive screens](adaptive.md): how a model shows an answer as a screen of kit components inside the bounds of the page: the levels of control, a surface policy, the answers that the kit accepts, the refusal texts, a data source with its view operations, and a follow-up action.
- [Prompt cookbook](../cookbook/README.md): system prompts, sample questions and correction loops for three synthetic products.
- [Theme the kit](theme.md): each token, the light and dark themes, forced colors, reduced motion, a second theme, and what a page must not change.
- [Design](design.md): how the look of a page stays the same across screens: the design scale, the theme packs, the gallery and the screenshot check.
- [For coding agents](agents.md): the rules, the file to read for each task, and a checklist to verify a page.

The [compatibility statement](../COMPATIBILITY.md) gives what stays compatible from release 1.0.0. The [upgrade guide](../UPGRADE.md) gives the steps from release 0.9.0 to release 1.0.0.

## Operations

Each page gives the purpose, the API call, a minimal example, the result and the errors of one public operation. Each example is an exact part of an example page or a test that `make check` runs.

| Operation | API |
|---|---|
| [Show a component](operations/show-a-component.md) | `define`, `mount` |
| [Check a fill](operations/check-a-fill.md) | `fill`, `createKit`, `validateFill`, `describe`, `toolSchema` |
| [Brief a model](operations/brief-a-model.md) | `brief`, `toolSchema` |
| [Arrange a region](operations/arrange-a-region.md) | `surface`, `validateArrange` |
| [Compose an area](operations/compose-an-area.md) | `surface`, `validateCompose` |
| [Send an action](operations/send-an-action.md) | `action`, `onAction`, `serviceHandler` |
| [Show a thread](operations/show-a-thread.md) | `mu-thread`: `read`, `push`, `bind`, `perform` |
| [Register a component](operations/register-a-component.md) | `register` |
| [Queue an action offline](operations/queue-an-action-offline.md) | `openQueue`, `queueActions`, `queueFill` |
| [Read an offline source](operations/read-an-offline-source.md) | `read`, `statusFill` |
| [Show run steps](operations/show-run-steps.md) | `createRunSteps` |
| [Check narration](operations/check-narration.md) | `checkNarration` |
| [Theme a page](operations/theme-a-page.md) | `tokens.css`, `--mu-` properties |
| [Set a locale](operations/set-a-locale.md) | `setLocale`, `kitTexts`, `formatValue` |
| [Score a model](operations/score-a-model.md) | `tools/run_cases.py`, the composition cases in `cases/` |
