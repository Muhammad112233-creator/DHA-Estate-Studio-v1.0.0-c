/* ==========================================================================
   DHA Estate Studio - settings.js
   Small, safe wrapper around localStorage for UI preferences and the theme.
   (Property data, images and maps use IndexedDB, introduced in Stage 3.)
   Never throws: if storage is blocked (private mode, full disk) the app keeps
   working and remembers values for the current session only.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  var PREFIX = 'dha.';
  var session = {};

  var settings = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        if (raw !== null) { return JSON.parse(raw); }
      } catch (e) { /* storage unavailable or corrupt value: fall through */ }
      return Object.prototype.hasOwnProperty.call(session, key) ? session[key] : fallback;
    },
    set: function (key, value) {
      session[key] = value;
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove: function (key) {
      delete session[key];
      try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };

  /* ---------------- Theme: 'light' | 'dark' | 'system' ---------------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function systemTheme() { return mq && mq.matches ? 'dark' : 'light'; }

  var theme = {
    mode: function () {
      var m = settings.get('theme', 'system');
      return m === 'light' || m === 'dark' ? m : 'system';
    },
    effective: function () {
      var m = theme.mode();
      return m === 'system' ? systemTheme() : m;
    },
    apply: function () {
      var eff = theme.effective();
      document.documentElement.setAttribute('data-theme', eff);
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) { meta.setAttribute('content', eff === 'dark' ? '#0a0f1d' : '#f5f3ee'); }
      if (typeof theme.onChange === 'function') { theme.onChange(eff, theme.mode()); }
    },
    set: function (mode) {
      settings.set('theme', mode === 'light' || mode === 'dark' ? mode : 'system');
      theme.apply();
    },
    toggle: function () { theme.set(theme.effective() === 'dark' ? 'light' : 'dark'); },
    onChange: null
  };

  if (mq) {
    var onSystemChange = function () { if (theme.mode() === 'system') { theme.apply(); } };
    if (mq.addEventListener) { mq.addEventListener('change', onSystemChange); }
    else if (mq.addListener) { mq.addListener(onSystemChange); }
  }

  /* ---------------- Brand (edited on the Brand Settings screen; read here for the shell) ---------------- */
  var DEFAULT_BRAND = { estateName: 'DHA Estate Studio', dealerName: '', logo: '' };
  var brand = {
    get: function () {
      var saved = settings.get('brand', {});
      var out = {};
      for (var k in DEFAULT_BRAND) { out[k] = (saved && typeof saved[k] === 'string' && saved[k]) ? saved[k] : DEFAULT_BRAND[k]; }
      return out;
    }
  };

  DHA.settings = settings;
  DHA.theme = theme;
  DHA.brand = brand;
  DHA.VERSION = '1.0.0';
  DHA.STAGE = 15;
})();
