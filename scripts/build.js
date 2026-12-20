'use strict';
// Sestaví statický web do dist/: rozcestník (index.html) a stránku <adresa>.html pro každý tests/*.md.
// Chyba v kterémkoli testu build zastaví, aby se nenasadil rozbitý test.
const fs = require('fs');
const path = require('path');
const { parseTest, toClientData } = require('./parse-test');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const TESTS_DIR = path.join(ROOT, 'tests');
const DIST = path.join(ROOT, 'dist');
const RESERVED_SLUGS = new Set(['index', '404']);

function plural(n, one, few, many) {
  const word = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return n + ' ' + word;
}

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Název souboru -> adresa stránky („Fyziologie zvířat II.md“ -> „fyziologie-zvirat-ii“)
function slugify(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// JSON bezpečný pro vložení do <script> (nemůže ukončit tag ani otevřít komentář)
function jsonForScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

// Doplní {{proměnné}} do šablony; vložené hodnoty se už dál nezpracovávají
function render(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`Šablona používá neznámou proměnnou {{${key}}}.`);
    return vars[key];
  });
}

function loadTests() {
  const problems = [];
  const tests = [];
  const fileBySlug = new Map();
  const files = fs.readdirSync(TESTS_DIR).filter((f) => f.toLowerCase().endsWith('.md')).sort();
  for (const file of files) {
    const rel = 'tests/' + file;
    const slug = slugify(path.basename(file, path.extname(file)));
    if (!slug || RESERVED_SLUGS.has(slug)) {
      problems.push(`${rel}: z názvu souboru vzniká nepovolená adresa „${slug}“, soubor přejmenujte.`);
      continue;
    }
    if (fileBySlug.has(slug)) {
      problems.push(`${rel}: adresa „${slug}“ koliduje se souborem ${fileBySlug.get(slug)}, soubor přejmenujte.`);
      continue;
    }
    fileBySlug.set(slug, rel);
    const { test, errors } = parseTest(fs.readFileSync(path.join(TESTS_DIR, file), 'utf8'));
    errors.forEach((e) => problems.push(`${rel}:${e.line}: ${e.message}`));
    tests.push({ slug, test, total: test.topics.reduce((n, t) => n + t.questions.length, 0) });
  }
  return { tests, problems };
}

function renderTestCard({ slug, test, total }) {
  const cover = `assets/covers/${slug}.webp`;
  const image = fs.existsSync(path.join(SRC, cover)) ? `<img src="${cover}" alt="">` : '';
  return `<li><a class="card test-card" href="${slug}.html">` +
    `<h2>${image}${escHtml(test.title)}</h2>` +
    (test.description ? `<p class="test-desc">${escHtml(test.description)}</p>` : '') +
    '<div class="test-meta">' +
      '<span><svg class="icon" aria-hidden="true"><use href="#i-question"/></svg>' +
        plural(total, 'otázka', 'otázky', 'otázek') + '</span>' +
      '<span><svg class="icon" aria-hidden="true"><use href="#i-layers"/></svg>' +
        plural(test.topics.length, 'téma', 'témata', 'témat') + '</span>' +
      '<span class="test-go"><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>' +
    '</div>' +
    '</a></li>';
}

function build() {
  const { tests, problems } = loadTests();
  if (problems.length) {
    console.error('Build zastaven – chyby v testech:\n' + problems.map((p) => '  ' + p).join('\n'));
    process.exit(1);
  }
  tests.sort((a, b) => a.test.title.localeCompare(b.test.title, 'cs'));

  const readSrc = (name) => fs.readFileSync(path.join(SRC, name), 'utf8');
  const shared = { icons: readSrc('icons.svg').trim(), header: readSrc('header.html').trim() };
  const testTemplate = readSrc('test.html');

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.cpSync(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  for (const t of tests) {
    fs.writeFileSync(path.join(DIST, t.slug + '.html'), render(testTemplate, {
      ...shared,
      title: escHtml(t.test.title),
      data: jsonForScript(toClientData(t.test))
    }));
    console.log(`  ${t.slug}.html – ${plural(t.total, 'otázka', 'otázky', 'otázek')} ` +
      `(${t.test.topics.map((x) => x.questions.length).join(' / ')})`);
  }

  const questionTotal = tests.reduce((n, t) => n + t.total, 0);
  fs.writeFileSync(path.join(DIST, 'index.html'), render(readSrc('index.html'), {
    ...shared,
    summary: tests.length
      ? `${plural(tests.length, 'test', 'testy', 'testů')} · ${plural(questionTotal, 'otázka', 'otázky', 'otázek')} celkem`
      : 'Zatím tu nejsou žádné testy.',
    tests: tests.length ? '<ul class="test-list">' + tests.map(renderTestCard).join('') + '</ul>' : ''
  }));
  console.log(`Hotovo: dist/ (${plural(tests.length, 'test', 'testy', 'testů')})`);
}

build();
