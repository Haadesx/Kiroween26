import type { Edge, Finding, Key, MacroId, NodeId } from './types.js';

export interface ScenarioExpectation {
  scenario: string;
  hash: MacroId;
  graphNodes: NodeId[];
  adjacency: { from: NodeId; edges: Edge[] }[];
  components: NodeId[][];
  findings: Finding[];
  replay: { to: NodeId; keys: Key[] | null }[];
  evaluation: boolean;
}

// Captured from the stub core before its removal in G-16. Graph and replay baselines remain pinned; verdicts reflect the current trap definition.
export const expectedScenarios: ScenarioExpectation[] =
[
  {
    "scenario": "dialog with no exit is a trap",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "d1",
      "d2"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "d1",
        "d2"
      ],
      [
        "a",
        "b"
      ]
    ],
    "findings": [
      {
        "kind": "trap",
        "nodes": [
          "d1",
          "d2"
        ],
        "container": "Join the Coven",
        "replay": [
          "Tab",
          "Enter"
        ],
        "explanation": "Keyboard trap in dialog 'Join the Coven': focus cycles through 2 control(s) ('Email' textbox, 'Join' button). The tested keys offer no route to page-level focus or the goal."
      },
      {
        "kind": "blocked",
        "nodes": [
          "a"
        ],
        "container": null,
        "replay": [],
        "explanation": "The goal was never reached with the tested keys (4 reachable focus positions)."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "escapable dialog loop is intentional",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "d1",
      "d2"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          },
          {
            "from": "d1",
            "key": "Escape",
            "to": "b"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "a",
        "b",
        "d1",
        "d2"
      ]
    ],
    "findings": [
      {
        "kind": "intentional-loop",
        "nodes": [
          "d1",
          "d2"
        ],
        "container": "Settings",
        "replay": [
          "Tab",
          "Enter"
        ],
        "explanation": "Focus loops inside dialog 'Settings', but Escape on 'Name' textbox gives a route to page-level focus or the goal — a focus loop isn't a trap if you can leave."
      },
      {
        "kind": "blocked",
        "nodes": [
          "a"
        ],
        "container": null,
        "replay": [],
        "explanation": "The goal was never reached with the tested keys (4 reachable focus positions)."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "truncated graph never asserts a trap",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "d1",
      "d2"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "d1",
        "d2"
      ],
      [
        "a",
        "b"
      ]
    ],
    "findings": [],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "observed Escape to a dead-end focus does not prove recovery",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "d1",
      "d2",
      "x"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          },
          {
            "from": "d1",
            "key": "Escape",
            "to": "x"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "x"
      ],
      [
        "d1",
        "d2"
      ],
      [
        "a",
        "b"
      ]
    ],
    "findings": [
      {
        "kind": "trap",
        "nodes": [
          "d1",
          "d2"
        ],
        "container": "Coven",
        "replay": [
          "Tab",
          "Enter"
        ],
        "explanation": "Keyboard trap in dialog 'Coven': focus cycles through 2 control(s) ('Email' textbox, 'Join' button). The tested keys offer no route to page-level focus or the goal."
      },
      {
        "kind": "blocked",
        "nodes": [
          "a"
        ],
        "container": null,
        "replay": [],
        "explanation": "The goal was never reached with the tested keys (5 reachable focus positions)."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      },
      {
        "to": "x",
        "keys": [
          "Tab",
          "Enter",
          "Escape"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "native dialog ring through body is intentional",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "body",
      "d1",
      "d2"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          },
          {
            "from": "d1",
            "key": "Escape",
            "to": "b"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "body"
          },
          {
            "from": "d2",
            "key": "Shift+Tab",
            "to": "d1"
          }
        ]
      },
      {
        "from": "body",
        "edges": [
          {
            "from": "body",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "a",
        "b",
        "body",
        "d1",
        "d2"
      ]
    ],
    "findings": [
      {
        "kind": "intentional-loop",
        "nodes": [
          "body",
          "d1",
          "d2"
        ],
        "container": "Familiar",
        "replay": [
          "Tab",
          "Enter",
          "Tab",
          "Tab"
        ],
        "explanation": "Focus loops inside dialog 'Familiar', but Escape on 'Confirm' button gives a route to page-level focus or the goal — a focus loop isn't a trap if you can leave."
      },
      {
        "kind": "blocked",
        "nodes": [
          "a"
        ],
        "container": null,
        "replay": [],
        "explanation": "The goal was never reached with the tested keys (5 reachable focus positions)."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "body",
        "keys": [
          "Tab",
          "Enter",
          "Tab",
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "completed carries the shortest replay",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b",
      "d1",
      "d2"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      },
      {
        "from": "b",
        "edges": [
          {
            "from": "b",
            "key": "Tab",
            "to": "a"
          },
          {
            "from": "b",
            "key": "Enter",
            "to": "d1"
          }
        ]
      },
      {
        "from": "d1",
        "edges": [
          {
            "from": "d1",
            "key": "Tab",
            "to": "d2"
          }
        ]
      },
      {
        "from": "d2",
        "edges": [
          {
            "from": "d2",
            "key": "Tab",
            "to": "d1"
          }
        ]
      }
    ],
    "components": [
      [
        "d1",
        "d2"
      ],
      [
        "a",
        "b"
      ]
    ],
    "findings": [
      {
        "kind": "completed",
        "nodes": [
          "d2"
        ],
        "container": null,
        "replay": [
          "Tab",
          "Enter",
          "Tab"
        ],
        "explanation": "Task completed keyboard-only in 3 key presses."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      },
      {
        "to": "d1",
        "keys": [
          "Tab",
          "Enter"
        ]
      },
      {
        "to": "d2",
        "keys": [
          "Tab",
          "Enter",
          "Tab"
        ]
      }
    ],
    "evaluation": true
  },
  {
    "scenario": "hash and predicate scenario",
    "hash": "9a0aa216",
    "graphNodes": [
      "a",
      "b"
    ],
    "adjacency": [
      {
        "from": "a",
        "edges": [
          {
            "from": "a",
            "key": "Tab",
            "to": "b"
          }
        ]
      }
    ],
    "components": [
      [
        "b"
      ],
      [
        "a"
      ]
    ],
    "findings": [
      {
        "kind": "completed",
        "nodes": [
          "b"
        ],
        "container": null,
        "replay": [
          "Tab"
        ],
        "explanation": "Task completed keyboard-only in 1 key presses."
      }
    ],
    "replay": [
      {
        "to": "a",
        "keys": []
      },
      {
        "to": "b",
        "keys": [
          "Tab"
        ]
      }
    ],
    "evaluation": true
  }
]
;
