'use strict';
// What the checks know about English. This list ships with the app and is public: general habits only.

// Everyday words. Repeating one is normal, so they're never counted as repeated words, and a repeated
// phrase has to have some other word in it. "said" is here because changing a dialogue tag rarely helps.
const COMMON = new Set(`
a able about above across actually after again against ago all almost alone along already also although always am among an and
another any anyone anything are around as ask asked at away back bad be became because become been before began begin behind
being below best better between big bit both bring brought but by call called came can cannot cant come comes coming could
course day days did different do does doing done dont down during each early either else end enough even ever every everyone
everything eyes face far feel feeling feet felt few find first five for found four from front full gave get gets getting give
given go goes going gone good got great had half hand hands happen hard has have having he head hear heard held her here
hers herself high him himself his hold home how however i if in inside instead into is it its itself just keep kept kind knew
know known last late later least leave left less let life light like liked little long longer look looked looking looks lot made make
makes making man many may maybe me mean meant men might mind mine more most mother father move moved much must my myself name near
need needed never new next night no nobody none nor not nothing now of off often oh okay old on once one only onto open or
other others ought our ours ourselves out outside over own part people perhaps place put quite rather ran reached read really
right room round run said same sat saw say saying says second see seem seemed seen set several shall she should show side
since six small so some someone something sometimes soon sort speak spoke stand stay still stood stop such sure take taken
tell ten than that the their theirs them themselves then there these they thing things think this those though thought three
through time times to today together told too took toward towards tried try turn turned two under until up upon us use used
very voice wait walked want wanted was watch way ways we week well went were what whatever when where whether which while white
who whole whom whose why will with within without woman word words work world would yeah year years yes yet you young your
yours yourself yourselves mr mrs ms dr sir
`.trim().split(/\s+/));

/** Everyday words, including shortened ones such as "didn't" and "you're". */
const isCommon = (word) => COMMON.has(word) || /(?:n't|'m|'re|'ve|'ll|'d)$/.test(word) || (word.endsWith("'s") && COMMON.has(word.slice(0, -2)));

// Stock phrases: worn ones, and ones AI writing leans on. "*" stands for any one word.
// Someone can switch any of these off, or add their own.
const STOCK_PHRASES = [
  'a testament to',
  'delve into', 'delves into', 'delving into',
  'in today\'s fast-paced world', 'in today\'s world', 'in the ever-evolving', 'ever-evolving landscape',
  'it\'s worth noting', 'it is worth noting', 'it\'s important to note', 'it is important to note',
  'it\'s important to remember', 'it is important to remember',
  'needless to say', 'at the end of the day', 'when it comes to', 'in the realm of', 'at its core',
  'a rich tapestry', 'a tapestry of', 'a symphony of', 'a beacon of', 'a myriad of', 'a plethora of',
  'navigate the complexities', 'navigating the complexities',
  'plays a crucial role', 'plays a vital role', 'plays a pivotal role',
  'serves as a reminder', 'a stark reminder', 'stands as a testament',
  'unlock the potential', 'unlock the power', 'harness the power', 'embark on a journey',
  'game changer', 'game-changer', 'first and foremost', 'last but not least', 'the tip of the iceberg',
  'only time will tell', 'in conclusion', 'the fact of the matter', 'for all intents and purposes',
  'a breath * didn\'t know * was holding', 'a breath * hadn\'t realized * was holding', 'let out a breath', 'released a breath',
  'sent shivers down * spine', 'sent a shiver down * spine', 'a shiver ran down * spine', 'a chill ran down * spine',
  'barely above a whisper', 'the silence was deafening', 'time seemed to stand still', 'the weight of the world',
  'little did * know', 'couldn\'t help but', 'could not help but', 'a mixture of * and', 'a mix of * and',
];

// Sentence shapes AI writing leans on. They're patterns, not word lists, so they're matched against whole text.
const CONSTRUCTIONS = [
  {
    id: 'not-just-its',
    label: 'not just one thing, it’s another',
    pattern: /\b(?:(?:it|this|that)(?: is| was) not|(?:it|this|that)(?: isn't| wasn't)|it's not|that's not) (?:just|only|merely|simply) [^.!?\u0001]{1,120}?(?:[,;:.]|\s?[—–]|\s--?\s)\s*(?:it|this|that)(?:'s| is| was)\b/gi,
  },
  {
    id: 'not-only-but',
    label: 'not only one thing but another',
    pattern: /\bnot only\b[^.!?\u0001]{1,160}?\bbut\b(?: also\b)?/gi,
  },
];

module.exports = { COMMON, isCommon, STOCK_PHRASES, CONSTRUCTIONS };
