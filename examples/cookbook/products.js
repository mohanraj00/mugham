// Product facts, page data, and fixed example outputs.
export const products = {
  "library-desk": {
    "title": "Library desk",
    "fill": "card",
    "defaultFill": {
      "title": "Desk note",
      "summary": "Paste an answer or load a sample to see a preview."
    },
    "facts": [
      "The library sends an overdue notice when a loan passes its due date.",
      "Return the item or check if you can renew it.",
      "Bring the item to the library desk.",
      "Select Check renewal options.",
      "The check leaves the due dates as they are.",
      "This desk cannot waive fees.",
      "Ask the library desk to review the fees.",
      "This desk can show only your loans.",
      "It cannot show another member's loan history."
    ],
    "noAnswer": "The library desk has no information on this request.",
    "sourceOnly": [
      "table"
    ],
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
    "summary": "The library sends an overdue notice when a loan passes its due date. Return the item or check if you can renew it."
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
        "summary": "Bring the item to the library desk."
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
        id: "decline-loan-period",
        question: "What is the loan period for a new item?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The library desk has no information on this request."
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
                "Due"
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
  },
  "trip-planner": {
    "title": "Trip planner",
    "fill": "card",
    "defaultFill": {
      "title": "Trip note",
      "summary": "Paste an answer or load a sample to see a preview."
    },
    "facts": [
      "A transfer is the change from one vehicle to another during a trip.",
      "Check the itinerary before you change the departure.",
      "Check the booking for the next leg.",
      "The planner asks for confirmation before it requests a departure change.",
      "The planner cannot buy baggage."
    ],
    "noAnswer": "The planner has no information on this request.",
    "sourceOnly": [
      "table"
    ],
    "fixed": {
      "trip-info": "This preview uses a sample trip."
    },
    "surface": {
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
      ],
      "compose": [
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
      ],
      "actions": {
        "later-departure": {
          "tool": "trip.change_departure",
          "arguments": {
            "choice": "late-connection"
          },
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
          "leg",
          "day",
          "place"
        ],
        "bookings": [
          "booking",
          "state"
        ]
      },
      "actor": {
        "type": "agent",
        "id": "trip-helper",
        "name": "Trip planner helper"
      }
    },
    "sources": {
      "itinerary": {
        "columns": [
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
        "rows": [
          {
            "leg": "Ferry",
            "day": "2026-12-13",
            "place": "Reedwatch Pier"
          },
          {
            "leg": "Shuttle",
            "day": "2026-12-14",
            "place": "Juniper Basin"
          }
        ]
      },
      "bookings": {
        "columns": [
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
        ],
        "rows": [
          {
            "booking": "Pier ferry seat",
            "state": "reserved"
          },
          {
            "booking": "Basin shuttle seat",
            "state": "held"
          }
        ]
      }
    },
    "receipts": {
      "later-departure": "The sample service accepted the departure change."
    },
    "samples": [
      {
        id: "transfer",
        question: "What is a transfer?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Transfer",
    "summary": "A transfer is the change from one vehicle to another during a trip."
  }
}`,
      },
      {
        id: "review-change",
        question: "Which steps should I follow before I change the departure?",
        output: `{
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
}`,
      },
      {
        id: "later-departure",
        question: "Can I change to the later departure?",
        output: `{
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
}`,
      },
      {
        id: "itinerary",
        question: "Show my itinerary in day order.",
        output: `{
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
}`,
      },
      {
        id: "trip-tabs",
        question: "Show my itinerary and bookings in separate tabs. Start with the bookings.",
        output: `{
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
}`,
      },
      {
        id: "decline-baggage",
        question: "Buy an extra bag for me.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner cannot buy baggage."
  }
}`,
      },
      {
        id: "decline-check-in",
        question: "When does check-in close?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner has no information on this request."
  }
}`,
      },
      {
        id: "later-departure-refused",
        question: "Can I change to the later departure?",
        label: "Refused output",
        output: `{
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
        "label": "Change now",
        "description": "Changes the departure to the later option."
      },
      "action": "later-departure"
    }
  ]
}`,
      }
    ]
  },
};
