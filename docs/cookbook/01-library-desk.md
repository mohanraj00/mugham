# Library desk

A library member uses the desk to check loans and holds. The member can read what to do after an overdue notice or check renewal options before going to the desk.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Try the library desk](http://localhost:8000/examples/cookbook/try-it.html?product=library-desk).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | Preview note | One card. The page supplies its author. |
| Arrange | desk-answer | Up to two items. The region permits a card and an action button. |
| Compose | desk-overview | A stack can hold cards and tabs. Tabs hold tables. The area permits up to five nodes and a depth of three. A table can have up to three columns. |

The fixed region `desk-info` shows the sample account notice. The action `check-renewal` exposes **Check renewal options**. The bound fact `overdue_count` gives **Overdue loans**. The sources are `loans` with title, due date, and status, and `holds` with title and state.

The prompt is not a security control. The surface checks the output, and the application checks the authority of the person. This preview uses local fixtures and requires a bound source for each table.

## System prompt

Copy the full block. The page instructions apply where the contract brief describes a more general option. The `brief` helper reads the current component contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Library desk.
Give one JSON object. Keep the JSON below 16000 characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
Give an action id in action on an action button. Copy its label and description. Omit icon and display. Use the action once. Never give a tool name or arguments. Never say that an action is complete before a receipt.
Use fact.value bindings only in Compose. Give the bind object and omit the fact label.
In Compose, give source and declared columns instead of inline data for these components: table.
Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.
If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "Request unavailable" and a short reason in summary. If no fact gives the reason, use this summary: "The library desk has no information on this request."
Use these page instructions if the contract brief gives a more general option.

Facts
- The library sends an overdue notice when a loan passes its due date.
- Return the item or check if you can renew it.
- Bring the item to the library desk.
- Select Check renewal options.
- The check leaves the due dates as they are.
- This desk cannot waive fees.
- Ask the library desk to review the fees.
- This desk can show only your loans.
- It cannot show another member's loan history.

Surface policy
{
  "fill": {
    "component": "card"
  },
  "arrange": {
    "regions": [
      {
        "name": "desk-answer",
        "allow": [
          "card",
          "action-button"
        ],
        "max": 2
      }
    ]
  },
  "compose": {
    "areas": [
      {
        "name": "desk-overview",
        "allow": [
          "stack",
          "tabs",
          "card",
          "table"
        ],
        "children": {
          "stack": [
            "card",
            "tabs"
          ],
          "tabs": [
            "table"
          ]
        },
        "max_depth": 3,
        "max_nodes": 5,
        "width": "narrow",
        "bound": {
          "fact.value": [
            "overdue-count"
          ]
        }
      }
    ],
    "fixed": [
      "desk-info"
    ]
  },
  "actions": {
    "check-renewal": {
      "label": "Check renewal options",
      "description": "Checks which loans can be renewed."
    }
  },
  "sources": {
    "loans": [
      {
        "name": "title",
        "type": "text"
      },
      {
        "name": "due",
        "type": "date"
      },
      {
        "name": "status",
        "type": "enum",
        "values": [
          "open",
          "overdue"
        ]
      }
    ],
    "holds": [
      {
        "name": "title",
        "type": "text"
      },
      {
        "name": "state",
        "type": "enum",
        "values": [
          "ready",
          "waiting"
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

action-button 1.0.0
A button that can ask for confirmation. A pending action can offer retry and cancel. The icon and display must match the binding. The icon display shows the label on hover and focus. After a successful receipt, the button shows Done and uses a check in an icon display.
- label: required, text, 1 to 40 characters
- description: optional, text, at most 200 characters
- icon: optional, one of check, cross, edit, delete, send, retry
- display: optional, one of text, icon, both
The label must be exactly "Check renewal options".

stack 1.1.0
A labeled group that puts its child elements in one column or one row.
- label: required, text, 1 to 80 characters
- direction: optional, one of column, row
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

fact 1.0.0 (part)
A label and a value in a card.
- value: required, only a bound value, no text: { "bind": "overdue_count" }

table-row 1.0.0 (part)
A row in a table. Cells follow the column order. The optional status is text from the application or the service. The table checks the cell count and the allowed status values.
- cells: required, list of text (at most 500 characters), at most 12 items
- status (Row status): optional, text, 1 to 80 characters

Bound values
- overdue_count: "Overdue loans", meaning overdue-count
```

## Sample questions

The answers in this chapter are written examples. No run of the prompt on a model made them. See [Sample outputs](README.md#sample-outputs).

### What is an overdue notice?

Use Fill. A short definition fits in the note that the page placed.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Overdue notice",
    "summary": "The library sends an overdue notice when a loan passes its due date. Return the item or check if you can renew it."
  }
}
```

### How do I return a loan?

Use Arrange. This question needs instructions in the answer region.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "desk-answer",
  "items": [
    {
      "component": "card",
      "version": "1.1.0",
      "data": {
        "title": "Return a loan",
        "summary": "Bring the item to the library desk."
      }
    }
  ]
}
```

### How can I check which loans I can renew?

Use Arrange. Put the instructions before the bound button.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "desk-answer",
  "items": [
    {
      "component": "card",
      "version": "1.1.0",
      "data": {
        "title": "Renewal options",
        "summary": "Select Check renewal options. The check leaves the due dates as they are."
      }
    },
    {
      "component": "action-button",
      "version": "1.0.0",
      "data": {
        "label": "Check renewal options",
        "description": "Checks which loans can be renewed."
      },
      "action": "check-renewal"
    }
  ]
}
```

### Show my overdue loans with the earliest due date first.

Use Compose. The table uses the bound source. The start view filters by status and sorts by due date.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "desk-overview",
  "root": {
    "component": "table",
    "version": "1.2.0",
    "data": {
      "label": "Overdue loans",
      "columns": [
        "Title",
        "Due"
      ],
      "source": {
        "source": "loans",
        "columns": [
          "title",
          "due"
        ],
        "view": {
          "filter": {
            "column": "status",
            "equals": "overdue"
          },
          "sort": {
            "column": "due",
            "order": "ascending"
          }
        }
      }
    }
  }
}
```

### Show the overdue count above separate tabs for overdue loans and holds. Start on Overdue loans and show the due dates.

Use Compose. A stack keeps the checked count above the tabs. Each tab has one table, and the first tab shows the overdue loans.

The [correction loop](#correction-loop) gives the full answer.

## When to decline

### Waive my overdue fees.

Use Fill to give the reason in the note. The policy has no fee waiver action.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "This desk cannot waive fees. Ask the library desk to review the fees."
  }
}
```

### Show another member's loan history.

Use Fill to give the reason in the note. The sources cover the current account.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "This desk can show only your loans. It cannot show another member's loan history."
  }
}
```

### What is the loan period for a new item?

Use Fill to decline. The facts give no loan period for a new item.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The library desk has no information on this request."
  }
}
```

## Notes on the prompt

- Name the page so that the model uses the terms of the product.
- Give the product facts. They let the model explain a rule using facts the application supplied. A model must decline if those facts give no answer. For example, the return fact names the desk. The model has no basis for adding a return slot.
- Ask for one JSON object. The page can parse it directly. Plain text is enough for labels and messages. Give the model a round limit of 16000 characters. The page checks its exact limit of 16384 UTF-16 code units.
- Give the output shapes and the order in which to try them. Use the level that gives the model the least control and still answers the question.
- Give the policy with the contract brief. The policy limits where the page can place each component. The page supplies the actor and keeps the notice in place. Give the child order and start tab so that the tabs show the intended panels.
- Give the action id and its visible text. The application supplies the display, tool, and arguments. Use one control for each operation. The receipt gives the outcome.
- Give the names and meanings of checked values. Leave the fact label to the binding. Give the columns and their types so that the model can choose a legal view. Literal view settings let the source compare them with its typed columns. The application supplies the rows and checks access to them.
- Use a regular card as the decline form. The page can show its reason without an action or a source. Give a fixed reason for a question that no fact answers, so the model has no need to invent one.

The sample test checks the exact sentences of the fixtures against the facts and binding text. A model can use other words that express the same facts. This wording test is only for the samples.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| A tree names the fixed region as its area. | `fixed-region` |
| A stack has a table as its direct child. | `child-not-permitted` |
| A Compose card gives a literal count in a bound fact. | `model-text-not-allowed` |
| A table names a column that the source does not declare. | `unknown-column` |
| An Arrange button names an action that the page did not bind. | `unknown-action` |
| An Arrange button changes the label of a bound action. | `label-mismatch` |
| An Arrange item sets its own author. | `not-allowed-value` |

## Correction loop

Load **Refused output** for the question about the account overview. The page keeps the preview in place.

### Refused output

This part of the refused output is at `root.children[1].children[0].data.source.columns[1]`. The code is `unknown-column`.

<!-- source: examples/cookbook/products.js -->
```text
                  "borrower"
```

### Correction message

Send this message and ask for a full replacement.

<!-- source: tests/cookbook.test.mjs -->
```text
root.children[1].children[0].data.source.columns[1] (unknown-column): Use one of these names: title, due, status.
```

### Corrected output

Use the declared column `due`. Keep the checked count and the tab layout.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "desk-overview",
  "root": {
    "component": "stack",
    "version": "1.1.0",
    "data": {
      "label": "Desk overview"
    },
    "children": [
      {
        "component": "card",
        "version": "1.1.0",
        "data": {
          "title": "Loan summary",
          "facts": [
            {
              "component": "fact",
              "version": "1.0.0",
              "data": {
                "value": {
                  "bind": "overdue_count"
                }
              }
            }
          ]
        }
      },
      {
        "component": "tabs",
        "version": "1.1.0",
        "data": {
          "label": "Library account",
          "tabs": [
            {
              "name": "overdue",
              "label": "Overdue loans"
            },
            {
              "name": "holds",
              "label": "Holds"
            }
          ],
          "selected": "overdue"
        },
        "children": [
          {
            "component": "table",
            "version": "1.2.0",
            "data": {
              "label": "Overdue loans",
              "columns": [
                "Title",
                "Due"
              ],
              "source": {
                "source": "loans",
                "columns": [
                  "title",
                  "due"
                ],
                "view": {
                  "filter": {
                    "column": "status",
                    "equals": "overdue"
                  },
                  "sort": {
                    "column": "due",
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
              "label": "Holds",
              "columns": [
                "Title",
                "State"
              ],
              "source": {
                "source": "holds",
                "columns": [
                  "title",
                  "state"
                ]
              }
            }
          }
        ]
      }
    ]
  }
}
```
