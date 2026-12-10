import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlineRuns, parseGuide } from '../src/guide/markdown';

describe('guide markdown', () => {
  it('parses sections, headings, lists, paragraphs', () => {
    const doc = parseGuide('# T\n\n## A\n\nhello\nworld\n\n### H\n1. one\n2. two\n\n- x\n- y\n\n## B\ntext');
    expect(doc.title).toBe('T');
    expect(doc.sections.map((s) => s.title)).toEqual(['A', 'B']);
    expect(doc.sections[0].blocks).toEqual([
      { type: 'p', text: 'hello world' },
      { type: 'h3', text: 'H' },
      { type: 'ol', items: ['one', 'two'] },
      { type: 'ul', items: ['x', 'y'] },
    ]);
  });

  it('splits bold runs', () => {
    expect(inlineRuns('a **b** c')).toEqual([{ text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c', bold: false }]);
  });

  it('both languages cover the same sections in the same order', () => {
    const ar = parseGuide(readFileSync('src/guide/ar.md', 'utf8'));
    const en = parseGuide(readFileSync('src/guide/en.md', 'utf8'));
    expect(ar.sections).toHaveLength(13);
    expect(en.sections).toHaveLength(13);
    expect(ar.sections.map((s) => s.blocks.map((b) => b.type))).toEqual(en.sections.map((s) => s.blocks.map((b) => b.type)));
  });
});
