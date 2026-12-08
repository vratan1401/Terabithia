// Query/expectation pairs for search.eval.ts, matched against the fake entries in fixture.ts.
// Each query is a genuine paraphrase of its expected entry: different words, same meaning, with
// no verbatim or near-verbatim word/stem shared with that entry's text (checked by hand against
// fixture.ts). Each query lists exactly one entryId, chosen only where the match is unambiguous.

export type EvalQuery = { q: string; expect: string[] };

export const queries: EvalQuery[] = [
  { q: "feeling buried under too much at my job lately", expect: ["e1"] },
  { q: "a falling-out with a sibling that hasn't been patched up", expect: ["e2"] },
  { q: "getting real rest again after a long stretch without it", expect: ["e3"] },
  { q: "physical activity that helped settle my nerves ahead of a tense moment later that day", expect: ["e4"] },
  { q: "feeling my body tense up in a group setting at work and having to retreat to regroup", expect: ["e5"] },
  { q: "quietly arranged plans to go abroad, keeping it from colleagues for now", expect: ["e6"] },
  { q: "hearing from my father out of nowhere left me unexpectedly moved", expect: ["e7"] },
  { q: "pouring effort into outdoor chores is weirdly the one thing that calms the noise in my head", expect: ["e8"] },
  { q: "a recurring disagreement about finances keeps surfacing with my significant other", expect: ["e9"] },
  { q: "lying awake with thoughts looping before something important the next day", expect: ["e10"] },
  { q: "watching my pet absolutely lose it with joy at a place he'd never been", expect: ["e11"] },
  { q: "caught off guard by emotion while unpacking a pattern of making myself smaller around people who matter to me", expect: ["e12"] },
  { q: "feeling like a fraud about getting ahead at work", expect: ["e13"] },
  { q: "cooking something from my childhood suddenly brought on a wave of grief for someone no longer here", expect: ["e14"] },
  { q: "an anxiety spike hit me out of nowhere while heading to work", expect: ["e15"] },
  { q: "we unplugged for an evening and reconnected in a way we hadn't in a while", expect: ["e16"] },
  { q: "called out publicly at work for dropping the ball", expect: ["e17"] },
  { q: "lost myself in a good story outside instead of staring at my phone, a nice change of pace", expect: ["e18"] },
  { q: "something painful on the calendar is getting closer and it's quietly looming over everything, even unacknowledged", expect: ["e19"] },
  { q: "stood my ground on something unfair during a team discussion and surprisingly got support from my manager", expect: ["e20"] },
];
