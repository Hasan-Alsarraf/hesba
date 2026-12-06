/** Tiny markdown subset for the user guide: ## sections, ### headings, lists, paragraphs, **bold**. */

export type Block =
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

export interface GuideSection { id: string; title: string; blocks: Block[] }
export interface GuideDoc { title: string; sections: GuideSection[] }

export function parseGuide(src: string): GuideDoc {
  const doc: GuideDoc = { title: '', sections: [] };
  let section: GuideSection | null = null;
  let para: string[] = [];
  let list: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const push = (b: Block) => { if (section) section.blocks.push(b); };
  const flush = () => {
    if (para.length) push({ type: 'p', text: para.join(' ') });
    if (list) push(list);
    para = [];
    list = null;
  };

  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    let m: RegExpExecArray | null;
    if (line === '') flush();
    else if ((m = /^# (.+)$/.exec(line))) { flush(); doc.title = m[1]; }
    else if ((m = /^## (.+)$/.exec(line))) {
      flush();
      section = { id: `s${doc.sections.length + 1}`, title: m[1], blocks: [] };
      doc.sections.push(section);
    }
    else if ((m = /^### (.+)$/.exec(line))) { flush(); push({ type: 'h3', text: m[1] }); }
    else if ((m = /^(?:- |\d+\. )(.+)$/.exec(line))) {
      const type = line.startsWith('- ') ? 'ul' : 'ol';
      if (para.length) { push({ type: 'p', text: para.join(' ') }); para = []; }
      if (list && list.type !== type) flush();
      list ??= { type, items: [] };
      list.items.push(m[1]);
    }
    else {
      if (list) flush();
      para.push(line);
    }
  }
  flush();
  return doc;
}

/** Splits text into plain and bold runs. */
export function inlineRuns(text: string): { text: string; bold: boolean }[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((r) => r.text !== '');
}
