# 0014: Composed screens from declared components, under a page policy

Status: proposed, 2026-12-03. Issue: mohanraj00/mugham#276.

## Context

Today a model fills the cells of a screen, and page code owns the screen. Page code places each child of `stack`, `grid` and `tabs` with `mount`, and a fill cannot. Thus each screen is fixed before the model runs. An agentic application cannot change the screen for the question, for example a comparison grid for one question and a timeline for the next question.

In other designs, a model composes a screen from a component library in a compact line format. In such a design the model can also write local state and expressions, and an action slot is not always checked at runtime. The kit must not lose its current rules:

- A model sends no markup, no style and no code.
- The page binds each tool in code.
- An action shows `Done` only after the receipt.
- An action runs only after a person selects its control.

## Options

### Option A: keep the fill only

- Advantages: no new contract and no new risk.
- Disadvantages: each screen stays fixed before the model runs. Each application writes its own code to select a screen.

### Option B: free composition with expressions

The model writes a tree, local state and expressions, as in a general UI language.

- Advantages: the most flexible screens.
- Disadvantages: an expression is code. The kit cannot check what it does before it runs, and a model could change a checked value or start an action.

### Option C: bounded composition in three levels

A model composes a tree of declared components. The page sets the bounds, and the kit checks the full tree before it shows the tree.

- Advantages: the screen changes for the question, and each current rule stays.
- Disadvantages: more contract text, and each new level needs a release.

## Decision

Implement option C. The owner decided the four maintainer questions of the issue on 2026-12-03. The owner accepts this decision with the merge of the PR that adds it.

### Decision 1: three levels, Arrange first

The design has three levels with one tree format:

1. **Fill.** This is the current form. It does not change.
2. **Arrange.** The page declares regions. A tree picks and orders permitted components in each region (mohanraj00/mugham#277).
3. **Compose.** A tree is a nested tree of layout parts and components, inside a surface policy of the page.

The order of work is Arrange first. Compose starts after a release has Arrange.

### Decision 2: a JSON tree

The tree is JSON. The [tree contract](../contracts/tree.md) gives the format in words. A JSON schema in `docs/contracts/` comes with the first code, in mohanraj00/mugham#277. The kit has no compact wire form now. A compact form can come later, only if measurements show that it is necessary.

### Decision 3: IBM Carbon is the quality target

IBM Carbon is the reference design system for the design pass of mohanraj00/mugham#280: the type scale, the spacing rhythm, the density of data screens and the states. The kit copies no assets, icons, fonts or code from it. The token names of the kit do not change.

### Decision 4: no expression and no script in a tree

A tree never carries an expression, a formula, a script or a function. A tree can give only data, references to page bindings and the start state of a declared view operation. The kit refuses a tree with a different value.

### The rules of the design

These rules are generic. Each later issue must keep them.

1. **Surface policy.** The page declares the permitted components of a surface, the maximum depth, the maximum number of nodes and the permitted children of each layout part. The kit refuses a tree outside the policy, with an error code (mohanraj00/mugham#272).
2. **Fields that accept model text.** Each component contract declares which fields accept model text. The page binds each other value, for example a figure, an outcome or a citation, from its own checked sources. A tree can place such a value, but it cannot change it.
3. **The meaning of a bound value.** The page binds each checked value with its label, its unit, its subject, and its citation where one applies. A tree places the binding as one unit. It cannot place the value alone under a different label. Each component field declares the meaning that it accepts, and the kit refuses a binding with a different meaning.
4. **A fixed region.** A page can declare a fixed region, for example the source and the citations of an answer. A tree cannot hide, move or replace that region.
5. **Fallback view.** If a tree is not valid or is absent, the surface shows a fixed view that the page declares. For Arrange, this is the default content of each region. The kit never shows a part of a tree that is not valid. Result for Compose (mohanraj00/mugham#315): a refused tree leaves the last valid tree, or the fallback view before the first valid tree, as for Arrange.
6. **Actions by reference.** A tree names only action ids that the page bound in code. The label in the tree must be equal to the label of the binding. The receipt rule and the rule that an action runs only after a person selects its control do not change.
7. **Data by reference.** The page binds named data sources in code. A tree names a source and its columns. It does not copy the rows.
8. **View operations.** A component has a closed list of declared view operations on a bound source: tab select, sort, filter, group, expand and page (mohanraj00/mugham#278). A tree can set the start state. A view operation can only narrow or order the rows that the page resolved. The page checks access when it resolves a source.
9. **Follow-up action.** A page-bound action sends a message from the person to the agent, with a reference to the component and the row (mohanraj00/mugham#279). The model does not write that message. The application checks the access of the person to that row before it sends the message.
10. **Runtime and templates.** A chat answer can carry a new tree. A tree that works well can become a stored template of the page after a person approves it. The two use the same format.
11. **Replay.** The message keeps the tree, the versions of the bound sources and the producer record (decision 0013). The same record gives the same screen.
12. **Discard on a session change.** The page can tell the thread that the person or the tenant changed, or that the person signed out. The thread then discards each pending source result, each pending snapshot and each pending replay of the old session. Before the thread shows or keeps a late result, it checks that the result belongs to the current session.
13. **Progressive render.** The kit shows the frame and skeletons first. It shows each part only after the part passes validation (mohanraj00/mugham#274).
14. **Model brief.** The brief of the permitted components and the policy comes from the contracts (mohanraj00/mugham#271).
15. **Professional look.** The design system makes each valid tree look good: tokens only, with no pixel value and no color in a tree, composition rules that the kit checks, a responsive default, theme packs, and a gallery with a screenshot check in CI (mohanraj00/mugham#280).
16. **Evaluation.** A public set of composition cases lets a test harness score a model that composes screens (mohanraj00/mugham#281).

## Effects

- This decision adds no code and no stable item. Each step adds its own contract, schema, conformance cases and entry in the [compatibility statement](../COMPATIBILITY.md).
- The tree contract stays a draft until the first release that has Arrange.
- A page that uses only fills does not change.

## Checks

Each step writes these expected results before its implementation runs:

| Input | Expected result |
|---|---|
| A tree with a component that the policy does not permit | A refused tree with an error code. The surface shows the fallback view |
| A tree deeper than the maximum depth, or with more nodes than the maximum | A refused tree with an error code |
| A tree with an expression, a formula or a script in a value | A refused tree |
| A tree with an action id that the page did not bind | A refused tree |
| A tree with an action label that is not equal to the label of the binding | A refused tree |
| A tree that places a bound value in a field that expects a different meaning | A refused tree |
| A tree that hides or replaces the fixed region | A refused tree. The fixed region shows |
| A tree with model text in a field that does not accept model text | A refused tree |
| A view operation that names a column that the source does not have | A refused tree |
| A late source result after the page tells the thread that the session changed | The thread discards the result |
| The same tree, source versions and producer record | The same screen |
