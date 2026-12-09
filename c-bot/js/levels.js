/**
 * C-BOT CURRICULUM LEVELS (Reeborg's World Style for Learning C)
 * Coordinate System: (0, 0) at bottom-left; x increases East, y increases North.
 * Walls:
 * - vWalls: "x,y" blocks East edge of (x, y) and West edge of (x+1, y)
 * - hWalls: "x,y" blocks North edge of (x, y) and South edge of (x, y+1)
 * Directions: 0 = East, 1 = North, 2 = West, 3 = South
 */

window.CBOT_LEVELS = [
  {
    id: 1,
    name: "Level 1 — First Steps",
    badge: "Basics",
    cols: 6,
    rows: 5,
    start: { x: 0, y: 0, dir: 0, beepers: 0 },
    goal: { x: 3, y: 2 },
    requireAllBeepersPicked: false,
    vWalls: ["1,2", "1,3"],
    hWalls: ["2,1"],
    beepers: {},
    objective: "Guide C-Bot from (0, 0) to the green flag at (3, 2) using move() and turn_left().",
    hint: "Move forward 3 times to reach (3, 0), call turn_left() to face North, then move() twice to reach (3, 2).",
    starterCode: `#include <stdio.h>
#include "robot.h"

int main() {
    // Robot starts at (0, 0) facing East.
    // Goal is at (3, 2).
    move();
    move();
    // Complete the remaining moves and turn_left()!
    
    printf("Hello from C-Bot!\\n");
    return 0;
}
`
  },
  {
    id: 2,
    name: "Level 2 — The Corridor (Loops)",
    badge: "while / for",
    cols: 9,
    rows: 3,
    start: { x: 0, y: 1, dir: 0, beepers: 0 },
    goal: { x: 8, y: 1 },
    requireAllBeepersPicked: false,
    vWalls: [],
    hWalls: [
      "0,0", "1,0", "2,0", "3,0", "4,0", "5,0", "6,0", "7,0", "8,0",
      "0,1", "1,1", "2,1", "3,1", "4,1", "5,1", "6,1", "7,1", "8,1"
    ],
    beepers: {},
    objective: "Cross the entire corridor from (0, 1) to (8, 1) using a while (!at_goal()) or for loop.",
    hint: "Instead of typing move() eight times, wrap move() inside while (!at_goal()) { move(); }.",
    starterCode: `#include <stdio.h>
#include "robot.h"

int main() {
    int steps = 0;
    // Use a while loop with !at_goal() to cross the hallway:
    while (!at_goal()) {
        move();
        steps++;
    }
    printf("Corridor cleared in %d steps!\\n", steps);
    return 0;
}
`
  },
  {
    id: 3,
    name: "Level 3 — Hurdles (Conditionals & Functions)",
    badge: "if/else & functions",
    cols: 10,
    rows: 4,
    start: { x: 0, y: 0, dir: 0, beepers: 0 },
    goal: { x: 9, y: 0 },
    requireAllBeepersPicked: false,
    vWalls: ["1,0", "3,0", "5,0", "7,0"],
    hWalls: [],
    beepers: {},
    objective: "Jump over each hurdle along y=0 using front_is_clear(), if/else, and a custom turn_right() function to reach (9, 0).",
    hint: "Define void turn_right() { turn_left(); turn_left(); turn_left(); }. In your loop: if (front_is_clear()) { move(); } else { jump_hurdle(); }.",
    starterCode: `#include <stdio.h>
#include "robot.h"

void turn_right() {
    turn_left();
    turn_left();
    turn_left();
}

void jump_hurdle() {
    turn_left();
    move();
    turn_right();
    move();
    turn_right();
    move();
    turn_left();
}

int main() {
    while (!at_goal()) {
        if (front_is_clear()) {
            move();
        } else {
            jump_hurdle();
        }
    }
    printf("All hurdles cleared!\\n");
    return 0;
}
`
  },
  {
    id: 4,
    name: "Level 4 — Beeper Collector (Variables & printf)",
    badge: "Variables & printf",
    cols: 7,
    rows: 5,
    start: { x: 0, y: 0, dir: 0, beepers: 0 },
    goal: { x: 6, y: 0 },
    requireAllBeepersPicked: true,
    vWalls: [],
    hWalls: [
      "0,0", "1,0", "2,0", "3,0", "4,0", "5,0", "6,0"
    ],
    beepers: {
      "1,0": 1,
      "2,0": 2,
      "4,0": 1,
      "5,0": 3
    },
    objective: "Collect ALL 7 beepers along the path to (6, 0), count them in an int variable, and print the total with printf().",
    hint: "Remember stacked beepers! Use an inner while (on_beeper()) { pick_beeper(); total++; } loop at each tile.",
    starterCode: `#include <stdio.h>
#include "robot.h"

int main() {
    int total = 0;

    while (!at_goal()) {
        while (on_beeper()) {
            pick_beeper();
            total++;
        }
        move();
    }
    while (on_beeper()) {
        pick_beeper();
        total++;
    }

    printf("Total beepers collected: %d\\n", total);
    return 0;
}
`
  },
  {
    id: 5,
    name: "Level 5 — Right-Hand Maze (Wall Following)",
    badge: "Maze Logic",
    cols: 7,
    rows: 7,
    start: { x: 0, y: 0, dir: 1, beepers: 0 },
    goal: { x: 6, y: 6 },
    requireAllBeepersPicked: false,
    vWalls: [
      "0,0", "0,1", "0,2", "0,4", "0,5",
      "1,1", "1,2", "1,3", "1,5",
      "2,0", "2,2", "2,4", "2,5",
      "3,1", "3,3", "3,4",
      "4,0", "4,2", "4,3", "4,5",
      "5,1", "5,2", "5,4"
    ],
    hWalls: [
      "1,0", "3,0", "5,0",
      "0,3", "2,1", "3,2", "4,1", "5,3", "6,2",
      "1,4", "3,5", "5,5"
    ],
    beepers: {
      "6,6": 1
    },
    objective: "Navigate the winding maze from (0, 0) to (6, 6) using the Right-Hand Rule (follow the right wall).",
    hint: "If right_is_clear(), turn_right() and move(). Else if front_is_clear(), move(). Else turn_left().",
    starterCode: `#include <stdio.h>
#include "robot.h"

void turn_right() {
    turn_left();
    turn_left();
    turn_left();
}

int main() {
    int steps = 0;
    while (!at_goal()) {
        if (right_is_clear()) {
            turn_right();
            move();
        } else if (front_is_clear()) {
            move();
        } else {
            turn_left();
        }
        steps++;
    }
    printf("Maze solved in %d iterations!\\n", steps);
    return 0;
}
`
  },
  {
    id: 6,
    name: "Level 6 — Open Sandbox (10x10)",
    badge: "Free Play",
    cols: 10,
    rows: 10,
    start: { x: 0, y: 0, dir: 0, beepers: 5 },
    goal: { x: 9, y: 9 },
    requireAllBeepersPicked: false,
    vWalls: ["2,1", "2,2", "5,4", "5,5", "5,6"],
    hWalls: ["2,2", "3,2", "6,6", "7,6"],
    beepers: {
      "3,0": 2,
      "3,3": 1,
      "7,4": 4
    },
    objective: "Experiment freely! Use loops, functions, put_beeper(), pick_beeper(), sensors, and printf() across a 10x10 world.",
    hint: "Try writing reusable functions like draw_square(), drop_trail(), or a smart obstacle avoider to reach (9, 9).",
    starterCode: `#include <stdio.h>
#include "robot.h"

void turn_right() {
    turn_left();
    turn_left();
    turn_left();
}

int main() {
    printf("Sandbox started! Carrying %d beepers.\\n", has_beepers() ? 1 : 0);
    // Drop a beeper, move, and explore!
    if (has_beepers()) {
        put_beeper();
    }
    for (int i = 0; i < 4; i++) {
        if (front_is_clear()) {
            move();
        }
    }
    if (on_beeper()) {
        pick_beeper();
        printf("Found a beeper!\\n");
    }
    return 0;
}
`
  }
];
