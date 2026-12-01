/* ==========================================================================
   DHA Estate Studio - ui.js
   Shared UI helpers: escaping, icons, toasts, notifications, global search.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});

  /* ---------------- Helpers ---------------- */
  DHA.esc = function (s) {
    var map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return map[c]; });
  };

  DHA.$ = function (sel, root) { return (root || document).querySelector(sel); };
  DHA.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* Replace <span data-icon="name" data-size="18"> placeholders with inline SVG. */
  DHA.hydrateIcons = function (root) {
    DHA.$$('[data-icon]', root || document).forEach(function (el) {
      var svg = DHA.icon(el.getAttribute('data-icon'), parseInt(el.getAttribute('data-size'), 10) || 20);
      if (!svg) { return; }
      var holder = document.createElement('span');
      holder.innerHTML = svg;
      var node = holder.firstChild;
      if (el.className) { node.setAttribute('class', 'icon ' + el.className); }
      el.parentNode.replaceChild(node, el);
    });
  };

  DHA.formatBytes = function (n) {
    if (typeof n !== 'number' || !isFinite(n) || n < 0) { return ''; }
    if (n < 1024) { return n + ' B'; }
    var units = ['KB', 'MB', 'GB', 'TB'];
    var i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    return (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10) + ' ' + units[i];
  };

  function timeAgo(ts) {
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) { return 'Just now'; }
    var m = Math.round(s / 60);
    if (m < 60) { return m + ' min ago'; }
    var h = Math.round(m / 60);
    if (h < 24) { return h + ' hr ago'; }
    var d = Math.round(h / 24);
    if (d < 7) { return d + (d === 1 ? ' day ago' : ' days ago'); }
    return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  DHA.timeAgo = timeAgo;

  /* ---------------- Confirm dialog (used before every destructive action) ----------------
     DHA.confirm({ title, message, confirmText, cancelText, danger }) -> Promise<boolean> */
  DHA.confirm = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      if (typeof HTMLDialogElement === 'undefined') {
        resolve(window.confirm((opts.title ? opts.title + '\n\n' : '') + (opts.message || '')));
        return;
      }
      var uid = 'dlg' + Date.now().toString(36);
      var d = document.createElement('dialog');
      d.className = 'dialog';
      d.setAttribute('aria-labelledby', uid + 't');
      d.setAttribute('aria-describedby', uid + 'm');
      d.innerHTML =
        '<form method="dialog" class="dialog-body">' +
          '<h2 class="dialog-title" id="' + uid + 't">' + DHA.esc(opts.title || 'Are you sure?') + '</h2>' +
          '<p class="dialog-msg" id="' + uid + 'm">' + DHA.esc(opts.message || '') + '</p>' +
          '<div class="dialog-actions">' +
            '<button type="submit" value="cancel" class="btn btn-outline" autofocus>' + DHA.esc(opts.cancelText || 'Cancel') + '</button>' +
            '<button type="submit" value="ok" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-gold') + '">' + DHA.esc(opts.confirmText || 'Confirm') + '</button>' +
          '</div>' +
        '</form>';
      document.body.appendChild(d);
      d.addEventListener('close', function () {
        var ok = d.returnValue === 'ok';
        if (d.parentNode) { d.parentNode.removeChild(d); }
        resolve(ok);
      });
      // click on the dimmed backdrop cancels
      d.addEventListener('mousedown', function (e) { if (e.target === d) { d.close('cancel'); } });
      d.showModal();
    });
  };

  /* ---------------- Toasts ---------------- */
  DHA.toast = function (title, message, type) {
    var region = DHA.$('#toasts');
    if (!region) { return; }
    var icon = type === 'error' ? 'circle-alert' : type === 'success' ? 'circle-check' : 'info';
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' is-' + type : '');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = DHA.icon(icon, 18) +
      '<div><div class="toast-title">' + DHA.esc(title) + '</div>' +
      (message ? '<div class="toast-msg">' + DHA.esc(message) + '</div>' : '') + '</div>';
    region.appendChild(el);
    // Keep the stack short
    while (region.children.length > 4) { region.removeChild(region.firstChild); }
    var timer = setTimeout(dismiss, type === 'error' ? 7000 : 4200);
    function dismiss() {
      clearTimeout(timer);
      if (!el.parentNode) { return; }
      el.classList.add('is-leaving');
      setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 200);
    }
    el.addEventListener('click', dismiss);
  };

  /* ---------------- Notifications (persisted, max 30) ---------------- */
  var NKEY = 'notifications';
  var notifications = {
    list: function () {
      var l = DHA.settings.get(NKEY, []);
      return Array.isArray(l) ? l : [];
    },
    unread: function () { return notifications.list().filter(function (n) { return !n.read; }).length; },
    add: function (n) {
      var list = notifications.list();
      list.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title: String(n.title || ''), message: String(n.message || ''),
        icon: n.icon || 'bell', time: Date.now(), read: false
      });
      DHA.settings.set(NKEY, list.slice(0, 30));
      notifications.changed();
    },
    markAllRead: function () {
      var list = notifications.list();
      list.forEach(function (n) { n.read = true; });
      DHA.settings.set(NKEY, list);
      notifications.changed();
    },
    clear: function () { DHA.settings.set(NKEY, []); notifications.changed(); },
    changed: function () { if (typeof notifications.onChange === 'function') { notifications.onChange(); } },
    onChange: null
  };
  DHA.notifications = notifications;

  DHA.initNotifications = function () {
    var btn = DHA.$('#notifBtn');
    var panel = DHA.$('#notifPanel');
    var dot = DHA.$('#notifDot');
    var list = DHA.$('#notifList');
    var clearBtn = DHA.$('#notifClear');
    if (!btn || !panel || !list) { return; }

    function renderDot() { dot.hidden = notifications.unread() === 0; }

    function renderList() {
      var items = notifications.list();
      if (!items.length) {
        list.innerHTML = '<div class="notif-empty">You are all caught up.</div>';
        return;
      }
      list.innerHTML = items.map(function (n) {
        return '<div class="notif-item' + (n.read ? '' : ' is-unread') + '">' +
          '<div class="notif-ic">' + DHA.icon(n.icon, 18) + '</div>' +
          '<div><div class="notif-title">' + DHA.esc(n.title) + '</div>' +
          (n.message ? '<div class="notif-msg">' + DHA.esc(n.message) + '</div>' : '') +
          '<div class="notif-time">' + DHA.esc(timeAgo(n.time)) + '</div></div></div>';
      }).join('');
    }

    function open() {
      renderList();
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      notifications.markAllRead(); // list keeps its unread styling for this view
    }
    function close() {
      panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
    DHA.closeNotifications = close;

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (panel.hidden) { open(); } else { close(); }
    });
    clearBtn.addEventListener('click', function () { notifications.clear(); renderList(); });
    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', close);

    notifications.onChange = function () { renderDot(); if (!panel.hidden) { renderList(); } };
    renderDot();

    // First run welcome
    if (!DHA.settings.get('welcomed', false)) {
      DHA.settings.set('welcomed', true);
      notifications.add({
        title: 'Welcome to DHA Estate Studio',
        message: 'Stage 1 is ready: dashboard, navigation, themes and search. Property forms arrive in Stage 2.',
        icon: 'sparkles'
      });
    }
  };

  /* ---------------- Global search (navigates to sections) ---------------- */
  DHA.initSearch = function (getItems, onPick) {
    var input = DHA.$('#globalSearch');
    var box = DHA.$('#searchResults');
    if (!input || !box) { return; }
    var shown = [];
    var sel = -1;

    function score(item, q) {
      var label = item.label.toLowerCase();
      if (label === q) { return 100; }
      if (label.indexOf(q) === 0) { return 80; }
      if (label.indexOf(q) > -1) { return 60; }
      if ((item.keywords || '').toLowerCase().indexOf(q) > -1) { return 40; }
      if ((item.desc || '').toLowerCase().indexOf(q) > -1) { return 20; }
      return 0;
    }

    function compute(q) {
      var items = getItems();
      q = q.trim().toLowerCase();
      if (!q) { return items.slice(0, 6); }
      return items
        .map(function (it) { return { it: it, s: score(it, q) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; })
        .map(function (x) { return x.it; })
        .slice(0, 8);
    }

    function render() {
      shown = compute(input.value);
      sel = shown.length ? 0 : -1;
      if (!shown.length) {
        box.innerHTML = '<div class="search-empty">No matching section. To find a property or design, use the search box on the Property Inventory or Advertisement History screen.</div>';
      } else {
        box.innerHTML = shown.map(function (it, i) {
          return '<button type="button" class="search-item' + (i === sel ? ' is-selected' : '') + '" role="option" id="sr-' + i + '" data-i="' + i + '" aria-selected="' + (i === sel) + '">' +
            '<span class="si-icon">' + DHA.icon(it.icon, 18) + '</span>' +
            '<span><span class="si-label">' + DHA.esc(it.label) + '</span><span class="si-desc" style="display:block">' + DHA.esc(it.desc) + '</span></span></button>';
        }).join('');
      }
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-activedescendant', sel > -1 ? 'sr-' + sel : '');
    }

    function highlight() {
      DHA.$$('.search-item', box).forEach(function (el, i) {
        var on = i === sel;
        el.classList.toggle('is-selected', on);
        el.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on) { el.scrollIntoView({ block: 'nearest' }); }
      });
      input.setAttribute('aria-activedescendant', sel > -1 ? 'sr-' + sel : '');
    }

    function close() {
      box.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-activedescendant', '');
    }
    DHA.closeSearch = close;

    function pick(i) {
      var it = shown[i];
      if (!it) { return; }
      close();
      input.value = '';
      input.blur();
      onPick(it);
    }

    input.addEventListener('focus', render);
    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (box.hidden) { render(); } else if (shown.length) { sel = (sel + 1) % shown.length; highlight(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) { sel = (sel - 1 + shown.length) % shown.length; highlight(); } }
      else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
      else if (e.key === 'Escape') { close(); input.blur(); }
    });
    box.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep input focused
    box.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('.search-item') : null;
      if (el) { pick(parseInt(el.getAttribute('data-i'), 10)); }
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.search-wrap')) { close(); }
    });

    // Ctrl/Cmd+K or "/" focuses search
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); }
      else if (e.key === '/' && !typing) { e.preventDefault(); input.focus(); }
    });
  };
})();
