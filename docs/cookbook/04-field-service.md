# Field service desk

A dispatcher uses the desk to plan a service shift. The dispatcher checks open work orders, parts, and the technician schedule.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Try the field service desk](http://localhost:8000/examples/cookbook/try-it.html?product=field-service).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | Preview note | One card. The page supplies its author. |
| Arrange | service-answer | One plan. |
| Compose | dispatch-board | A stack can hold tables and a grid. A grid can hold a table or a card grid. The area permits up to five nodes and a depth of three. Its wide policy permits up to twelve table columns. |

The fixed region `dispatch-info` shows the sample shift notice. The page binds `orders` with order, work, site, trade, and state, `parts` with part and state, and `schedule` with day, shift, and area. There is no bound action.

## System prompt

Copy the full block. The page instructions apply where the contract brief describes a more general option. The `brief` helper reads the current component contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Field service desk.
Give one JSON object. Keep the JSON below 16000 characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
In Compose, give source and declared columns instead of inline data for these components: table, card-grid.
Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.
If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "Request unavailable" and a short reason in summary. If no fact gives the reason, use this summary: "The desk has no information on this request."
Use these page instructions if the contract brief gives a more general option.

Facts
- Waiting for parts means the work must wait until a part is available.
- Find the part in the parts list.
- Give the part name and the work order to the dispatcher.
- The desk cannot close a work order.

Surface policy
{
  "fill": {
    "component": "card"
  },
  "arrange": {
    "regions": [
      {
        "name": "service-answer",
        "allow": [
          "plan"
        ],
        "max": 1
      }
    ]
  },
  "compose": {
    "areas": [
      {
        "name": "dispatch-board",
        "allow": [
          "stack",
          "grid",
          "table",
          "card-grid"
        ],
        "children": {
          "stack": [
            "grid",
            "table"
          ],
          "grid": [
            "card-grid",
            "table"
          ]
        },
        "max_depth": 3,
        "max_nodes": 5,
        "width": "wide"
      }
    ],
    "fixed": [
      "dispatch-info"
    ]
  },
  "actions": {},
  "sources": {
    "orders": [
      {
        "name": "order",
        "type": "text"
      },
      {
        "name": "work",
        "type": "text"
      },
      {
        "name": "site",
        "type": "text"
      },
      {
        "name": "trade",
        "type": "enum",
        "values": [
          "water",
          "electrical"
        ]
      },
      {
        "name": "state",
        "type": "enum",
        "values": [
          "open",
          "closed"
        ]
      }
    ],
    "schedule": [
      {
        "name": "day",
        "type": "date"
      },
      {
        "name": "shift",
        "type": "text"
      },
      {
        "name": "area",
        "type": "text"
      }
    ],
    "parts": [
      {
        "name": "part",
        "type": "text"
      },
      {
        "name": "state",
        "type": "enum",
        "values": [
          "in stock",
          "on order"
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

plan 1.0.0
A named list of tasks in an agent plan. Each task has a unique id and shows its state as text. A polite status gives changes to existing tasks after the first fill.
- label: required, text, 1 to 80 characters
- tasks: required, list of object { id: required, text, 1 to 80 characters; name: required, text, 1 to 120 characters; state: required, one of pending, in_progress, done, failed, skipped }, 1 to 20 items
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }

stack 1.1.0
A labeled group that puts its child elements in one column or one row.
- label: required, text, 1 to 80 characters
- direction: optional, one of column, row
- gap: optional, one of small, medium, large
- density: optional, one of compact, comfortable

grid 1.1.0
A labeled group that puts its child elements in columns of equal width.
- label: required, text, 1 to 80 characters
- min_column (Minimum column width): optional, one of narrow, medium, wide
- gap: optional, one of small, medium, large
- density: optional, one of compact, comfortable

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

### What does waiting for parts mean?

Use Fill. The note explains one work state.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Waiting for parts",
    "summary": "Waiting for parts means the work must wait until a part is available."
  }
}
```

### How do I request a part?

Use Arrange. A plan gives the steps to find and request a part.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "service-answer",
  "items": [
    {
      "component": "plan",
      "version": "1.0.0",
      "data": {
        "label": "Request a part",
        "tasks": [
          {
            "id": "first",
            "name": "Find the part in the parts list.",
            "state": "pending"
          },
          {
            "id": "second",
            "name": "Give the part name and the work order to the dispatcher.",
            "state": "pending"
          }
        ]
      }
    }
  ]
}
```

### Show the parts and their state as cards.

Use Compose. A card grid makes a separate card from each row of the parts source.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "dispatch-board",
  "root": {
    "component": "card-grid",
    "version": "1.1.0",
    "data": {
      "label": "Parts",
      "labels": [
        "Part",
        "State"
      ],
      "source": {
        "source": "parts",
        "columns": [
          "part",
          "state"
        ]
      }
    }
  }
}
```

### Show open work orders grouped by trade with order, work, site, and trade.

Use Compose. The table filters for open work and groups the results by trade. The wide area permits the four requested columns.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "dispatch-board",
  "root": {
    "component": "table",
    "version": "1.2.0",
    "data": {
      "label": "Open work orders",
      "columns": [
        "Order",
        "Work",
        "Site",
        "Trade"
      ],
      "source": {
        "source": "orders",
        "columns": [
          "order",
          "work",
          "site",
          "trade"
        ],
        "view": {
          "filter": {
            "column": "state",
            "equals": "open"
          },
          "group": {
            "column": "trade"
          }
        }
      }
    }
  }
}
```

### Show open work orders by trade above the parts and the technician schedule.

Use Compose. A stack puts the open work first. A grid below it holds the parts and schedule.

The [correction loop](#correction-loop) gives the full answer.

## When to decline

### Close this work order.

Use Fill. The desk has no action to close a work order.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The desk cannot close a work order."
  }
}
```

### When will a technician reach the site?

Use Fill. The schedule gives shifts and areas. No fact or source gives a site arrival time.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The desk has no information on this request."
  }
}
```

## Notes on the prompt

Use a wide area when a work table needs more columns. The width in the policy sets the column limit. The table can scroll inside its own area on a narrow screen.

Use the view filter for open work and the group setting for trade. The state column is available to the filter even though the table shows only order, work, site, and trade. A parts card takes its title from the first source column and its fact from the next column.

See the [Library desk prompt notes](01-library-desk.md#notes-on-the-prompt) for the shared rules.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| A tree names the fixed notice as its area. | `fixed-region` |
| A grid holds a stack, which the grid policy does not permit. | `child-not-permitted` |
| A group setting names a column that the source does not declare. | `unknown-column` |

## Correction loop

Load **Refused output** for the question about the dispatch overview. The page keeps the preview in place.

### Refused output

This part of the refused output is at `compose`. The code is `fixed-region`.

<!-- source: examples/cookbook/products.js -->
```text
  "compose": "dispatch-info",
```

### Correction message

Send this message and ask for a full replacement.

<!-- source: tests/cookbook.test.mjs -->
```text
compose (fixed-region): Use one of these names: dispatch-board.
```

### Corrected output

Use `dispatch-board` as the area. The notice stays in the fixed region.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "dispatch-board",
  "root": {
    "component": "stack",
    "version": "1.1.0",
    "data": {
      "label": "Dispatch board"
    },
    "children": [
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Open work orders",
          "columns": [
            "Order",
            "Work",
            "Site",
            "Trade"
          ],
          "source": {
            "source": "orders",
            "columns": [
              "order",
              "work",
              "site",
              "trade"
            ],
            "view": {
              "filter": {
                "column": "state",
                "equals": "open"
              },
              "group": {
                "column": "trade"
              }
            }
          }
        }
      },
      {
        "component": "grid",
        "version": "1.1.0",
        "data": {
          "label": "Shift details",
          "min_column": "medium"
        },
        "children": [
          {
            "component": "card-grid",
            "version": "1.1.0",
            "data": {
              "label": "Parts",
              "labels": [
                "Part",
                "State"
              ],
              "source": {
                "source": "parts",
                "columns": [
                  "part",
                  "state"
                ]
              }
            }
          },
          {
            "component": "table",
            "version": "1.2.0",
            "data": {
              "label": "Technician schedule",
              "columns": [
                "Day",
                "Shift",
                "Area"
              ],
              "source": {
                "source": "schedule",
                "columns": [
                  "day",
                  "shift",
                  "area"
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
        ]
      }
    ]
  }
}
```
