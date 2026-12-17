'use strict';
// Parser a validátor testu ve formátu phyzoo Markdown (popis formátu v README.md).

const H1_RE = /^#\s+(.+)$/;
const TOPIC_RE = /^##\s+(\d+)\.\s+(.+)$/;
const H2_RE = /^##\s+(.+)$/;
const QUESTION_RE = /^###\s+(\d+)\.\s+(.+)$/;
const VARIANT_RE = /^(.*?)\s*\*\(varianta\)\*$/;
const OPTION_RE = /^-\s+\[([ xX])\]\s+([a-z])\)\s?(.*)$/;
const NOTE_RE = /^>\s?(.*)$/;
const ANSWER_RE = /^\*\*Správně:\*\*\s*(.*)$/;
const TOC_ENTRY_RE = /^(\d+)\.\s+\[.+\]\(#[^)]*\)\s+[–-]\s+(\d+)\s+otáz/;
const TOTAL_RE = /Celkem\s+\**(\d+)\s+otáz/;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

// Odstraní inline Markdown (tučné, kurzíva, kód) pro zobrazení jako prostý text
function plainText(s) {
  return s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/`([^`]*)`/g, '$1').trim();
}

// Vrací { test: { title, description, topics }, errors: [{ line, message }] }
function parseTest(md) {
  const test = { title: '', description: '', topics: [] };
  const descLines = [];
  let descDone = false;
  let declaredTotal = null; // { count, line } z věty „Celkem **N otázek**“
  const declaredTopics = new Map(); // číslo tématu -> { count, line } z oddílu „## Obsah“
  let section = null; // 'intro' | 'toc' | 'topic' | 'other'
  let topic = null;
  let q = null;

  md.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+$/, '');
    const ln = i + 1;
    let m;
    if (!test.title && (m = line.match(H1_RE))) {
      test.title = plainText(m[1]);
      section = 'intro';
      return;
    }
    // Téma: „## 1. Název“
    if ((m = line.match(TOPIC_RE))) {
      topic = { num: +m[1], title: plainText(m[2]), questions: [], line: ln };
      test.topics.push(topic);
      q = null;
      section = 'topic';
      return;
    }
    // Jiný nadpis 2. úrovně („Obsah“ apod.) – nejde o téma
    if ((m = line.match(H2_RE))) {
      topic = null;
      q = null;
      section = /^obsah$/i.test(m[1]) ? 'toc' : 'other';
      return;
    }

    if (section === 'intro') {
      if (!declaredTotal && (m = line.match(TOTAL_RE))) declaredTotal = { count: +m[1], line: ln };
      // Popis testu = první odstavec pod nadpisem
      if (!descDone) {
        if (line) descLines.push(line.trim());
        else if (descLines.length) descDone = true;
      }
      return;
    }
    if (section === 'toc') {
      if ((m = line.match(TOC_ENTRY_RE))) declaredTopics.set(+m[1], { count: +m[2], line: ln });
      return;
    }
    if (section !== 'topic') return;

    // Otázka: „### 12. Text“ (případně s dovětkem *(varianta)*)
    if ((m = line.match(QUESTION_RE))) {
      let text = m[2];
      let variant = false;
      const vm = text.match(VARIANT_RE);
      if (vm) { text = vm[1]; variant = true; }
      q = { num: +m[1], text, variant, options: [], notes: [], answer: null, line: ln };
      topic.questions.push(q);
      return;
    }
    if (!q) return;

    // Možnost: „- [x] a) text“ / „- [ ] b) text“
    if ((m = line.match(OPTION_RE))) {
      q.options.push({ letter: m[2], text: m[3], correct: m[1] !== ' ', line: ln });
      return;
    }
    // Poznámka: „> ⚠️ …“ / „> ℹ️ …“
    if ((m = line.match(NOTE_RE))) {
      if (m[1]) q.notes.push(m[1]);
      return;
    }
    // „**Správně:** a, c“ – slouží jen ke kontrole proti [x]
    if ((m = line.match(ANSWER_RE))) {
      const letters = m[1].split(/[,\s]+/).filter((t) => /^[a-z]\)?$/.test(t)).map((t) => t[0]);
      q.answer = { letters, line: ln };
    }
  });
  test.description = plainText(descLines.join(' '));

  return { test, errors: validate(test, declaredTotal, declaredTopics) };
}

function validate(test, declaredTotal, declaredTopics) {
  const errors = [];
  const err = (line, message) => errors.push({ line, message });
  if (!test.title) err(1, 'Chybí nadpis testu „# Název“.');

  let total = 0;
  test.topics.forEach((t) => {
    total += t.questions.length;
    if (!t.questions.length) err(t.line, `Téma „${t.title}“ nemá žádné otázky.`);
    t.questions.forEach((q) => {
      const label = `Otázka ${q.num}`;
      if (q.options.length < 2) err(q.line, `${label} potřebuje alespoň 2 možnosti (nalezeno: ${q.options.length}).`);
      if (!q.options.some((o) => o.correct)) err(q.line, `${label} nemá žádnou správnou možnost [x].`);
      q.options.forEach((o, i) => {
        if (o.letter !== LETTERS[i]) err(o.line, `${label}: možnost „${o.letter})“ má být „${LETTERS[i]})“ – písmena jdou postupně od a).`);
      });
      if (q.answer) {
        const marked = q.options.filter((o) => o.correct).map((o) => o.letter).join(', ');
        const declared = q.answer.letters.slice().sort().join(', ');
        if (marked !== declared) {
          err(q.answer.line, `${label}: „Správně: ${declared}“ nesouhlasí se zaškrtnutými možnostmi [x] (${marked || 'žádná'}).`);
        }
      }
    });
  });

  if (!total) err(1, 'Nenalezena žádná otázka. Otázky patří pod téma „## 1. Název“ ve tvaru „### 1. Text“ s možnostmi „- [x] a) …“.');
  if (declaredTotal && declaredTotal.count !== total) {
    err(declaredTotal.line, `Počet otázek v úvodu (${declaredTotal.count}) nesouhlasí s načteným počtem (${total}).`);
  }
  declaredTopics.forEach((d, num) => {
    const t = test.topics.find((x) => x.num === num);
    if (!t) err(d.line, `Obsah uvádí téma ${num}, které v souboru není.`);
    else if (t.questions.length !== d.count) {
      err(d.line, `Počet otázek tématu ${num} v Obsahu (${d.count}) nesouhlasí s načteným počtem (${t.questions.length}).`);
    }
  });
  return errors.sort((a, b) => a.line - b.line);
}

// Data pro stránku testu (bez pomocných údajů parseru)
function toClientData(test) {
  return {
    topics: test.topics.map((t) => ({
      num: t.num,
      title: t.title,
      questions: t.questions.map((q) => ({
        num: q.num,
        text: q.text,
        variant: q.variant,
        options: q.options.map((o) => ({ text: o.text, correct: o.correct })),
        notes: q.notes
      }))
    }))
  };
}

module.exports = { parseTest, toClientData };
