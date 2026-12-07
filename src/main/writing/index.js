'use strict';
// Writing patterns (3.15): see README.md. The checks and the phrase lists, in plain JavaScript that runs
// anywhere. The shared file on disk is phrase-store.js, which needs Node and is asked for by name.
const { check, RULES, LIMITS } = require('./rules.js');
const { parseProse } = require('./text.js');
const { createMatcher, phraseId } = require('./match.js');
const { createCounter, neverWriteBlock, PhraseError } = require('./phrase-lists.js');
const { applyChoices, placesOf } = require('./choices.js');
const { STOCK_PHRASES, CONSTRUCTIONS } = require('./english.js');
const aiPass = require('./ai-pass.js');

module.exports = { check, RULES, LIMITS, STOCK_PHRASES, CONSTRUCTIONS, parseProse, createMatcher, phraseId, createCounter, neverWriteBlock, PhraseError, applyChoices, placesOf, AI_RULE: aiPass.AI_RULE, buildAiPrompt: aiPass.buildPrompt, readAiAnswer: aiPass.readAnswer };
