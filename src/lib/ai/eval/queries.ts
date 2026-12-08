// Query/expectation pairs for search.eval.ts, matched against the fake entries in fixture.ts.
// Queries are phrased to test semantic matching, not just shared keywords.

export type EvalQuery = { q: string; expect: string[] };

export const queries: EvalQuery[] = [
  { q: "feeling buried under too much at my job lately", expect: ["e1"] },
  { q: "a fight with a sibling that's still unresolved", expect: ["e2", "e35"] },
  { q: "finally getting some real rest after insomnia", expect: ["e3"] },
  { q: "moving my body to calm down before something stressful", expect: ["e4", "e23"] },
  { q: "my body physically reacting to stress in a meeting", expect: ["e5", "e15"] },
  { q: "booking a trip somewhere far away", expect: ["e6"] },
  { q: "a parent checking in out of nowhere", expect: ["e7"] },
  { q: "tending to plants to quiet my mind", expect: ["e8"] },
  { q: "a recurring argument about money with my partner", expect: ["e9"] },
  { q: "mind won't stop spinning when I'm trying to sleep", expect: ["e10", "e37"] },
  { q: "spending time outside with an animal I love", expect: ["e11"] },
  { q: "getting emotional in session about always apologizing", expect: ["e12"] },
  { q: "feeling like a fraud about getting ahead at work", expect: ["e13"] },
  { q: "a dish that brings back memories of someone I lost", expect: ["e14", "e19"] },
  { q: "a panic episode while out in public", expect: ["e15", "e21"] },
  { q: "reconnecting with my partner over a slow evening together", expect: ["e16", "e31"] },
  { q: "being embarrassed in front of coworkers for a mistake", expect: ["e17"] },
  { q: "taking quiet time for myself instead of my phone", expect: ["e18", "e30"] },
  { q: "the anniversary of losing a grandparent", expect: ["e19"] },
  { q: "speaking up for my own needs at work for once", expect: ["e20", "e36"] },
];
