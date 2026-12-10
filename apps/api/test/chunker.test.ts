import { describe, it, expect } from 'vitest';
import { chunk } from '../src/services/chunker.js';

describe('chunker', () => {
  it('keeps page numbers', () => {
    const c = chunk('<<<PAGE 1>>>\nHello world.\n<<<PAGE 2>>>\nSecond page.');
    expect(c.map((x) => x.page)).toEqual([1, 2]);
  });
  it('keeps a small table whole and as its own chunk', () => {
    const t = '| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |';
    const c = chunk(`Intro text.\n\n${t}\n\nOutro.`);
    expect(c.some((x) => x.content === t)).toBe(true);
  });
  it('splits a huge table by rows and repeats the header in every chunk', () => {
    const rows = Array.from({ length: 200 }, (_, i) => `| item${i} | ${i * 10} | some description text |`);
    const t = ['| name | qty | notes |', '|---|---|---|', ...rows].join('\n');
    const c = chunk(t);
    expect(c.length).toBeGreaterThan(2);
    for (const x of c) expect(x.content.startsWith('| name | qty | notes |\n|---|---|---|')).toBe(true);
    const all = c.map((x) => x.content).join('\n');
    for (let i = 0; i < 200; i++) expect(all).toContain(`item${i} `);
  });
  it('handles text with no punctuation without hanging', () => {
    expect(chunk('x'.repeat(10000)).length).toBeGreaterThan(5);
  });
});
