export interface Chunk { page: number | null; content: string }

const MAX = 1400; // chars (~350 tokens)

const isTableLine = (l: string) => /^\s*\|.*\|\s*$/.test(l);

/** Split a long table by rows, repeating header + separator so every chunk is self-describing. */
function splitTable(lines: string[]): string[] {
  const header = lines.slice(0, 2).join('\n');
  const rows = lines.slice(2);
  const out: string[] = [];
  let cur: string[] = [];
  let len = header.length;
  for (const r of rows) {
    if (len + r.length > MAX && cur.length) {
      out.push(header + '\n' + cur.join('\n'));
      cur = [];
      len = header.length;
    }
    cur.push(r);
    len += r.length + 1;
  }
  if (cur.length) out.push(header + '\n' + cur.join('\n'));
  return out;
}

/** Break a block of prose at sentence boundaries when it exceeds MAX. */
function splitProse(text: string): string[] {
  if (text.length <= MAX) return [text];
  const sentences = text.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if (s.length > MAX) { // pathological: no punctuation
      if (cur) out.push(cur), (cur = '');
      for (let i = 0; i < s.length; i += MAX) out.push(s.slice(i, i + MAX));
      continue;
    }
    if (cur.length + s.length > MAX && cur) { out.push(cur); cur = ''; }
    cur += (cur ? ' ' : '') + s;
  }
  if (cur) out.push(cur);
  return out;
}

/** Input: text with `<<<PAGE n>>>` markers (or none). Tables are kept whole where possible. */
export function chunk(text: string): Chunk[] {
  const pages = text.split(/<<<PAGE (\d+)>>>/);
  const result: Chunk[] = [];
  const segments: [number | null, string][] = [];
  if (pages.length === 1) segments.push([null, pages[0]]);
  else for (let i = 1; i < pages.length; i += 2) segments.push([Number(pages[i]), pages[i + 1]]);

  for (const [page, body] of segments) {
    const blocks: string[] = [];
    let para: string[] = [];
    let table: string[] = [];
    const flushPara = () => { if (para.join('').trim()) blocks.push(para.join('\n').trim()); para = []; };
    const flushTable = () => {
      if (!table.length) return;
      const t = table.join('\n');
      if (t.length <= MAX || table.length < 3) blocks.push(t);
      else blocks.push(...splitTable(table));
      table = [];
    };
    for (const line of body.split('\n')) {
      if (isTableLine(line)) { flushPara(); table.push(line); continue; }
      flushTable();
      if (line.trim() === '') flushPara(); else para.push(line);
    }
    flushPara(); flushTable();

    // Pack small adjacent blocks together, keep tables as standalone chunks.
    let cur = '';
    const push = () => { if (cur.trim()) result.push({ page, content: cur.trim() }); cur = ''; };
    for (const b of blocks) {
      const table = isTableLine(b.split('\n')[0]);
      if (table) { push(); result.push({ page, content: b }); continue; }
      for (const piece of splitProse(b)) {
        if (cur.length + piece.length > MAX) push();
        cur += (cur ? '\n\n' : '') + piece;
      }
    }
    push();
  }
  return result;
}
