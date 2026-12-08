# Chapter 20. Themes and density

The loan desk can show the same loan at a desk in daylight or on a screen in a dark room. A person can also want the page to use less space. In both cases Renew must still request a renewal, and **Done** must still mean that the service gave a successful receipt. If a page rebuilds its controls when it changes how it looks, it can lose the current focus or replace the button while it waits for a receipt. Keep the display choices in CSS so the component can keep its content and state.

## Change the values that give the page its look

A [theme](glossary.md#theme) sets token values for colors, corners and other aspects of the look. The page can change those values without giving the card a new fill or giving the button a new binding. The component reads the current colors each time the browser applies its style. The words that explain the state still come from the same code. A successful receipt can look different in light and dark mode, and it still says **Done** in both.

Choose a [color mode](glossary.md#color-mode) on `<html>` with `data-mu-mode`. The kit uses the light values for `light` and the dark values for `dark`. With the attribute absent, the kit follows the browser preference. A [theme pack](glossary.md#theme-pack) supplies another set of colors and can change corners and shadows. The kit has a Slate pack. Load it after the token sheet so its values can apply. The pack does not set the space and type values that control density.

## Change space and keep the touch target

[Density](glossary.md#density) controls how much space related content uses. Compact density reduces the first four spacing tokens and makes the body and caption text smaller. For example, the group gap in chapter 19 uses `--mu-space-2`. It changes from `0.5rem` at comfortable density to `0.375rem` at compact density. The groups use less space, with the same headings and the same labels.

Keep the [control target](glossary.md#control-target) large enough for the input method. The kit keeps the touch target for Renew at a minimum of `2.75rem` in both densities. At a root size of 16 pixels that is 44 CSS pixels. With a fine pointer such as a mouse, the minimum changes from `2rem` to `1.75rem`, or from 32 to 28 CSS pixels at that root size. Compact density therefore changes the fine pointer size and keeps the touch size. Use the kit's control size tokens and keep the root text size when you want these minimums.

This example sets density on the root so that the desk changes as a unit. If one part of an application needs more room, put `data-mu-density="comfortable"` on its container inside the compact page. The elements in that container inherit the comfortable spacing. The theme colors can stay the same. This gives the page a way to make room for a form without asking the person to switch the color mode or the density of the rest of the page.

<!-- diagram -->
```text
Page sets color mode -> Theme colors change
Page sets density    -> Gaps and fine-pointer minimum change
                     -> Touch minimum stays the same
Renew keeps its binding and its receipt state
```

The page sets the color mode to change the theme colors. It sets density to change the gaps and the fine pointer minimum while keeping the touch minimum. The Renew button keeps its binding and its receipt state.

## Add appearance controls

Copy the chapter 19 page to `20-loan-desk.html` and use the chapter 20 script. In the [full page](../../examples/book/20-loan-desk.html), load the [Slate theme pack](../../src/styles/theme-slate.css) after `tokens.css` and `page.css`. Keep the loan desk style sheet after the pack.

<!-- source: examples/book/20-loan-desk.html -->
```html
  <link rel="stylesheet" href="../../src/styles/theme-slate.css">
```

Add the appearance section inside `main`, after the **Loan desk** heading and before the answer section. Use `loan-group` to give its parts the same gap as the page groups in chapter 19. **Color mode** has options for System, Light and Dark. The empty value for System tells the script to remove the attribute. **Density** has options for Comfortable and Compact.

<!-- source: examples/book/20-loan-desk.html -->
```html
    <section class="loan-group" aria-labelledby="appearance-heading">
      <h2 id="appearance-heading">Appearance</h2>
      <div>
        <label for="color-mode">Color mode</label>
        <select id="color-mode">
          <option value="">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <div>
        <label for="density">Density</label>
        <select id="density">
          <option value="comfortable">Comfortable</option>
          <option value="compact">Compact</option>
        </select>
      </div>
    </section>
```

Start `20-loan-desk.js` with the import of chapter 19 so the same desk stays on the page. Find the page root and the two select controls. When a select changes, the script reads both controls and sets the attributes on that root. It makes no change to the loan or the controls inside the components.

<!-- source: examples/book/20-loan-desk.js -->
```js
import './19-loan-desk.js';

const root = document.documentElement;
const mode = document.getElementById('color-mode');
const density = document.getElementById('density');

function applyAppearance() {
  if (mode.value === '') root.removeAttribute('data-mu-mode');
  else root.setAttribute('data-mu-mode', mode.value);
  root.setAttribute('data-mu-density', density.value);
}

mode.addEventListener('change', applyAppearance);
density.addEventListener('change', applyAppearance);
applyAppearance();
```

Open `/examples/book/20-loan-desk.html`. Select **Light**, then **Dark**. The question, card, Renew button and note keep their text. Select **Compact** to reduce the gaps and **Comfortable** to restore them. To see that the action state stays in place, start a renewal and let the fixture lose its first reply. Change the color mode and density while the button shows `Pending: No receipt came back.` Then select **Retry**. The existing action receives the saved receipt.

Compare the minimum height of Renew in both densities with the browser inspector. If you can emulate a coarse pointer, compare it again there. A long label can make a control larger than the minimum, so compare the minimum and the rendered size separately. Keep the label readable in both cases.

## Limits and common errors

Check the [contrast](glossary.md#contrast) of each text color against the surface behind it. For example, if you set the muted text token in the light Slate pack to `#ffffff`, the author credit has white text on a white card. The ratio is 1:1, and a person cannot read that text on the card. The [theme pack contrast test](../../tests/test_theme_packs.py) checks the muted text and card surface pair in both modes and requires at least 4.5:1. It reads the packs in `src/styles/`. A page that adds its own color overrides must check its own pairs as well.

## What you know now

A theme changes the look while the text and actions keep their meaning. Density changes the space and preserves the touch minimum. Use token names for both choices so the kit and page can apply them together.

[Chapter 21](21-access-in-different-modes.md) checks the desk with different ways to read and operate it.
