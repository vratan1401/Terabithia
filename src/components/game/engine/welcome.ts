// Pip's welcome walk: the words. Plain data so the copy is easy to tweak.
// The runner lives in welcomeRunner.ts; it shows these as dialogs and glides the camera to each stop.

import { townName, type PlaceId } from "@/lib/places";

/** Camera focus (tile coords) for each town stop. Matches the buildings in maps/town.ts. */
type Stop = { id: PlaceId; name: string; x: number; y: number; lines: (selfGuided: boolean) => string[] };

export const WELCOME = {
  hello: [
    "Oh! Hello. You made it. I'm Pip.",
    "This is Terabithia. It's a quiet little town that's just for you.",
    "Everything you write here is private. Only you can see it.",
    "Want me to show you around? It takes about a minute.",
  ],
  resume: ["Oh, hello again!", "We didn't quite finish our walk last time. Shall we pick it up?"],
  helloOptions: ["Show me around", "I'll explore on my own"],
  skipped: [
    "Of course. Wander wherever you like.",
    "If you ever want the tour, it's in Options. Press Esc or M for the menu.",
  ],

  character: {
    lines: ["First, how would you like to look?"],
    options: ["Girl", "Boy", "Decide later"],
  },
  pet: {
    lines: ["Would you like a companion to follow you around?"],
    options: ["A cat", "A dog", "Just me"],
    named: "You can give them a name (and pick their colours) under Companion in the menu.",
  },
  mode: {
    lines: ["Some folks come here alongside therapy. Some come on their own. Both are perfect.", "How about you?"],
    // Last option = what B/Esc picks, so it changes nothing.
    options: ["With a therapist", "On my own", "Not sure yet"],
  },
  saveFailed: "Hmm, I couldn't save that just now. You can set it in Options later.",

  controls: [
    "Walk with the arrow keys or W A S D, or just click where you'd like to go.",
    "To go inside, walk into a door and keep holding the direction.",
    "To look at something, face it and press Enter, Space or Z.",
    "Press Esc or M any time for the menu. It can take you straight anywhere, so walking is optional.",
    "Let me show you the town.",
  ],
  controlsTouch: [
    "Tap anywhere to walk there. Tap a door to go in, or a thing to look at it.",
    "There's a pad in the corner too, if you'd rather steer.",
    "To go inside, walk into a door and keep holding the direction.",
    "To look at something, face it and tap A.",
    "Tap ☰ at the top any time for the menu. It can take you straight anywhere, so walking is optional.",
    "Let me show you the town.",
  ],

  stops: [
    {
      id: "house",
      name: townName("house"),
      x: 8,
      y: 9,
      lines: () => [
        "This is your house. Your journal and letters live here, including letters you never have to send.",
        "Out the back door, a book on a pedestal holds the chapters of your story.",
      ],
    },
    {
      id: "lab",
      name: townName("lab"),
      x: 34,
      y: 9,
      lines: (self) =>
        self
          ? [
              "This is the Lab, your quiet place for reflection.",
              "Reflection check-ins, things you're practising, and things to think about all live here.",
            ]
          : [
              "This is the Lab. Session notes and homework live here.",
              "There's a whiteboard inside for things you'd like to bring up next time.",
            ],
    },
    {
      id: "harbour",
      name: townName("harbour"),
      x: 33,
      y: 29,
      lines: () => [
        "Down by the water is the Harbour. Your anchors are moored here: the little things that steady you.",
        "Stand on the dock to check in on them. \"Not today\" is always a fine answer.",
      ],
    },
    {
      id: "archive",
      name: townName("archive"),
      x: 8,
      y: 24,
      lines: () => [
        "And this is the Archive. Everything you write is kept here, ready to download any time.",
        "Your words are yours to keep.",
      ],
    },
  ] satisfies Stop[],

  extras: [
    "Two more things.",
    "On a heavy day, plain mode in Options switches off the game bits and gives you a simple menu.",
    "And when you're done for the day, choose Rest in the menu to sign out.",
  ],
  farewell: [
    "That's the whole town. There's no wrong way to be here.",
    "If you'd like a first step, the journal on the table at home is a nice place to start. Or just wander.",
  ],
};

export function welcomeBackLines(days: number): string[] {
  const weeks = Math.floor(days / 7);
  const time = days >= 60 ? "a good while" : weeks >= 2 ? `about ${weeks} weeks` : "a little while";
  return [
    "Oh! You're back. The town kept your spot warm.",
    `It's been ${time}. Nothing here needs catching up on. Start wherever feels right.`,
  ];
}
