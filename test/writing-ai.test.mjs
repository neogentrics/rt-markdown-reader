// The optional AI pass (3.15): the request it makes, and reading the answer. A model can make things up, so
// only flags whose quoted words are really in the text survive. All the text here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { AI_RULE, MAX_FLAGS, buildPrompt, readAnswer } = require('../src/main/writing/ai-pass.js');

const TEXT = 'The harbour woke slowly.\nThe gulls wheeled over the “pier” and the pier wheeled back.\n\nIn the grand scheme of things, nobody minded.';

test('the request asks for pointing and explaining, never rewriting, and only the given text goes in', () => {
  const prompt = buildPrompt({ text: TEXT, title: 'Draft "one"' });
  assert.match(prompt, /<document title="Draft &quot;one&quot;">/);
  assert.ok(prompt.includes(TEXT));
  assert.match(prompt, /Do not rewrite anything/);
  assert.match(prompt, /Never quote words that are not in the text/);
  assert.match(prompt, /JSON array/);
  assert.match(buildPrompt({ text: 'A few words.', selection: true }), /<selection /);
});

test('the request refuses empty or far too long text with a plain message', () => {
  assert.throws(() => buildPrompt({ text: '  \n ' }), /This document is empty/);
  assert.throws(() => buildPrompt({ text: ' ', selection: true }), /The selection is empty/);
  assert.throws(() => buildPrompt({ text: 'x'.repeat(600_001) }), /too long for the AI pass/);
});

test('answer: flags whose words are in the text become findings with their place', () => {
  const answer = JSON.stringify([{ quote: 'In the grand scheme of things', why: 'A stock phrase that adds little.' }]);
  const { findings, dropped, unreadable } = readAnswer(answer, TEXT);
  assert.equal(unreadable, false);
  assert.equal(dropped, 0);
  assert.equal(findings.length, 1);
  const [f] = findings;
  assert.equal(f.rule, AI_RULE.id);
  assert.equal(f.reason, 'A stock phrase that adds little.');
  assert.equal(f.values.phrase, 'In the grand scheme of things');
  const [spot] = f.spots;
  assert.equal(TEXT.slice(spot.start, spot.end), 'In the grand scheme of things');
  assert.equal(spot.quote, 'In the grand scheme of things');
  assert.ok(spot.prefix.trimEnd().endsWith('wheeled back.'));
});

test('answer: words that are not in the text are dropped, however confident the model sounds', () => {
  const answer = JSON.stringify([
    { quote: 'a sea of faces', why: 'A cliché.' },
    { quote: 'the pier wheeled back', why: 'A repeated word.' },
    { quote: 'nobody minded', why: '' },
    { quote: '', why: 'Nothing quoted.' },
    { why: 'No quote at all.' },
    'not even an object',
  ]);
  const { findings, dropped } = readAnswer(answer, TEXT);
  assert.deepEqual(findings.map((f) => f.values.phrase), ['the pier wheeled back']);
  assert.equal(dropped, 5);
});

test('answer: spaces, line breaks, curly and straight quotes and dashes may differ and still match', () => {
  const text = 'He said “stay put” and — after a pause — left.\nShe  didn’t   go.';
  const answer = JSON.stringify([
    { quote: 'He said "stay put"', why: 'Curly quotes in the text.' },
    { quote: "didn't go", why: 'An apostrophe and extra spaces.' },
    { quote: 'and - after a pause -', why: 'Dashes.' },
  ]);
  const { findings } = readAnswer(answer, text);
  assert.equal(findings.length, 3);
  assert.deepEqual(findings.map((f) => text.slice(f.spots[0].start, f.spots[0].end)), ['He said “stay put”', 'didn’t   go', 'and — after a pause —']);
});

test('answer: a quote written with other capitals still finds the words, and shows them as they are written', () => {
  const { findings } = readAnswer(JSON.stringify([{ quote: 'the harbour woke slowly', why: 'Soft.' }]), TEXT);
  assert.equal(findings[0].values.phrase, 'The harbour woke slowly');
});

test('answer: the same words twice make one flag, and there are never more than the most asked for', () => {
  const same = JSON.stringify([{ quote: 'The harbour', why: 'One.' }, { quote: 'the harbour', why: 'Two.' }]);
  assert.equal(readAnswer(same, TEXT).findings.length, 1);
  const many = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ quote: `w${i}`, why: 'Because.' })));
  const text = Array.from({ length: 30 }, (_, i) => `w${i}`).join(' ');
  const { findings, dropped } = readAnswer(many, text);
  assert.equal(findings.length, MAX_FLAGS);
  assert.equal(dropped, 30 - MAX_FLAGS);
});

test('answer: a code fence or a sentence around the list is fine; no list at all is reported, not guessed at', () => {
  const list = '[{"quote":"nobody minded","why":"Soft ending."}]';
  assert.equal(readAnswer(`Here you go:\n\`\`\`json\n${list}\n\`\`\`\nHope that helps [1].`, TEXT).findings.length, 1);
  assert.equal(readAnswer('[]', TEXT).findings.length, 0);
  assert.equal(readAnswer('[]', TEXT).unreadable, false);
  for (const bad of ['', 'Sorry, I can’t do that.', '{"quote":"nobody minded"}', '[{"quote": "nobody']) {
    const res = readAnswer(bad, TEXT);
    assert.equal(res.unreadable, true, bad);
    assert.deepEqual(res.findings, []);
  }
});

test('answer: a selection’s places are given in the whole text', () => {
  const start = TEXT.indexOf('In the grand');
  const selection = TEXT.slice(start);
  const { findings } = readAnswer(JSON.stringify([{ quote: 'nobody minded', why: 'Soft ending.' }]), selection, { offset: start });
  assert.equal(TEXT.slice(findings[0].spots[0].start, findings[0].spots[0].end), 'nobody minded');
});

test('answer: an over-long reason is cut, and markup-looking text is only text', () => {
  const why = `<b>${'long '.repeat(200)}</b>`;
  const { findings } = readAnswer(JSON.stringify([{ quote: 'nobody minded', why }]), TEXT);
  assert.ok(findings[0].reason.length <= 400);
  assert.ok(findings[0].reason.startsWith('<b>'));    // kept as plain text; the panel shows text, never markup
});
