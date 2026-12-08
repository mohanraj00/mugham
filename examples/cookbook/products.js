// The product data and the example outputs for the cookbook.
export const products = {
  "library-desk": {
    "title": "Library desk",
    "fill": "card",
    "defaultFill": {
      "title": "Desk note",
      "summary": "Paste an answer or load a sample to see a preview."
    },
    "fixed": {
      "desk-info": "This preview uses a sample library account."
    },
    "surface": {
      "regions": [
        {
          "name": "desk-answer",
          "allow": [
            "card",
            "action-button"
          ],
          "max": 2
        }
      ],
      "compose": [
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
      ],
      "actions": {
        "check-renewal": {
          "tool": "desk.check_renewal",
          "label": "Check renewal options",
          "description": "Checks which loans can be renewed."
        }
      },
      "values": {
        "overdue_count": {
          "label": "Overdue loans",
          "meaning": "overdue-count",
          "value": "2"
        }
      },
      "sources": {
        "loans": [
          "title",
          "due",
          "status"
        ],
        "holds": [
          "title",
          "state"
        ]
      },
      "actor": {
        "type": "agent",
        "id": "desk-helper",
        "name": "Desk helper"
      }
    },
    "sources": {
      "loans": {
        "columns": [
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
        "rows": [
          {
            "title": "Rain Clocks of Fern Hollow",
            "due": "2026-11-25",
            "status": "overdue"
          },
          {
            "title": "Lantern Seeds of the Salt Marsh",
            "due": "2026-11-20",
            "status": "overdue"
          },
          {
            "title": "Moth Paths under Blue Slate",
            "due": "2026-12-18",
            "status": "open"
          }
        ]
      },
      "holds": {
        "columns": [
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
        ],
        "rows": [
          {
            "title": "Cloud Nets for Reed Boats",
            "state": "ready"
          },
          {
            "title": "Clay Bells of the Dune Garden",
            "state": "waiting"
          }
        ]
      }
    },
    "receipts": {
      "check-renewal": "The sample check is complete. One loan can be renewed."
    },
    "samples": [
      {
        id: "overdue-notice",
        question: "What is an overdue notice?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Overdue notice",
    "summary": "The library sends this notice when a loan passes its due date. Return the item or check if you can renew it."
  }
}`,
      },
      {
        id: "return-loan",
        question: "How do I return a loan?",
        output: `{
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
}`,
      },
      {
        id: "check-renewal",
        question: "How can I check which loans I can renew?",
        output: `{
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
}`,
      },
      {
        id: "overdue-loans",
        question: "Show my overdue loans with the earliest due date first.",
        output: `{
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
}`,
      },
      {
        id: "account-overview",
        question: "Show the overdue count above separate tabs for overdue loans and holds. Start on Overdue loans and show the due dates.",
        output: `{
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
}`,
      },
      {
        id: "decline-waiver",
        question: "Waive my overdue fees.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "This desk cannot waive fees. Ask the library desk to review the fees."
  }
}`,
      },
      {
        id: "decline-other-member",
        question: "Show another member's loan history.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "This desk can show only your loans. It cannot show another member's loan history."
  }
}`,
      },
      {
        id: "account-overview-refused",
        question: "Show the overdue count above separate tabs for overdue loans and holds. Start on Overdue loans and show the due dates.",
        label: "Refused output",
        output: `{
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
}`,
      }
    ]
  }
};
