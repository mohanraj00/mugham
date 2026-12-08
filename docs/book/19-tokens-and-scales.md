# Chapter 19. Tokens and scales

The styling example starts from the fixed page in [chapter 12](12-a-form-with-typed-edits.md). That page has an answer, a renewal and a note form. It lets you check the look of the same controls through this part. It also has several places where the page can put space. The heading and its answer belong together. The note form and its saved record belong together. If each new piece of the page sets a gap in pixels, two groups with the same purpose can look different. A person then has to decide whether the difference in space says something about the content. The developer has to find each value again when the spacing needs to change.

## Name the decision once

A [token](glossary.md#token) is a named design decision. For example, the loan card and two groups on the page use `--mu-space-2` for their gaps. Set that token in one place and all three can use the new value. The note form uses `--mu-space-3` for the gap between its parts. Both tokens come from the same space scale.

A [scale](glossary.md#scale) gives a set of steps for a purpose. In a space scale, each step gives a distance. Use the same step for gaps with the same job. Use a larger step to separate blocks that have different jobs. The text scale works the same way. A heading gets the heading style, and a note about the fixture gets the caption style. The difference in type helps the person find the main content and its supporting details.

## How the page and components share values

A [CSS custom property](glossary.md#css-custom-property) gives the token its name in a style sheet. The [token sheet](../../src/tokens/tokens.css) sets these names on the root of the page. A child can inherit the value from an ancestor. This also works for the elements inside the card and form, even though each component keeps its own internal style. The [default page style](../../src/styles/page.css) uses the same names for the HTML around those components.

At comfortable density, `--mu-space-2` is `0.5rem`, `--mu-space-3` is `0.75rem` and `--mu-space-4` is `1rem`. With a root text size of 16 pixels, those are 8, 12 and 16 CSS pixels. The page uses the 8-pixel gap in the message and note groups. The card uses that gap between its parts. The form uses the 12-pixel gap between its parts. The default page style uses the 16-pixel step between blocks such as the renewal event list and the note section. The [design scale](../guides/theme.md#the-design-scale) gives the other steps.

Keep the HTML headings in their order. **Loan desk** is the page heading. The question is a section heading. The speaker and the note section use a lower heading level inside that section. The default page style gives each level its own type token. Changing the style of a heading changes how it looks. The heading element still tells the browser where the section belongs.

Choose where a token change should apply before you set its value. A change on the page root can reach every part of the desk. A change on `main` can reach the groups there and leave the header from the example site with its original space. A change on just the note section can make its spacing differ from that of the answer. Use that smaller scope only when the note needs a different treatment.

<!-- diagram -->
```text
--mu-space-2
               |
               +--> Message group gap
               +--> Note group gap
               +--> Loan card gap

--mu-space-3 ------> Note form gap
```

The message group, the note group and the loan card take their gaps from `--mu-space-2`. The form inside the note group takes its gap from `--mu-space-3`.

## Space the loan desk groups

Copy the chapter 12 page to `19-loan-desk.html` and use the new module path. In the [full page](../../examples/book/19-loan-desk.html), keep the token and page style sheets first, then add the loan desk style sheet. Keep the message article and note section in the answer section, in their original places.

<!-- source: examples/book/19-loan-desk.html -->
```html
  <link rel="stylesheet" href="19-loan-desk.css">
  <script type="module" src="19-loan-desk.js"></script>
```

Add `loan-group` to the opening tag of the message article, just after the question heading. This lets the style sheet give the speaker, message text and card one gap.

<!-- source: examples/book/19-loan-desk.html -->
```html
      <article class="loan-group" id="message" aria-labelledby="speaker" hidden>
```

Add the same class to the opening tag of the note section, after the renewal event list. This gives the parts of the note section the same gap as the message group.

<!-- source: examples/book/19-loan-desk.html -->
```html
      <section class="loan-group" aria-labelledby="note-heading">
```

Between the note editor and the edit record, replace the original fixture note paragraph with the line below. Keep `id="fixture-note"` on `small` so the script can still find it. The default page style gives `small` the caption type.

<!-- source: examples/book/19-loan-desk.html -->
```html
        <p><small id="fixture-note"></small></p>
```

The [full script](../../examples/book/19-loan-desk.js) loads the desk from chapter 12. The CSS changes the layout around the same components and actions.

<!-- source: examples/book/19-loan-desk.js -->
```js
import './12-loan-desk.js';
```

Save the [loan desk style sheet](../../examples/book/19-loan-desk.css). It uses a grid to give the parts of each group one gap. It also removes the margins that would add a second gap between those parts. The first rule leaves a hidden group hidden, such as when chapter 4 refuses a message.

<!-- source: examples/book/19-loan-desk.css -->
```css
.loan-group:not([hidden]) {
  display: grid;
  gap: var(--mu-space-2);
}

.loan-group > * {
  margin-block: 0;
}
```

Open `/examples/book/19-loan-desk.html`. In the browser inspector, temporarily set `--mu-space-2` to `0.625rem` on `main`. The gaps in the message group, the note group and the card change to `0.625rem`. The form gap stays at `0.75rem` because it uses `--mu-space-3`. Remove the temporary change before you move to the next chapter.

## Limits and common errors

If you type `--mu-space-9` in the `gap` rule, the token sheet gives that name no value. With no fallback, the browser cannot use that gap declaration. The groups lose the space set by that rule. The book test [checks the names in the loan desk style sheet](../../tests/book.test.mjs) against the kit token list and includes this misspelling as an error case. The separate [default page style test](../../tests/test_page_style.py) checks names in the kit's own page style.

## What you know now

A token gives one decision a name. A scale helps you choose the same value for the same job. The page can share a token with the kit without reaching into a component's internal HTML.

[Chapter 20](20-themes-and-density.md) uses the same names to change the look and space of the desk.
