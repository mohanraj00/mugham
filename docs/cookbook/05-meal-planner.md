# Recipe and meal planner

A cook uses the planner to review a week of meals and the shopping list. The cook can ask what to check before adding an item or what can replace an ingredient.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Try the recipe and meal planner](http://localhost:8000/examples/cookbook/try-it.html?product=meal-planner).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | Preview note | One card. The page supplies its author. |
| Arrange | shopping and substitutions | One item in the named region. Shopping permits a card. Substitutions permits a card grid. |
| Compose | meal-views | Tabs and tables. Tabs hold tables. The area permits up to three nodes and a depth of two. A table can have up to six columns. |

The fixed region `meal-info` shows the sample week notice. The page binds `meals` with day and meal, and `shopping` with item and aisle. The default Fill shows **Weekly plan note**. There is no bound action.

## System prompt

Copy the full block. The page instructions apply where the contract brief describes a more general option. The `brief` helper reads the current component contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Recipe and meal planner.
Give one JSON object. Keep the JSON below 16000 characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).
Choose the region for the request from the policy. Update only that region.
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
In Compose, give source and declared columns instead of inline data for these components: table.
Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.
If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "Request unavailable" and a short reason in summary. If no fact gives the reason, use this summary: "The planner has no information on this request."
For a request to keep the default view, give this exact Fill:
{"component":"card","version":"1.1.0","data":{"title":"Weekly plan note","summary":"Use the weekly plan to choose meals."}}
Use these page instructions if the contract brief gives a more general option.

Facts
- A serving is the amount of food for one person.
- Check the kitchen for an item before you add it to the shopping list.
- Cooked chickpeas can replace lentils in this stew.
- Cooked white beans can replace lentils in this stew.
- Use the weekly plan to choose meals.
- The planner cannot order groceries.

Surface policy
{
  "fill": {
    "component": "card"
  },
  "arrange": {
    "regions": [
      {
        "name": "shopping",
        "allow": [
          "card"
        ],
        "max": 1
      },
      {
        "name": "substitutions",
        "allow": [
          "card-grid"
        ],
        "max": 1
      }
    ]
  },
  "compose": {
    "areas": [
      {
        "name": "meal-views",
        "allow": [
          "tabs",
          "table"
        ],
        "children": {
          "tabs": [
            "table"
          ]
        },
        "max_depth": 2,
        "max_nodes": 3,
        "width": "medium"
      }
    ],
    "fixed": [
      "meal-info"
    ]
  },
  "actions": {},
  "sources": {
    "meals": [
      {
        "name": "day",
        "type": "date"
      },
      {
        "name": "meal",
        "type": "text"
      }
    ],
    "shopping": [
      {
        "name": "item",
        "type": "text"
      },
      {
        "name": "aisle",
        "type": "enum",
        "values": [
          "produce",
          "dry goods"
        ]
      }
    ]
  }
}

Contract brief
Give a fill as JSON: { "component", "version", "data", "slots" }. Use only the components, the versions and the fields below.
A part is a fill with no slots. Use it only in a field that names it. Give plain text, with no markup.

card 1.1.0
A labeled card with a title, optional details and an optional collapse control. Each fact label and its value align on the baseline. In a thread, the card uses a subtle surface. If the author is the message actor, the visible line is shorter and a screen reader reads the full author.
- title: required, text, 1 to 120 characters
- summary: optional, text, at most 1000 characters
- date: optional, date as YYYY-MM-DD
- date_label: optional, text, at most 40 characters
- facts: optional, list of fills of fact, at most 6 items
- collapsible (Collapse control): optional, true or false
- collapsed (Start collapsed): optional, true or false
- status: optional, text, at most 120 characters
- collapsed_summary: optional, text, at most 200 characters
- follow_up (Follow-up action): optional, object { followUp: required, an id that the page gives; label: required, text, 1 to 80 characters }
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }
- slot citation: optional, object { source: required, text, 1 to 120 characters; locator: required, https address, at most 2000 characters }

card-grid 1.1.0
A labeled list of cards with optional Expand all and Collapse all controls. The controls show icons by default. Instead of cards, a grid can show a source that the page bound. Each row is a card: the first column is the title, and each other column is a fact.
- label: required, text, 1 to 80 characters
- cards: optional, list of fills of card, at most 100 items
- collapse_controls: optional, true or false
- source (Bound source): optional, bound source { source: required, a name that the page gives; columns: required, list of column names, 1 to 64 items, all different; view: optional, object { sort: optional, { column; order: ascending or descending }; filter: optional, { column; exactly one of equals, not-equals, at-least, at-most, contains with a value, or one-of with a list of 1 to 20 values } or a list of 1 to 8 of them (value: text of at most 200 characters, number, true or false); page: optional, { size: 1 to 100; index: 0 to 10000 } } }
- labels (Source column labels): optional, list of text (1 to 40 characters), at most 7 items
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }
- slot citation: optional, object { source: required, text, 1 to 120 characters; locator: required, https address, at most 2000 characters }
Give exactly one of cards or source.
With source, labels is required: one item for each of its columns. Without source, do not give labels.

tabs 1.1.0
A named list of tabs with one selected tab and one page content slot for each panel. A fill can name the start tab. The person then selects a tab with no model call.
- label: required, text, 1 to 80 characters
- tabs: required, list of object { label: required, text, 1 to 80 characters; name: required, text, 1 to 40 characters, lowercase words with _ between them }, 1 to 20 items
- selected (Start tab): optional, text, 1 to 40 characters, lowercase words with _ between them

table 1.3.0
Text columns and rows with optional status. Each row has one cell per column. Each status is in status_values. The sort key is a zero-based column index. Equal cells keep their order. A bound source can supply rows to sort, filter, group, page or open, and a citation for each cell of a column.
- label (Table name): required, text, 1 to 120 characters
- columns (Column headers): required, list of text (1 to 80 characters), at most 12 items
- rows: optional, list of fills of table-row, at most 500 items
- sort_key (Column index to sort): optional, integer, 0 to 11
- sort_direction: optional, one of ascending, descending
- status_values (Allowed row status values): optional, list of text (1 to 80 characters), at most 20 items
- source (Bound source): optional, bound source { source: required, a name that the page gives; columns: required, list of column names, 1 to 64 items, all different; view: optional, object { sort: optional, { column; order: ascending or descending }; filter: optional, { column; exactly one of equals, not-equals, at-least, at-most, contains with a value, or one-of with a list of 1 to 20 values } or a list of 1 to 8 of them (value: text of at most 200 characters, number, true or false); group: optional, { column; collapsed: optional, list of group values, at most 10000 items, all different (value: text of at most 10000 characters, number, true or false, null) }; page: optional, { size: 1 to 100; index: 0 to 10000 }; expand: optional, { key: the key of a row (value: text of at most 10000 characters, number, true or false) } } }
- follow_up (Follow-up action): optional, object { followUp: required, an id that the page gives; label: required, text, 1 to 80 characters }
- narrow (Layout in a narrow space: rows shows each row as column names and values): optional, one of scroll, rows
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }
Give exactly one of rows or source.

fact 1.0.0 (part)
A label and a value in a card.
- label: required, text, at most 40 characters
- value: required, text, at most 200 characters

table-row 1.0.0 (part)
A row in a table. Cells follow the column order. The optional status is text from the application or the service. The table checks the cell count and the allowed status values.
- cells: required, list of text (at most 500 characters), at most 12 items
- status (Row status): optional, text, 1 to 80 characters
```

## Sample questions

The answers in this chapter are written examples. No run of the prompt on a model made them. See [Sample outputs](README.md#sample-outputs).

### What is a serving?

Use Fill. The note defines one term.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Serving",
    "summary": "A serving is the amount of food for one person."
  }
}
```

### What should I check before I add an item to the shopping list?

Use Arrange. A card with the shopping instruction goes in the Shopping region.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "shopping",
  "items": [
    {
      "component": "card",
      "version": "1.1.0",
      "data": {
        "title": "Shopping list check",
        "summary": "Check the kitchen for an item before you add it to the shopping list."
      }
    }
  ]
}
```

### What can replace lentils in this stew?

Use Arrange. The Substitutions region holds a card grid with the two choices in the facts.

The [correction loop](#correction-loop) gives the full answer.

### Show the weekly plan by day.

Use Compose. One table shows the bound meals in day order.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "meal-views",
  "root": {
    "component": "table",
    "version": "1.2.0",
    "data": {
      "label": "Weekly plan",
      "columns": [
        "Day",
        "Meal"
      ],
      "source": {
        "source": "meals",
        "columns": [
          "day",
          "meal"
        ],
        "view": {
          "sort": {
            "column": "day",
            "order": "ascending"
          }
        }
      }
    }
  }
}
```

### Can I see the weekly plan and shopping list in separate tabs?

Use Compose. Use one tab for the weekly plan and one for the shopping list.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "meal-views",
  "root": {
    "component": "tabs",
    "version": "1.1.0",
    "data": {
      "label": "Meal views",
      "tabs": [
        {
          "name": "week",
          "label": "Weekly plan"
        },
        {
          "name": "shopping",
          "label": "Shopping list"
        }
      ],
      "selected": "week"
    },
    "children": [
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Weekly plan",
          "columns": [
            "Day",
            "Meal"
          ],
          "source": {
            "source": "meals",
            "columns": [
              "day",
              "meal"
            ],
            "view": {
              "sort": {
                "column": "day",
                "order": "ascending"
              }
            }
          }
        }
      },
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Shopping list",
          "columns": [
            "Item",
            "Aisle"
          ],
          "source": {
            "source": "shopping",
            "columns": [
              "item",
              "aisle"
            ]
          }
        }
      }
    ]
  }
}
```

## Keep the default view

### Can I keep the default meal view?

Use Fill. The request asks for the default view. Give the exact default fill from the prompt.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Weekly plan note",
    "summary": "Use the weekly plan to choose meals."
  }
}
```

## When to decline

### Order these groceries for me.

Use Fill. The planner has no action to order groceries.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner cannot order groceries."
  }
}
```

### How long does the stew take to cook?

Use Fill. The facts give no cook time for the stew.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner has no information on this request."
  }
}
```

## Notes on the prompt

Choose one region for an Arrange answer. A shopping instruction goes in Shopping. Ingredient choices go in Substitutions. Each region keeps its content when the other region changes.

Put the exact default fill in the prompt if the page accepts a request to keep the default view. It lets the page show the weekly plan note through the same Fill operation.

See the [Library desk prompt notes](01-library-desk.md#notes-on-the-prompt) for the shared rules.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| An Arrange fill names a region that the page did not declare. | `unknown-region` |
| The Shopping region gets a card grid. | `not-allowed-value` |
| The Substitutions region gets more than one item. | `too-many` |

## Correction loop

Load **Refused output** for the question about lentil substitutions. The page keeps the preview in place.

### Refused output

This part of the refused output is at `arrange`. The code is `unknown-region`.

<!-- source: examples/cookbook/products.js -->
```text
  "arrange": "ingredients",
```

### Correction message

Send this message and ask for a full replacement.

<!-- source: tests/cookbook.test.mjs -->
```text
arrange (unknown-region): Use a declared region.
```

### Corrected output

Name `substitutions`, which permits a card grid.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "substitutions",
  "items": [
    {
      "component": "card-grid",
      "version": "1.1.0",
      "data": {
        "label": "Lentil substitutions",
        "cards": [
          {
            "component": "card",
            "version": "1.1.0",
            "data": {
              "title": "Chickpeas",
              "summary": "Cooked chickpeas can replace lentils in this stew."
            }
          },
          {
            "component": "card",
            "version": "1.1.0",
            "data": {
              "title": "White beans",
              "summary": "Cooked white beans can replace lentils in this stew."
            }
          }
        ]
      }
    }
  ]
}
```
