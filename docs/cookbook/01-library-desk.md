# Library desk

A library member uses the desk to check loans and holds. The member can read what to do after an overdue notice, find the oldest overdue loan, or check renewal options before going to the desk.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Open the library desk try-it page](http://localhost:8000/examples/cookbook/?product=library-desk).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | The note in the preview | One `card`. The page supplies its author. |
| Arrange | Region `desk-answer` | Up to two items, in order. Each item is a `card` or an `action-button`. |
| Compose | Area `desk-overview` | A `stack`, `tabs`, `card`, or `table`. A stack permits cards and tabs. Tabs permit tables, with one table per tab. The tree has up to five nodes and a depth of up to three. A table has up to three columns in this narrow area. |

The fixed region `desk-info` states that the preview uses a sample account. It stays above the answer.

| Binding | Level | Use |
|---|---|---|
| `check-renewal` | Arrange | **Check renewal options** checks which loans can be renewed. The page gives a sample receipt after a press. |
| `overdue_count` | Compose | **Overdue loans** has the meaning `overdue-count`. A card shows it in a `fact.value` field. |
| `loans` | Compose | The current account's loans. The columns are `title`, `due`, and `status`. |
| `holds` | Compose | The current account's holds. The columns are `title` and `state`. |

The prompt is not a security control. The surface checks the output, and the application checks the authority of the person. Bind only the data and actions that the person can use. The preview uses local fixtures for both. It requires a bound source for each table.

## System prompt

Copy the full block. The page instructions come first. Use them where the contract brief describes a more general option, such as slots or inline table rows. The `brief` helper produces the contract brief from the current contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Library desk.
Give one JSON object with at most 16384 UTF-16 code units. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button in the answer region, give { "arrange": "<region>", "items": [<fill>, ...] }.
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
Give an action id in action on an action button. Copy its label and description. Omit icon and display. Use the action once. Never give a tool name or arguments. Never say that an action is complete before a receipt.
Use fact.value bindings only in Compose. Give the bind object and omit the fact label. Use source and declared columns for a table. Omit rows. Use only literal view settings. Do not guess rows, values, or access.
Omit follow_up. The page binds no follow-up.
If the page cannot answer or do what the person asks, give a Fill with the title "Request unavailable" and a short reason in summary.
Use these page instructions if the contract brief gives a more general option.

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

table 1.2.0
Text columns and rows with optional status. Each row has one cell per column. Each status is in status_values. The sort key is a zero-based column index. Equal cells keep their order. A bound source can supply rows to sort, filter, group, page or open.
- label (Table name): required, text, 1 to 120 characters
- columns (Column headers): required, list of text (1 to 80 characters), at most 12 items
- rows: optional, list of fills of table-row, at most 500 items
- sort_key (Column index to sort): optional, integer, 0 to 11
- sort_direction: optional, one of ascending, descending
- status_values (Allowed row status values): optional, list of text (1 to 80 characters), at most 20 items
- source (Bound source): optional, bound source { source: required, a name that the page gives; columns: required, list of column names, 1 to 64 items, all different; view: optional, object { sort: optional, { column; order: ascending or descending }; filter: optional, { column; exactly one of equals, not-equals, at-least, at-most, contains with a value, or one-of with a list of 1 to 20 values } or a list of 1 to 8 of them (value: text of at most 200 characters, number, true or false); group: optional, { column; collapsed: optional, list of group values, at most 10000 items, all different (value: text of at most 10000 characters, number, true or false, null) }; page: optional, { size: 1 to 100; index: 0 to 10000 }; expand: optional, { key: the key of a row (value: text of at most 10000 characters, number, true or false) } } }
- follow_up (Follow-up action): optional, object { followUp: required, an id that the page gives; label: required, text, 1 to 80 characters }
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

### What is an overdue notice?

Use Fill. A short definition fits in the note that the page placed.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Overdue notice",
    "summary": "The library sends this notice when a loan passes its due date. Return the item or check if you can renew it."
  }
}
```

### How do I return a loan?

Use Arrange. This question needs instructions only. The region can show one card and leave out the action button used in the next answer.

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
        "summary": "Bring the item to the return slot. If the slot is closed, take the item to the desk."
      }
    }
  ]
}
```

### How can I check which loans I can renew?

Use Arrange. Put the instructions before the bound button in the same region. The person can read the instructions before they start the check.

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

Use Compose. The table uses the bound source. The start view filters by status and sorts by due date. The title and due date are the two visible columns.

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

Use Compose. A stack keeps the checked count above the tabs. Each tab has one table, and the first tab shows the overdue loans. The [correction loop](#correction-loop) gives the full tree.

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

Use Fill to give the reason in the note. The sources cover the current account only.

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

## Notes on the prompt

- Name the page so that the model uses the library terms of this example.
- Ask for one JSON object within the input limit. The page can parse it directly. Plain text is enough for the kit to show the labels and messages.
- Give the three output shapes and the order in which to try them. Start with the level that gives the model the least control over the page. State the child order and start tab so that each label opens the intended panel.
- Give the policy with the contract brief. The contracts describe components in general. The policy limits where the page can place each one. The page supplies the actor and keeps the account notice in place.
- Give the action id and its visible text so the button describes the bound operation. Omit the display fields because the binding uses the default button. Use one control for each operation. The application supplies the tool and its arguments, and the receipt gives the outcome.
- Give the names and meanings of checked values. Leave the fact label to the binding so that the checked count keeps its label. Give the source columns and types so that the model can choose a legal view. Use literal view settings so that the source can compare them with its typed columns. The page supplies the rows and checks access to them.
- Omit follow-ups because this page has no follow-up binding.
- Give a regular card as the decline form. The page can show the reason without starting an action or selecting a source.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| A tree names the fixed region `desk-info` as its area. | `fixed-region` |
| A stack has a table as its direct child. | `child-not-permitted` |
| A Compose card gives a literal count in `fact.value`. | `model-text-not-allowed` |
| A table names a source column that the page did not declare. | `unknown-column` |
| An Arrange button names an action that the page did not bind. | `unknown-action` |
| An Arrange button changes the label of a bound action. | `label-mismatch` |
| An Arrange item sets its own author. | `not-allowed-value` |

## Correction loop

For the account overview question, load the sample marked **Refused output**. The first table asks for the undeclared column `borrower`. The surface refuses the full tree with `unknown-column` and keeps the preview in place.

### Refused output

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
                "Borrower"
              ],
              "source": {
                "source": "loans",
                "columns": [
                  "title",
                  "borrower"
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

### Correction message

The page calls `correction(errors)` with the structured errors. Send the correction message and ask for a full replacement tree.


<!-- source: tests/cookbook.test.mjs -->
```text
root.children[1].children[0].data.source.columns[1] (unknown-column): Use one of these names: title, due, status.
```

### Corrected output

Use the declared column `due` and the header **Due**. The count and the tab layout stay the same.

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
