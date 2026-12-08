# Step 8. A theme

## Goal

Give the desk a light theme and use one spacing token for the suggestion cards and their region.

## Concept

A [theme](../../../docs/book/glossary.md#theme) gives the page its look. A [token](../../../docs/book/glossary.md#token) names a value that the page and kit can share, such as a color or a gap. The kit uses [CSS custom properties](../../../docs/book/glossary.md#css-custom-property) for these names. You can set a new value on the page or on one section. The kit uses your values and does not select safe colors for you. Check [contrast](../../../docs/book/glossary.md#contrast), the difference in brightness between the words and their background, when you change colors.

Read more in [Tokens and scales](../../../docs/book/19-tokens-and-scales.md) and [Themes and density](../../../docs/book/20-themes-and-density.md).

## Code to write

At the top of `loan-desk.html`, replace `<html lang="en">` with this line. The [color mode](../../../docs/book/glossary.md#color-mode) makes the test use the light palette.

<!-- source: index.html -->
```html
<html lang="en" data-mu-mode="light">
```

Add this style block immediately before `</head>`. Put it after the starter's stylesheet and import map. The first rule sets two backgrounds for the light page. The surface color sets the card background, and `surface()` in step 7 sets up the region. The second rule sets `--mu-space-2` for the suggestions section only. Its default is `0.5rem`. The grid and the cards in that section both use the new gap.

<!-- source: index.html -->
```html
  <style>
    :root[data-mu-mode="light"] {
      --mu-color-page: #f1f5fa;
      --mu-color-surface: #f9fbff;
    }
    #suggestions {
      --mu-space-2: 0.625rem;
    }
    #suggestion-cards {
      display: grid;
      gap: var(--mu-space-2);
    }
    #suggestion-cards:empty {
      display: none;
    }
  </style>
```

Set the checkpoint button's `data-checkpoint` to `8` and its text to **Check step 8**.

## Expected result

Save and reload. The page background is pale blue and the card surfaces are lighter. Select **Show suggestions** to see the space between the cards. Each card uses the same gap between its own parts. The page text and the card title have at least 4.5 to 1 contrast.

## Break it

Replace `--mu-color-surface: #f9fbff;` with `--mu-color-surface: #141a23;`. Save and reload, then select **Check step 8**. The surface now matches the title text. The checkpoint detects the low contrast and gives the kit's status component a failed state. The kit marks that state with this text.

```text
Failed
The surface needs more contrast.
Author: system desk-checkpoint
```

Restore the light surface color, save and reload.

## Checkpoint

Select **Check step 8**. It checks the background, the shared gap, and the contrast for the page text and card title. It leaves the colors and spacing as you set them.

## Full solution

Compare your page with the [full solution](index.html).

You can now share style values with kit components and check the effect of a color change on text.
