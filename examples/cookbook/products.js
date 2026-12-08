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
  "home-energy": {
    "title": "Home energy monitor",
    "fill": "card",
    "defaultFill": {
      "title": "Meter note",
      "summary": "Paste an answer or load a sample to see a preview."
    },
    "facts": [
      "Standby use is the energy a device uses while it waits to start.",
      "Check which devices use energy in standby.",
      "Use the off switch on a device if its instructions permit it.",
      "The monitor cannot switch off devices.",
      "The daily source gives energy and standby use in kWh."
    ],
    "noAnswer": "The monitor has no information on this request.",
    "sourceOnly": [
      "table",
      "chart"
    ],
    "fixed": {
      "meter-info": "This preview uses a sample meter."
    },
    "surface": {
      "regions": [
        {
          "name": "energy-answer",
          "allow": [
            "plan"
          ],
          "max": 1
        }
      ],
      "compose": [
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
      ],
      "actions": {},
      "values": {
        "total_use": {
          "value": "21",
          "label": "Total use",
          "meaning": "total-energy",
          "unit": "kWh"
        },
        "standby_use": {
          "value": "5",
          "label": "Standby use",
          "meaning": "standby-energy",
          "unit": "kWh"
        }
      },
      "sources": {
        "daily": [
          "day",
          "energy",
          "standby"
        ]
      },
      "actor": {
        "type": "agent",
        "id": "energy-helper",
        "name": "Home energy monitor helper"
      }
    },
    "sources": {
      "daily": {
        "columns": [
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
        ],
        "rows": [
          {
            "day": "2026-12-14",
            "energy": 9,
            "standby": 2
          },
          {
            "day": "2026-12-15",
            "energy": 12,
            "standby": 3
          }
        ]
      }
    },
    "receipts": {},
    "samples": [
      {
        id: "standby",
        question: "What is standby use?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Standby use",
    "summary": "Standby use is the energy a device uses while it waits to start."
  }
}`,
      },
      {
        id: "saving-plan",
        question: "What can I change first to save energy?",
        output: `{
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
}`,
      },
      {
        id: "energy-totals",
        question: "Show the checked total and standby use side by side.",
        output: `{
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
}`,
      },
      {
        id: "daily-table",
        question: "Show daily energy and standby use by day in a table.",
        output: `{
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
}`,
      },
      {
        id: "meter-overview",
        question: "Show the checked totals above a chart and a table of the same days. Start with the chart.",
        output: `{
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
}`,
      },
      {
        id: "decline-switch",
        question: "Switch my devices off now.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The monitor cannot switch off devices."
  }
}`,
      },
      {
        id: "decline-price",
        question: "What price does the meter use for energy?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The monitor has no information on this request."
  }
}`,
      },
      {
        id: "meter-overview-refused",
        question: "Show the checked totals above a chart and a table of the same days. Start with the chart.",
        label: "Refused output",
        output: `{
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
                "Energy",
                "Standby"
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
}`,
      }
    ]
  },
  "field-service": {
    "title": "Field service desk",
    "fill": "card",
    "defaultFill": {
      "title": "Dispatch note",
      "summary": "Paste an answer or load a sample to see a preview."
    },
    "facts": [
      "Waiting for parts means the work must wait until a part is available.",
      "Find the part in the parts list.",
      "Give the part name and the work order to the dispatcher.",
      "The desk cannot close a work order."
    ],
    "noAnswer": "The desk has no information on this request.",
    "sourceOnly": [
      "table",
      "card-grid"
    ],
    "fixed": {
      "dispatch-info": "This preview uses a sample service shift."
    },
    "surface": {
      "regions": [
        {
          "name": "service-answer",
          "allow": [
            "plan"
          ],
          "max": 1
        }
      ],
      "compose": [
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
      ],
      "actions": {},
      "sources": {
        "orders": [
          "order",
          "work",
          "site",
          "trade",
          "state"
        ],
        "schedule": [
          "day",
          "shift",
          "area"
        ],
        "parts": [
          "part",
          "state"
        ]
      },
      "actor": {
        "type": "agent",
        "id": "field-helper",
        "name": "Field service desk helper"
      }
    },
    "sources": {
      "orders": {
        "columns": [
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
        "rows": [
          {
            "order": "WO-A",
            "work": "Check pump",
            "site": "Sedge Court",
            "trade": "water",
            "state": "open"
          },
          {
            "order": "WO-B",
            "work": "Check lamp",
            "site": "Flint Yard",
            "trade": "electrical",
            "state": "open"
          },
          {
            "order": "WO-C",
            "work": "Inspect drain",
            "site": "Rush Bend",
            "trade": "water",
            "state": "closed"
          }
        ]
      },
      "schedule": {
        "columns": [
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
        "rows": [
          {
            "day": "2026-12-15",
            "shift": "Early",
            "area": "North bank"
          },
          {
            "day": "2026-12-16",
            "shift": "Late",
            "area": "South bank"
          }
        ]
      },
      "parts": {
        "columns": [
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
        ],
        "rows": [
          {
            "part": "Pump seal",
            "state": "in stock"
          },
          {
            "part": "Lamp cover",
            "state": "on order"
          }
        ]
      }
    },
    "receipts": {},
    "samples": [
      {
        id: "waiting-for-parts",
        question: "What does waiting for parts mean?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Waiting for parts",
    "summary": "Waiting for parts means the work must wait until a part is available."
  }
}`,
      },
      {
        id: "request-part",
        question: "How do I request a part?",
        output: `{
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
}`,
      },
      {
        id: "parts",
        question: "Show the parts and their state as cards.",
        output: `{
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
}`,
      },
      {
        id: "open-orders",
        question: "Show open work orders grouped by trade with order, work, site, and trade.",
        output: `{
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
}`,
      },
      {
        id: "dispatch-overview",
        question: "Show open work orders by trade above the parts and the technician schedule.",
        output: `{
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
}`,
      },
      {
        id: "decline-close",
        question: "Close this work order.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The desk cannot close a work order."
  }
}`,
      },
      {
        id: "decline-arrival",
        question: "When will a technician reach the site?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The desk has no information on this request."
  }
}`,
      },
      {
        id: "dispatch-overview-refused",
        question: "Show open work orders by trade above the parts and the technician schedule.",
        label: "Refused output",
        output: `{
  "compose": "dispatch-info",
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
}`,
      }
    ]
  },
  "meal-planner": {
    "title": "Recipe and meal planner",
    "fill": "card",
    "defaultFill": {
      "title": "Weekly plan note",
      "summary": "Use the weekly plan to choose meals."
    },
    "keepDefault": true,
    "regionLabels": {
      "shopping": "Shopping",
      "substitutions": "Substitutions"
    },
    "facts": [
      "A serving is the amount of food for one person.",
      "Check the kitchen for an item before you add it to the shopping list.",
      "Cooked chickpeas can replace lentils in this stew.",
      "Cooked white beans can replace lentils in this stew.",
      "Use the weekly plan to choose meals.",
      "The planner cannot order groceries."
    ],
    "noAnswer": "The planner has no information on this request.",
    "sourceOnly": [
      "table"
    ],
    "fixed": {
      "meal-info": "This preview uses a sample week."
    },
    "surface": {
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
      ],
      "compose": [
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
      ],
      "actions": {},
      "sources": {
        "meals": [
          "day",
          "meal"
        ],
        "shopping": [
          "item",
          "aisle"
        ]
      },
      "actor": {
        "type": "agent",
        "id": "meal-helper",
        "name": "Recipe and meal planner helper"
      }
    },
    "sources": {
      "meals": {
        "columns": [
          {
            "name": "day",
            "type": "date"
          },
          {
            "name": "meal",
            "type": "text"
          }
        ],
        "rows": [
          {
            "day": "2026-12-15",
            "meal": "Lentil and leek stew"
          },
          {
            "day": "2026-12-16",
            "meal": "Oat and squash bake"
          }
        ]
      },
      "shopping": {
        "columns": [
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
        ],
        "rows": [
          {
            "item": "Leeks",
            "aisle": "produce"
          },
          {
            "item": "Oats",
            "aisle": "dry goods"
          }
        ]
      }
    },
    "receipts": {},
    "samples": [
      {
        id: "serving",
        question: "What is a serving?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Serving",
    "summary": "A serving is the amount of food for one person."
  }
}`,
      },
      {
        id: "shopping-tip",
        question: "What should I check before I add an item to the shopping list?",
        output: `{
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
}`,
      },
      {
        id: "substitutions",
        question: "What can replace lentils in this stew?",
        output: `{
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
}`,
      },
      {
        id: "week",
        question: "Show the weekly plan by day.",
        output: `{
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
}`,
      },
      {
        id: "meal-tabs",
        question: "Can I see the weekly plan and shopping list in separate tabs?",
        output: `{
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
}`,
      },
      {
        id: "default-view",
        question: "Can I keep the default meal view?",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Weekly plan note",
    "summary": "Use the weekly plan to choose meals."
  }
}`,
      },
      {
        id: "decline-order",
        question: "Order these groceries for me.",
        output: `{
  "component": "card",
  "version": "1.1.0",
  "data": {
    "title": "Request unavailable",
    "summary": "The planner cannot order groceries."
  }
}`,
      },
      {
        id: "decline-cook-time",
        question: "How long does the stew take to cook?",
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
        id: "substitutions-refused",
        question: "What can replace lentils in this stew?",
        label: "Refused output",
        output: `{
  "arrange": "ingredients",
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
}`,
      }
    ]
  }
};
