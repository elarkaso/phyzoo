'use strict';
// Logika stránky testu. Otázky vkládá build (scripts/build.js) jako JSON do <script id="test-data">.
(function () {
  // ===== Konstanty =====
  var LETTERS = 'abcdefghijklmnopqrstuvwxyz';

  // ===== Pomocné funkce =====
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // Escapování textu pro bezpečné vložení do HTML
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Fisher–Yatesovo zamíchání (vrací nové pole)
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function range(n) { var r = []; for (var i = 0; i < n; i++) r.push(i); return r; }

  // Skloňování slova „otázka“
  function questionsWord(n) {
    if (n === 1) return 'otázka';
    if (n >= 2 && n <= 4) return 'otázky';
    return 'otázek';
  }

  // ===== Data testu =====
  // Vrací pole témat: { id, num, title, questions: [{ num, text, variant, options: [{ text, correct }], notes, topicId }] }
  function loadTopics() {
    var data = JSON.parse($('#test-data').textContent);
    return data.topics.map(function (t, id) {
      t.id = id;
      t.questions.forEach(function (q) { q.topicId = id; });
      return t;
    });
  }

  // ===== Stav aplikace (jen v paměti) =====
  var state = {
    topics: [],
    settings: { topicIds: [], count: '20', shuffle: true },
    countChoice: null, // počet otázek naposledy zvolený uživatelem; jeho volba může být dočasně skrytá
    run: null // { items: [{ q, order }], index, score, answers: [], evaluated }
  };

  // Přesná shoda množiny vybraných a správných možností
  function isExactMatch(q, selected) {
    var correct = [];
    q.options.forEach(function (o, i) { if (o.correct) correct.push(i); });
    return selected.size === correct.length && correct.every(function (i) { return selected.has(i); });
  }

  function startRun(questions) {
    state.run = {
      items: shuffle(questions).map(function (q) {
        var idx = range(q.options.length);
        return { q: q, order: state.settings.shuffle ? shuffle(idx) : idx };
      }),
      index: 0,
      score: 0,
      answers: [],
      evaluated: false
    };
    showScreen('quiz');
    renderQuestion();
  }

  // Nový test podle aktuálního nastavení z úvodní obrazovky
  function startFromSettings() {
    var s = state.settings;
    var pool = [];
    state.topics.forEach(function (t) {
      if (s.topicIds.indexOf(t.id) !== -1) pool = pool.concat(t.questions);
    });
    if (!pool.length) return;
    var n = s.count === 'all' ? pool.length : Math.min(+s.count, pool.length);
    startRun(shuffle(pool).slice(0, n));
  }

  // ===== Přepínání obrazovek =====
  var screens = {
    start: $('#screen-start'),
    quiz: $('#screen-quiz'),
    results: $('#screen-results')
  };

  function showScreen(name) {
    Object.keys(screens).forEach(function (k) { screens[k].hidden = k !== name; });
    window.scrollTo(0, 0);
  }

  function focusHeading(name) {
    var h = $('[data-focus]', screens[name]);
    if (h) h.focus({ preventScroll: true });
  }

  // ===== Úvodní obrazovka =====
  function renderStart() {
    var total = state.topics.reduce(function (a, t) { return a + t.questions.length; }, 0);
    $('#start-intro').textContent = total + ' ' + questionsWord(total) + ' ze ' + state.topics.length +
      ' témat. Vyberte, co chcete procvičit.';
    $('#topic-list').innerHTML = state.topics.map(function (t) {
      return '<label class="check-row">' +
        '<input type="checkbox" name="topic" value="' + t.id + '" checked>' +
        '<span class="label-text">' + esc(t.num + '. ' + t.title) + '</span>' +
        '<span class="count">' + t.questions.length + '</span>' +
        '</label>';
    }).join('');
    state.countChoice = $('#start-form input[name="count"]:checked').value;
    updateStartSummary();
  }

  function readSettings() {
    var form = $('#start-form');
    state.settings = {
      topicIds: $all('input[name="topic"]:checked', form).map(function (i) { return +i.value; }),
      count: ($('input[name="count"]:checked', form) || { value: '20' }).value,
      shuffle: form.elements.shuffle.checked
    };
  }

  // Počty, které nejsou menší než počet dostupných otázek, by znamenaly totéž co „Všechny“, proto se skryjí.
  // Skrytá volba uživatele se zatím nahradí „Všechny“ a vrátí se, jakmile je vybraných otázek zase dost.
  // Vrací hodnotu zaškrtnuté volby.
  function syncCountChips(available) {
    var all = null;
    var chosen = null;
    $all('#start-form input[name="count"]').forEach(function (r) {
      if (r.value === 'all') all = r;
      else r.closest('.chip').hidden = +r.value >= available;
      if (r.value === state.countChoice) chosen = r;
    });
    var checked = chosen.closest('.chip').hidden ? all : chosen;
    checked.checked = true;
    return checked.value;
  }

  function updateStartSummary() {
    readSettings();
    var s = state.settings;
    var available = state.topics.reduce(function (a, t) {
      return a + (s.topicIds.indexOf(t.id) !== -1 ? t.questions.length : 0);
    }, 0);
    s.count = syncCountChips(available);
    var n = s.count === 'all' ? available : Math.min(+s.count, available);
    var summary = $('#start-summary');
    var btn = $('#start-btn');
    if (!available) {
      summary.textContent = 'Vyberte alespoň jedno téma.';
      btn.disabled = true;
    } else {
      summary.textContent = 'Test bude mít ' + n + ' ' + questionsWord(n) + ' (k dispozici ' + available + ').';
      btn.disabled = false;
    }
    var allChecked = s.topicIds.length === state.topics.length;
    $('#toggle-topics').textContent = allChecked ? 'Zrušit výběr' : 'Vybrat vše';
  }

  // ===== Obrazovka otázky =====
  function renderQuestion() {
    var run = state.run;
    var item = run.items[run.index];
    var q = item.q;
    var total = run.items.length;
    var n = run.index + 1;
    var topic = state.topics[q.topicId];
    run.evaluated = false;

    var optionsHtml = item.order.map(function (oi, pos) {
      return '<label class="option">' +
        '<input type="checkbox" name="opt" value="' + oi + '">' +
        '<span class="letter">' + LETTERS[pos] + ')</span>' +
        '<span class="opt-text">' + esc(q.options[oi].text) + '</span>' +
        '</label>';
    }).join('');

    screens.quiz.innerHTML =
      '<div class="quiz-top">' +
        '<div class="quiz-meta">' +
          '<div>' +
            '<p class="counter" id="q-counter">Otázka ' + n + ' / ' + total + '</p>' +
            '<p class="score" id="q-score">Skóre: ' + run.score + ' / ' + run.index + '</p>' +
          '</div>' +
          '<button type="button" class="btn btn-ghost" id="quit-btn">Ukončit test</button>' +
        '</div>' +
        '<div class="progress" role="progressbar" aria-labelledby="q-counter" aria-valuemin="0" aria-valuemax="' + total +
          '" aria-valuenow="' + n + '"><span style="width:' + (n / total * 100).toFixed(2) + '%"></span></div>' +
      '</div>' +
      '<form id="quiz-form" novalidate>' +
        '<fieldset class="question" aria-labelledby="q-text" aria-describedby="q-hint">' +
          '<p class="eyebrow">' + esc(topic.title) + ' · č. ' + q.num + '</p>' +
          '<h2 class="q-text" id="q-text" tabindex="-1" data-focus>' + esc(q.text) +
            (q.variant ? ' <span class="tag">varianta</span>' : '') + '</h2>' +
          '<p class="hint" id="q-hint"><svg class="icon" aria-hidden="true"><use href="#i-paw"/></svg>Vyberte jednu nebo více možností</p>' +
          '<div class="options">' + optionsHtml + '</div>' +
        '</fieldset>' +
        '<div id="feedback" class="feedback" role="status" aria-live="polite"></div>' +
        '<div id="notes"></div>' +
        '<div class="actions"><button type="submit" class="btn btn-primary" id="main-btn">Vyhodnotit</button></div>' +
      '</form>';
  }

  function setFeedback(text, cls) {
    var fb = $('#feedback');
    fb.className = 'feedback ' + cls;
    fb.textContent = text;
  }

  // Vyhodnocení aktuální otázky
  function evaluateQuestion() {
    var run = state.run;
    var item = run.items[run.index];
    var q = item.q;
    var inputs = $all('input[name="opt"]', screens.quiz);
    var selected = new Set();
    inputs.forEach(function (inp) { if (inp.checked) selected.add(+inp.value); });

    if (!selected.size) {
      setFeedback('Vyberte alespoň jednu možnost.', 'is-hint');
      return;
    }

    var ok = isExactMatch(q, selected);
    run.evaluated = true;
    if (ok) run.score++;
    run.answers.push({ q: q, order: item.order, selected: selected, ok: ok });

    // Označení možností barvou + ikonou + textem
    inputs.forEach(function (inp) {
      var idx = +inp.value;
      var o = q.options[idx];
      var label = inp.closest('.option');
      inp.disabled = true;
      label.classList.add('is-done');
      var cls = '', txt = '';
      if (o.correct && selected.has(idx)) { cls = 'is-ok'; txt = '✓ Správně zvoleno'; }
      else if (o.correct) { cls = 'is-missed'; txt = '✓ Správná možnost (nezvolena)'; }
      else if (selected.has(idx)) { cls = 'is-wrong'; txt = '✗ Chybně zvoleno'; }
      if (cls) {
        label.classList.add(cls);
        label.insertAdjacentHTML('beforeend', '<span class="mark">' + txt + '</span>');
      }
    });

    var correctLetters = item.order
      .map(function (oi, pos) { return q.options[oi].correct ? LETTERS[pos] : null; })
      .filter(Boolean).join(', ');
    if (ok) setFeedback('✓ Správně! Získáváte 1 bod.', 'is-ok');
    else setFeedback('✗ Špatně – 0 bodů. Správná odpověď: ' + correctLetters + '.', 'is-bad');

    // Poznámky k otázce se ukazují až po vyhodnocení
    $('#notes').innerHTML = q.notes.map(function (note) {
      var kind = note.indexOf('⚠') === 0 ? 'warn' : 'info';
      return '<p class="note ' + kind + '">' + esc(note) + '</p>';
    }).join('');

    $('#q-score').textContent = 'Skóre: ' + run.score + ' / ' + (run.index + 1);
    var btn = $('#main-btn');
    btn.textContent = run.index + 1 < run.items.length ? 'Další otázka' : 'Zobrazit výsledky';
    btn.focus({ preventScroll: true });
  }

  function nextQuestion() {
    var run = state.run;
    run.index++;
    if (run.index >= run.items.length) {
      renderResults();
      return;
    }
    renderQuestion();
    window.scrollTo(0, 0);
    focusHeading('quiz');
  }

  // ===== Výsledková obrazovka =====
  function verdictFor(pct) {
    if (pct >= 90) return 'Výborně! Látku máte skvěle zvládnutou.';
    if (pct >= 75) return 'Velmi dobře! Ještě pár drobností doladit.';
    if (pct >= 50) return 'Dobrý základ, ale je co zlepšovat.';
    return 'Zatím to chce víc procvičování – nevzdávejte to.';
  }

  function reviewOptions(ans, filter) {
    return ans.order.map(function (oi, pos) {
      var o = ans.q.options[oi];
      if (!filter(o, oi)) return '';
      var good = o.correct;
      return '<li class="' + (good ? 'ok' : 'bad') + '">' +
        '<span class="sym" aria-hidden="true">' + (good ? '✓' : '✗') + '</span>' +
        '<span><span class="sr-only">' + (good ? 'správná: ' : 'chybná: ') + '</span>' +
        LETTERS[pos] + ') ' + esc(o.text) + '</span></li>';
    }).join('');
  }

  function renderResults() {
    var run = state.run;
    var total = run.items.length;
    var pct = total ? Math.round(run.score / total * 100) : 0;
    var wrong = run.answers.filter(function (a) { return !a.ok; });
    var topicNums = [];
    run.items.forEach(function (it) {
      var num = state.topics[it.q.topicId].num;
      if (topicNums.indexOf(num) === -1) topicNums.push(num);
    });
    topicNums.sort(function (a, b) { return a - b; });
    var when = new Date().toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    var reviewHtml = wrong.length
      ? '<details class="card"><summary>Chybně zodpovězené otázky (' + wrong.length + ')</summary>' +
          '<ol class="review-list">' + wrong.map(function (a) {
            return '<li class="review-item">' +
              '<p class="review-q">' + esc(a.q.text) + (a.q.variant ? ' <span class="tag">varianta</span>' : '') + '</p>' +
              '<p class="review-label">Vaše volba:</p>' +
              '<ul class="review-opts">' + reviewOptions(a, function (o, oi) { return a.selected.has(oi); }) + '</ul>' +
              '<p class="review-label">Správně:</p>' +
              '<ul class="review-opts">' + reviewOptions(a, function (o) { return o.correct; }) + '</ul>' +
              a.q.notes.map(function (note) {
                return '<p class="note ' + (note.indexOf('⚠') === 0 ? 'warn' : 'info') + '">' + esc(note) + '</p>';
              }).join('') +
              '</li>';
          }).join('') + '</ol></details>'
      : '<p class="card all-ok">✓ Všechny otázky zodpovězeny správně.</p>';

    screens.results.innerHTML =
      '<div class="card score-card">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>' +
        '<h2 id="results-title" tabindex="-1" data-focus>Výsledek testu</h2>' +
        '<p class="score-value">' + run.score + ' / ' + total + ' <span class="pct">' + pct + ' %</span></p>' +
        '<div class="progress meter" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
        '<p class="verdict">' + verdictFor(pct) + '</p>' +
        '<p class="meta-line">' + esc(when) + ' · ' + (topicNums.length > 1 ? 'Témata ' : 'Téma ') + topicNums.join(', ') + '</p>' +
      '</div>' +
      reviewHtml +
      '<div class="btn-grid">' +
        (wrong.length ? '<button type="button" class="btn btn-primary wide" data-action="retry">Zopakovat chybné otázky</button>' : '') +
        '<button type="button" class="btn ' + (wrong.length ? 'btn-secondary' : 'btn-primary') + '" data-action="new">Nový test</button>' +
        '<button type="button" class="btn btn-secondary" data-action="settings">Změnit nastavení</button>' +
      '</div>' +
      '<p class="notice" role="note"><svg class="icon" aria-hidden="true"><use href="#i-camera"/></svg>' +
        '<span>Výsledek se nikam neukládá. Pokud si ho chcete ponechat, udělejte si screenshot této obrazovky.</span></p>';

    showScreen('results');
    focusHeading('results');
  }

  function showStart() {
    state.run = null;
    screens.quiz.innerHTML = '';
    screens.results.innerHTML = '';
    showScreen('start');
    focusHeading('start');
  }

  // ===== Obsluha událostí =====
  function bindEvents() {
    var startForm = $('#start-form');
    startForm.addEventListener('change', function (e) {
      if (e.target.name === 'count') state.countChoice = e.target.value;
      updateStartSummary();
    });
    startForm.addEventListener('submit', function (e) {
      e.preventDefault();
      readSettings();
      startFromSettings();
      focusHeading('quiz');
    });
    $('#toggle-topics').addEventListener('click', function () {
      var boxes = $all('input[name="topic"]', startForm);
      var allChecked = boxes.every(function (b) { return b.checked; });
      boxes.forEach(function (b) { b.checked = !allChecked; });
      updateStartSummary();
    });

    // Formulář otázky: Enter/klik = Vyhodnotit, potom Další otázka
    screens.quiz.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!state.run) return;
      if (state.run.evaluated) nextQuestion();
      else evaluateQuestion();
    });
    screens.quiz.addEventListener('change', function (e) {
      // Po změně výběru skryj případnou výzvu „Vyberte alespoň jednu možnost“
      if (e.target.name === 'opt' && !state.run.evaluated) setFeedback('', '');
    });
    screens.quiz.addEventListener('click', function (e) {
      if (e.target.closest('#quit-btn') &&
          window.confirm('Opravdu chcete test ukončit? Rozpracovaný postup se ztratí.')) {
        showStart();
      }
    });

    screens.results.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action === 'retry') {
        var wrongQs = state.run.answers.filter(function (a) { return !a.ok; }).map(function (a) { return a.q; });
        startRun(wrongQs);
        focusHeading('quiz');
      } else if (action === 'new') {
        startFromSettings();
        focusHeading('quiz');
      } else if (action === 'settings') {
        showStart();
      }
    });

    // Odchod ze stránky (odkaz na rozcestník) uprostřed testu chce potvrzení
    document.addEventListener('click', function (e) {
      if (!screens.quiz.hidden && e.target.closest('a[href]') &&
          !window.confirm('Opravdu chcete test opustit? Rozpracovaný postup se ztratí.')) {
        e.preventDefault();
      }
    });
  }

  // ===== Inicializace =====
  function init() {
    state.topics = loadTopics();
    renderStart();
    bindEvents();
  }

  init();
})();
