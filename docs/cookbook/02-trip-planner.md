# Trip planner

A traveler checks the legs of a trip and the bookings for them. The traveler can select a later departure after a review.

Start the example server from the repository root with `python3 -B tools/serve.py`. Open the page and select a sample question, or paste a JSON answer. [Try the trip planner](http://localhost:8000/examples/cookbook/try-it.html?product=trip-planner).

## Surface policy

| Level | Place | What the page permits |
|---|---|---|
| Fill | Preview note | One card. The page supplies its author. |
| Arrange | trip-answer | Up to two items. The region permits a card, a plan, and an action button. |
| Compose | trip-views | Tabs and tables. Tabs hold tables. The area permits up to three nodes and a depth of two. A table can have up to six columns. |

The fixed region `trip-info` shows the sample trip notice. The action `later-departure` supplies the **Select later departure** button and the confirm step. The page binds `itinerary` with leg, day, and place, and `bookings` with booking and state.

## System prompt

Copy the full block. The page instructions apply where the contract brief describes a more general option. The `brief` helper reads the current component contracts.

<!-- source: tests/cookbook.test.mjs -->
```text
You write screen data for the Trip planner.
Give one JSON object. Keep the JSON below 16000 characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.
Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.
Use the first level below that can answer the question.
Fill: For a definition or a decline in the note, give one card fill with component, version, and data.
Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).
Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.
Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.
Give an action id in action on an action button. Copy its label and description. Omit icon and display. Use the action once. Never give a tool name or arguments. Never say that an action is complete before a receipt.
The page owns the confirm step. Omit confirm from the output.
In Compose, give source and declared columns instead of inline data for these components: table.
Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.
If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "Request unavailable" and a short reason in summary. If no fact gives the reason, use this summary: "The planner has no information on this request."
Use these page instructions if the contract brief gives a more general option.

Facts
- A transfer is the change from one vehicle to another during a trip.
- Check the itinerary before you change the departure.
- Check the booking for the next leg.
- The planner asks for confirmation before it requests a departure change.
- The planner cannot buy baggage.

Surface policy
{
  "fill": {
    "component": "card"
  },
  "arrange": {
    "regions": [
      {
        "name": "trip-answer",
        "allow": [
          "card",
          "plan",
          "action-button"
        ],
        "max": 2
      }
    ]
  },
  "compose": {
    "areas": [
      {
        "name": "trip-views",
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
      "trip-info"
    ]
  },
  "actions": {
    "later-departure": {
      "label": "Select later departure",
      "description": "Changes the departure to the later option.",
      "confirm": {
        "message": "Change to the later departure?",
        "label": "Confirm departure change"
      }
    }
  },
  "sources": {
    "itinerary": [
      {
        "name": "leg",
        "type": "text"
      },
      {
        "name": "day",
        "type": "date"
      },
      {
        "name": "place",
        "type": "text"
      }
    ],
    "bookings": [
      {
        "name": "booking",
        "type": "text"
      },
      {
        "name": "state",
        "type": "enum",
        "values": [
          "reserved",
          "held"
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

action-button 1.0.0
A button that can ask for confirmation. A pending action can offer retry and cancel. The icon and display must match the binding. The icon display shows the label on hover and focus. After a successful receipt, the button shows Done and uses a check in an icon display.
- label: required, text, 1 to 40 characters
- description: optional, text, at most 200 characters
- icon: optional, one of check, cross, edit, delete, send, retry
- display: optional, one of text, icon, both
The label must be exactly "Select later departure".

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

### What is a transfer?

Use Fill. The note defines one term.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Transfer",
    "summary": "A transfer is the change from one vehicle to another during a trip."
  }
}
```

### Which steps should I follow before I change the departure?

Use Arrange. A plan puts the review steps in order and starts them in the pending state.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "trip-answer",
  "items": [
    {
      "component": "plan",
      "version": "1.0.0",
      "data": {
        "label": "Review a departure change",
        "tasks": [
          {
            "id": "first",
            "name": "Check the itinerary before you change the departure.",
            "state": "pending"
          },
          {
            "id": "second",
            "name": "Check the booking for the next leg.",
            "state": "pending"
          }
        ]
      }
    }
  ]
}
```

### Can I change to the later departure?

Use Arrange. Show the instruction and the action in the same region. The page asks for confirmation after the first press.

The [correction loop](#correction-loop) gives the full answer.

### Show my itinerary in day order.

Use Compose. One table shows the bound itinerary in day order.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "trip-views",
  "root": {
    "component": "table",
    "version": "1.2.0",
    "data": {
      "label": "Itinerary",
      "columns": [
        "Leg",
        "Day",
        "Place"
      ],
      "source": {
        "source": "itinerary",
        "columns": [
          "leg",
          "day",
          "place"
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

### Show my itinerary and bookings in separate tabs. Start with the bookings.

Use Compose. Tabs give the bookings and itinerary separate views. The bookings show first.

<!-- source: examples/cookbook/products.js -->
```json
{
  "compose": "trip-views",
  "root": {
    "component": "tabs",
    "version": "1.1.0",
    "data": {
      "label": "Trip views",
      "tabs": [
        {
          "name": "bookings",
          "label": "Bookings"
        },
        {
          "name": "itinerary",
          "label": "Itinerary"
        }
      ],
      "selected": "bookings"
    },
    "children": [
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Bookings",
          "columns": [
            "Booking",
            "State"
          ],
          "source": {
            "source": "bookings",
            "columns": [
              "booking",
              "state"
            ]
          }
        }
      },
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Itinerary",
          "columns": [
            "Leg",
            "Day",
            "Place"
          ],
          "source": {
            "source": "itinerary",
            "columns": [
              "leg",
              "day",
              "place"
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
}
```

## When to decline

### Buy an extra bag for me.

Use Fill. The planner has no action to buy baggage.

<!-- source: examples/cookbook/products.js -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner cannot buy baggage."
  }
}
```

### When does check-in close?

Use Fill. The facts give no closing time for check-in.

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

Use a plan for steps that the person has yet to do. Pending is the start state for each review step.

The binding owns both the button text and the confirm step. The model can place the button by ID. The page asks the confirm question and waits for the next press. A sample receipt gives the result after that press.

See the [Library desk prompt notes](01-library-desk.md#notes-on-the-prompt) for the shared rules.

## Common errors the kit refuses

| Output error | Code |
|---|---|
| A change button gives its own label. | `label-mismatch` |
| An Arrange item adds a confirm field. | `unknown-field` |
| A tab name in selected does not occur in the tab list. | `not-allowed-value` |

## Correction loop

Load **Refused output** for the question about the later departure. The page keeps the preview in place.

### Refused output

This part of the refused output is at `items[1].data.label`. The code is `label-mismatch`.

<!-- source: examples/cookbook/products.js -->
```text
        "label": "Change now",
```

### Correction message

Send this message and ask for a full replacement.

<!-- source: tests/cookbook.test.mjs -->
```text
items[1].data.label (label-mismatch): Use the label of the bound action.
```

### Corrected output

Copy the label **Select later departure** from the binding.

<!-- source: examples/cookbook/products.js -->
```json
{
  "arrange": "trip-answer",
  "items": [
    {
      "component": "card",
      "version": "1.1.0",
      "data": {
        "title": "Later departure",
        "summary": "The planner asks for confirmation before it requests a departure change."
      }
    },
    {
      "component": "action-button",
      "version": "1.0.0",
      "data": {
        "label": "Select later departure",
        "description": "Changes the departure to the later option."
      },
      "action": "later-departure"
    }
  ]
}
```
