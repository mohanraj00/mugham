# Chapter 21. Access in different modes

The loan desk has a visible question, a renewal button and a note form. A person who uses a mouse can point to Renew. A person who uses a keyboard must reach it and see where the focus is. A person who uses a screen reader must be able to find the control by name and find out what happened after the press. A change of color on its own cannot give all of that information. Design the page so the person can find each control and read its result in different ways.

## Share the work between the kit and the page

[Accessibility](glossary.md#accessibility) is part of the component contract. For example, the action button contract says that `label` gives its [accessible name](glossary.md#accessible-name). The component puts that label on a button and shows its state in text. The note form has a title, and the field has a label. When the form asks for the type of an edit, it gives the choices a group name. These details give the browser information it can make available to a [screen reader](glossary.md#screen-reader).

Page code still supplies the words and the order of the whole page. The kit cannot tell whether a label makes sense next to the question. It cannot choose which part of the page to skip to, or arrange the headings outside its components. The loan desk puts the question before the answer, keeps the controls next to the loan, and gives a person a link to go directly to the actions. The headings and the link belong to the application.

The kit and page also use the browser's display preferences. In [forced colors](glossary.md#forced-colors), the styles use system colors for things such as the page surface, control edges and the [focus](glossary.md#focus) outline. In [reduced motion](glossary.md#reduced-motion), the kit sets the motion token to `0ms` and disables transitions and animations in the shared component and page styles. If your page adds its own effects, check them as well. The same action must still show the same status words in every mode.

<!-- diagram -->
```text
Component contract gives names, roles and keys
Page supplies headings, labels and a route to the actions
                      |
                      v
Browser exposes the page to the person and applies their display settings
```

Component contracts give names, roles and keys. The page supplies headings, labels and a route to the actions. The browser exposes the result to the person and applies their display settings.

## Add a route to the actions

Copy chapter 20 to `21-loan-desk.html` and set the new script path. In the [full page](../../examples/book/21-loan-desk.html), add a link after the desk heading. Group the renewal button and its event list under a heading called **Loan actions**. Keep the heading ID the same as the link target. With `tabindex="-1"`, the heading can receive focus as the target while staying out of the regular Tab order.

<!-- source: examples/book/21-loan-desk.html -->
```html
    <a href="#renewal-heading">Skip to loan actions</a>
```

<!-- source: examples/book/21-loan-desk.html -->
```html
      <section class="loan-group" aria-labelledby="renewal-heading">
        <h3 id="renewal-heading" tabindex="-1">Loan actions</h3>
        <div id="renewal"></div>
        <ol id="renewal-events" aria-label="Renewal events"></ol>
      </section>
```

The [full script](../../examples/book/21-loan-desk.js) loads the controls and actions from the previous page. The skip link uses the browser's link behavior.

<!-- source: examples/book/21-loan-desk.js -->
```js
import './20-loan-desk.js';
```

## Check the desk by hand

Open `/examples/book/21-loan-desk.html`. Reload before each renewal check so that you start with the fixture's first request. Write down the browser, the input or reading tool, and the mode you used. Record the first step that fails and what you saw or heard.

1. **Keyboard.** Use Tab to reach **Skip to loan actions**. Check that you can see the focus outline. Use Enter and check that the page takes you to **Loan actions**. Press Tab to reach **Renew**. Open the confirm step and check that focus moves to **Cancel**. Use Escape to close it, check that focus returns to Renew, and check that the events list is empty. Open the step again, confirm, then use **Retry** after the reply is lost. Check that you can reach **Save note** and move back with Shift+Tab.
2. **Screen reader.** Turn on your screen reader and use its heading and control navigation to find the question, **Loan actions**, and **Edit the loan note**. Check that you can identify **Renew**, **Color mode**, **Density**, and **Loan note** by name. Confirm and retry a renewal. Listen for the pending and done information, and check that you can find those states in the page if they pass too quickly to hear. Change the note and try to save it without a type. Check that you can find **Edit type** and the instruction to choose one. Record what your screen reader actually says.
3. **Forced colors.** Turn on forced colors in the system or emulate `forced-colors: active` in the browser. Tab through the link, selects and Renew again. Check the edges, focus outlines and text labels. Confirm and retry a renewal. Read the Pending and Done words with the system colors. Check that the result does not depend on the normal green color of Done.
4. **Reduced motion.** Turn on reduced motion in the system or emulate `prefers-reduced-motion: reduce`. Repeat the focus, confirm and retry steps. Check that no transition is necessary to tell which item has focus, which step is open or what result came back. Read the same status words. You can also inspect the computed transition and animation values on the controls.

## Limits and common errors

If a component removes its focus outline and uses only a box shadow, the focus mark can disappear in forced colors. The [media modes browser check](../../tests/browser/media-modes.mjs) has a [fixture](../../tests/browser/media-modes.js) with exactly that defect. It expects `no visible focus ring` for the button with a shadow-only mark. The check inspects the gallery and its fixture. It does not check every page style. Keep the outline and check it on the page you ship.

The [accessible name contract test](../../tests/test_accessible_names.py) checks that each component with a role has a fixed name or gets it from a required field. That test does not listen to a screen reader. The manual steps describe what to verify on your setup. They do not record a screen reader result for this desk.

## What you know now

The kit declares and provides access within its components. The page supplies the names, structure and routes around them. Check the whole task with each way that a person can read and operate the desk.

[Chapter 22](22-the-offline-queue.md) shows how an action stays pending when the device cannot reach the service.
