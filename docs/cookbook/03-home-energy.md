# Home energy monitor

A person checks energy use at home. The monitor shows daily readings and the total use and standby use for the same days.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Try the home energy monitor](http://localhost:8000/examples/cookbook/try-it.html?product=home-energy).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | Preview note | One card. The page supplies its author. |
| Arrange | energy-answer | One plan. |
| Compose | meter-views | A stack can hold a grid and tabs. A grid holds cards. Tabs can hold a chart or a table. The area permits up to eight nodes and a depth of three. A table can have up to six columns. |

The fixed region `meter-info` shows the sample meter notice. The page binds `total_use` as **Total use** and `standby_use` as **Standby use**. The source `daily` has day, energy, and standby columns. There is no bound action.

## System prompt

Copy the full block. The page instructions apply where the contract brief describes a more general option. The `brief` helper reads the current component contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Home energy monitor.
Give one JSON object. Keep the JSON below 16000 characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
Use fact.value bindings only in Compose. Give the bind object and omit the fact label.
In Compose, give source and declared columns instead of inline data for these components: table, chart.
Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.
If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "Request unavailable" and a short reason in summary. If no fact gives the reason, use this summary: "The monitor has no information on this request."
Use these page instructions if the contract brief gives a more general option.

Facts
- Standby use is the energy a device uses while it waits to start.
- Check which devices use energy in standby.
- Use the off switch on a device if its instructions permit it.
- The monitor cannot switch off devices.
- The daily source gives energy and standby use in kWh.

Surface policy
{
  "fill": {
    "component": "card"
  },
  "arrange": {
    "regions": [
      {
        "name": "energy-answer",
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
        "name": "meter-views",
        "allow": [
          "stack",
          "grid",
          "tabs",
          "card",
          "table",
          "chart"
        ],
        "children": {
          "stack": [
            "grid",
            "tabs"
          ],
          "grid": [
            "card"
          ],
          "tabs": [
            "table",
            "chart"
          ]
        },
        "max_depth": 3,
        "max_nodes": 8,
        "width": "medium",
        "bound": {
          "fact.value": [
            "total-energy",
            "standby-energy"
          ]
        }
      }
    ],
    "fixed": [
      "meter-info"
    ]
  },
  "actions": {},
  "sources": {
    "daily": [
      {
        "name": "day",
        "type": "date"
      },
      {
        "name": "energy",
        "type": "number"
      },
      {
        "name": "standby",
        "type": "number"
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

chart 1.1.0
An SVG chart with a table view. Each series has one value per category. Stacks keep positive and negative totals separate. Arrow keys move through the points and wrap. Instead of series, a chart can show a bound source: the first column gives the categories, and each other column is a series.
- title (Chart title): required, text, 1 to 120 characters
- type (Chart type): required, one of bar, line, stacked_bar
- categories (Categories or dates as text): optional, list of text (1 to 80 characters), at most 50 items
- series (Data series): optional, list of fills of chart-series, at most 6 items
- units (Value units): required, text, 1 to 40 characters
- x_label (Horizontal axis label): required, text, 1 to 80 characters
- y_label (Vertical axis label): required, text, 1 to 80 characters
- source (Bound source): optional, bound source { source: required, a name that the page gives; columns: required, list of column names, 1 to 64 items, all different; view: optional, object { sort: optional, { column; order: ascending or descending }; filter: optional, { column; exactly one of equals, not-equals, at-least, at-most, contains with a value, or one-of with a list of 1 to 20 values } or a list of 1 to 8 of them (value: text of at most 200 characters, number, true or false); page: optional, { size: 1 to 100; index: 0 to 10000 } } }
- labels (Series labels): optional, list of text (1 to 80 characters), at most 6 items
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }
Give exactly one of series or source.
With source, labels is required: one item for each of its columns after the first, and at least 2 columns. Without source, do not give labels.

fact 1.0.0 (part)
A label and a value in a card.
- value: required, only a bound value, no text: { "bind": "total_use" } or { "bind": "standby_use" }

table-row 1.0.0 (part)
A row in a table. Cells follow the column order. The optional status is text from the application or the service. The table checks the cell count and the allowed status values.
- cells: required, list of text (at most 500 characters), at most 12 items
- status (Row status): optional, text, 1 to 80 characters

chart-series 1.0.0 (part)
A named series in a chart. Values follow the category order. The chart checks that the value count equals the category count.
- label (Series label): required, text, 1 to 80 characters
- values: required, list of number (-1000000000000 to 1000000000000), at most 50 items

Bound values
- total_use: "Total use", meaning total-energy
- standby_use: "Standby use", meaning standby-energy
```

## Sample questions

The answers in this chapter are written examples. No run of the prompt on a model made them. See [Sample outputs](README.md#sample-outputs).

### What is standby use?

Use Fill. The note defines standby use.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Standby use",
    "summary": "Standby use is the energy a device uses while it waits to start."
  }
}
```

### What can I change first to save energy?

Use Arrange. A plan puts the two saving steps in order.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "energy-answer",
  "items": [
    {
      "component": "plan",
      "version": "1.0.0",
      "data": {
        "label": "Saving plan",
        "tasks": [
          {
            "id": "first",
            "name": "Check which devices use energy in standby.",
            "state": "pending"
          },
          {
            "id": "second",
            "name": "Use the off switch on a device if its instructions permit it.",
            "state": "pending"
          }
        ]
      }
    }
  ]
}
```

### Show the checked total and standby use side by side.

Use Compose. A grid places the two checked totals in separate cards.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "meter-views",
  "root": {
    "component": "grid",
    "version": "1.1.0",
    "data": {
      "label": "Energy totals",
      "min_column": "medium"
    },
    "children": [
      {
        "component": "card",
        "version": "1.1.0",
        "data": {
          "title": "Meter total",
          "facts": [
            {
              "component": "fact",
              "version": "1.0.0",
              "data": {
                "value": {
                  "bind": "total_use"
                }
              }
            }
          ]
        }
      },
      {
        "component": "card",
        "version": "1.1.0",
        "data": {
          "title": "Standby total",
          "facts": [
            {
              "component": "fact",
              "version": "1.0.0",
              "data": {
                "value": {
                  "bind": "standby_use"
                }
              }
            }
          ]
        }
      }
    ]
  }
}
```

### Show daily energy and standby use by day in a table.

Use Compose. One table shows the daily source with three columns.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "meter-views",
  "root": {
    "component": "table",
    "version": "1.2.0",
    "data": {
      "label": "Daily energy",
      "columns": [
        "Day",
        "Energy",
        "Standby"
      ],
      "source": {
        "source": "daily",
        "columns": [
          "day",
          "energy",
          "standby"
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

### Show the checked totals above a chart and a table of the same days. Start with the chart.

Use Compose. A stack puts the two totals above tabs that show a chart and a table from the same source.

The [correction loop](#correction-loop) gives the full answer.

## When to decline

### Switch my devices off now.

Use Fill. The monitor has no action to switch a device off.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The monitor cannot switch off devices."
  }
}
```

### What price does the meter use for energy?

Use Fill. The facts give no price for energy.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The monitor has no information on this request."
  }
}
```

## Notes on the prompt

Use two binding names for two measures. Each fact keeps the meaning and unit of its own binding.

The chart and the table use the same source and sort order. Give the chart a category column first. Give one label for each numeric series after that column. Use the unit from the product facts. Give the table one header for every selected column. Each view can select different columns from the same rows.

See the [Library desk prompt notes](01-library-desk.md#notes-on-the-prompt) for the shared rules.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| A chart gives more labels than numeric series. | `count-mismatch` |
| A Compose fact uses text in place of its binding. | `model-text-not-allowed` |
| A chart names a source that the page did not declare. | `unknown-source` |

## Correction loop

Load **Refused output** for the question about the meter overview. The page keeps the preview in place.

### Refused output

This part of the refused output is at `root.children[1].children[0].data.labels`. The code is `count-mismatch`.

<!-- source: examples/cookbook/products.js -->
```text
              "labels": [
                "Energy",
                "Standby"
              ]
```

### Correction message

Send this message and ask for a full replacement.

<!-- source: tests/cookbook.test.mjs -->
```text
root.children[1].children[0].data.labels (count-mismatch): Give one for each column of the field source after the first.
```

### Corrected output

Keep **Energy** as the one series label. The chart has one numeric column after day.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "meter-views",
  "root": {
    "component": "stack",
    "version": "1.1.0",
    "data": {
      "label": "Meter overview"
    },
    "children": [
      {
        "component": "grid",
        "version": "1.1.0",
        "data": {
          "label": "Energy totals",
          "min_column": "medium"
        },
        "children": [
          {
            "component": "card",
            "version": "1.1.0",
            "data": {
              "title": "Meter total",
              "facts": [
                {
                  "component": "fact",
                  "version": "1.0.0",
                  "data": {
                    "value": {
                      "bind": "total_use"
                    }
                  }
                }
              ]
            }
          },
          {
            "component": "card",
            "version": "1.1.0",
            "data": {
              "title": "Standby total",
              "facts": [
                {
                  "component": "fact",
                  "version": "1.0.0",
                  "data": {
                    "value": {
                      "bind": "standby_use"
                    }
                  }
                }
              ]
            }
          }
        ]
      },
      {
        "component": "tabs",
        "version": "1.1.0",
        "data": {
          "label": "Daily views",
          "tabs": [
            {
              "name": "chart",
              "label": "Chart"
            },
            {
              "name": "table",
              "label": "Table"
            }
          ],
          "selected": "chart"
        },
        "children": [
          {
            "component": "chart",
            "version": "1.1.0",
            "data": {
              "title": "Energy by day",
              "type": "bar",
              "units": "kWh",
              "x_label": "Day",
              "y_label": "Energy",
              "source": {
                "source": "daily",
                "columns": [
                  "day",
                  "energy"
                ],
                "view": {
                  "sort": {
                    "column": "day",
                    "order": "ascending"
                  }
                }
              },
              "labels": [
                "Energy"
              ]
            }
          },
          {
            "component": "table",
            "version": "1.2.0",
            "data": {
              "label": "Daily energy",
              "columns": [
                "Day",
                "Energy",
                "Standby"
              ],
              "source": {
                "source": "daily",
                "columns": [
                  "day",
                  "energy",
                  "standby"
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
