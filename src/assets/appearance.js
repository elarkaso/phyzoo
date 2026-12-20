'use strict';
// Načítá se v <head>, aby se stránka rovnou vykreslila ve zvolených barvách.
(function () {
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var root = document.documentElement;
  var mode, theme;

  function apply() {
    root.dataset.mode = mode || (systemDark.matches ? 'dark' : 'light');
    root.dataset.theme = theme || 'forest';
    var form = document.getElementById('appearance');
    if (form) {
      form.elements.mode.value = root.dataset.mode;
      form.elements.theme.value = root.dataset.theme;
    }
  }

  function restore() {
    try {
      mode = localStorage.getItem('phyzoo.mode');
      theme = localStorage.getItem('phyzoo.theme');
    } catch {
      // Bez úložiště zůstává volba v paměti stránky.
    }
    apply();
  }

  restore();
  systemDark.addEventListener('change', apply);
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) restore();
  });
  document.addEventListener('DOMContentLoaded', function () {
    apply();
    document.getElementById('appearance').addEventListener('change', function (event) {
      var input = event.target;
      if (input.name === 'mode') mode = input.value;
      else theme = input.value;
      apply();
      try {
        localStorage.setItem('phyzoo.' + input.name, input.value);
      } catch {
        // Uložení může být v prohlížeči zakázané.
      }
    });
  });
})();
