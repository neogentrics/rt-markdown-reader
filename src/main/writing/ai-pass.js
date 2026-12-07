'use strict';
// The optional AI pass (3.15): asking a model to point out habits that the local checks can't see, and
// reading what it answers. It points and explains; it never rewrites. This file only builds the request and
// checks the answer. Sending the request is the app's job (the AI service from 3.3), so this stands on its
// own like the rest of this folder.
//
// A model can make things up, so nothing it says is kept unless its quoted words really are in the text.

const MAX_FLAGS = 12;
const MAX_QUOTE = 200;
const MAX_WHY = 400;
const CONTEXT = 32;
const MAX_CHARS = 600_000;

/** The rule these findings carry. It's the AI pass's own, so it isn't in RULES: it has its own switch. */
const AI_RULE = Object.freeze({ id: 'ai-note', name: 'AI notes' });

const escAttr = (s) => String(s || '').replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));

/**
 * The request. `text` is what's being looked at: the selection if there is one, otherwise the document.
 * Throws a plain message for empty or far too long text.
 */
function buildPrompt({ text = '', title = '', selection = false } = {}) {
  const body = String(text || '');
  if (!body.trim()) throw new Error(selection ? 'The selection is empty.' : 'This document is empty.');
  if (body.length > MAX_CHARS) throw new Error(`This is too long for the AI pass (${Math.round(body.length / 1000)}K characters; the limit is ${MAX_CHARS / 1000}K).`);
  const what = selection ? 'selection' : 'document';
  return [
    `<${what} title="${escAttr(title)}">`,
    body,
    `</${what}>`,
    '',
    `Point out habits in this writing that a careful editor would notice: repeated words or phrases, stock or cliché phrases, sentences that start or run alike, filler, and anything that reads as if written on autopilot.`,
    '- Do not rewrite anything. Do not suggest replacement words or a different way to say it. Only point to the words, and say in one plain sentence why they stand out.',
    `- Quote the words exactly as they appear in the text, character for character, at most ${MAX_QUOTE} characters each. Never quote words that are not in the text.`,
    `- At most ${MAX_FLAGS} items, the clearest first. If nothing is worth pointing out, answer with an empty list.`,
    '- Write each reason in the same language as the text.',
    '- Answer with only a JSON array and nothing else: [{"quote": "the exact words", "why": "one plain sentence"}]',
  ].join('\n');
}

// Quotes and dashes a model may write differently from the text, and runs of spaces.
const QUOTE_CLASS = { '"': '["“”„″]', "'": "['‘’‚′]", '-': '[-‐-―]' };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A pattern that finds `quote` in the text however its spaces, capitals, quotes and dashes were written. */
function patternFor(quote) {
  const parts = quote.trim().split(/\s+/).map((word) => [...word].map((c) => QUOTE_CLASS[c] || (c === '’' || c === '‘' ? QUOTE_CLASS["'"] : c === '“' || c === '”' ? QUOTE_CLASS['"'] : escapeRe(c))).join(''));
  return new RegExp(parts.join('\\s+'), 'iu');
}

/** The JSON array in an answer, which may have a code fence or a sentence around it. */
function arrayIn(answer) {
  const text = String(answer || '').replace(/```(?:json)?/gi, '');
  for (let from = text.indexOf('['); from >= 0; from = text.indexOf('[', from + 1)) {
    for (let to = text.lastIndexOf(']'); to > from; to = text.lastIndexOf(']', to - 1)) {
      try {
        const parsed = JSON.parse(text.slice(from, to + 1));
        if (Array.isArray(parsed)) return parsed;
      } catch { /* a shorter piece may be the array */ }
    }
  }
  return null;
}

/**
 * Read an answer. Only flags whose quote really is in `text` are kept, each as a finding the panel can show
 * like any other: { rule, key, reason, values, spots }. The places are in `text`, so the text must be the
 * same one the panel checks, or `offset` says where `text` begins in it.
 * @returns {{ findings: object[], dropped: number, unreadable: boolean }}
 */
function readAnswer(answer, text, { offset = 0 } = {}) {
  const list = arrayIn(answer);
  if (!list) return { findings: [], dropped: 0, unreadable: true };
  const findings = [];
  const seen = new Set();
  let dropped = 0;
  for (const item of list) {
    const quote = typeof item?.quote === 'string' ? item.quote.trim() : '';
    const why = typeof item?.why === 'string' ? item.why.replace(/\s+/g, ' ').trim().slice(0, MAX_WHY) : '';
    const found = quote && quote.length <= MAX_QUOTE && why ? patternFor(quote).exec(text) : null;
    if (!found) { dropped++; continue; }
    const key = found[0].toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    if (findings.length >= MAX_FLAGS) { dropped++; continue; }
    const start = offset + found.index;
    const end = start + found[0].length;
    findings.push({
      rule: AI_RULE.id,
      key,
      reason: why,
      values: { phrase: found[0].replace(/\s+/g, ' ') },
      spots: [{
        start,
        end,
        quote: found[0].replace(/\s+/g, ' '),
        prefix: text.slice(Math.max(0, found.index - CONTEXT), found.index).replace(/\s+/g, ' '),
        suffix: text.slice(found.index + found[0].length, found.index + found[0].length + CONTEXT).replace(/\s+/g, ' '),
      }],
    });
  }
  return { findings, dropped, unreadable: false };
}

module.exports = { AI_RULE, MAX_FLAGS, buildPrompt, readAnswer };
