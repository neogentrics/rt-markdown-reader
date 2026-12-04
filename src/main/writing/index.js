'use strict';
// Writing patterns (3.15): see README.md. Everything outside this folder uses it through this file.
const { check, RULES, LIMITS } = require('./rules.js');
const { parseProse } = require('./text.js');
const { createMatcher } = require('./match.js');
const { STOCK_PHRASES, CONSTRUCTIONS } = require('./english.js');

module.exports = { check, RULES, LIMITS, STOCK_PHRASES, CONSTRUCTIONS, parseProse, createMatcher };
