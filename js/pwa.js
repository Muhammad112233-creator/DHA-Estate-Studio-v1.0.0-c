/* ==========================================================================
   DHA Estate Studio - pwa.js  (Stage 14)
   Offline use and installation: registers service-worker.js, reports whether
   the offline copy is ready, offers updates (never forces them), offers the
   browser's "install app" prompt and draws the card in Application settings.

   Honest limits: service workers need http://localhost, http://127.0.0.1 or
   HTTPS. Opened straight from disk (file://) the studio still runs, but it
   cannot cache itself for offline use and cannot be installed.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  var SW_FILE = 'service-worker.js';
  var DEV_KEY = 'pwaDev';          // device-only switch (kept out of backups)
  var SHOWN_KEY = 'pwaReadyShown'; // device-only note: ready message shown once

  var S = {
    supported: false,
    reason: '',              // why it is not supported, in plain words
    phase: 'idle',           // idle | registering | installing | ready | error
    reg: null,
    controlled: false,       // this page is controlled by the worker
    waiting: false,          // a newer version is waiting
    info: null,              // {version, mode, files, savedAt} of the active worker
    size: null,              // bytes in the cache (measured on demand)
    installEvent: null,
    standalone: false,
    lastCheck: 0,
    error: ''
  };
  var listeners = [];
  var reloading = false;
  var wantReload = false;

  function emit() {
    document.dispatchEvent(new CustomEvent('dha:pwa', { detail: DHA.pwa.state() }));
    listeners.slice().forEach(function (fn) { try { fn(DHA.pwa.state()); } catch (e) { /* keep going */ } });
    syncChrome();
  }

  function unsupportedReason() {
    if (location.protocol === 'file:') {
      return 'This page was opened straight from a file (file://). Browsers do not allow offline caching or installation there. ' +
        'Open the folder in VS Code and use Live Server (or any local server) so the address starts with http://127.0.0.1 or http://localhost.';
    }
    if (!window.isSecureContext) {
      return 'This address is not a secure context, so the browser blocks service workers. Use http://localhost, http://127.0.0.1 or an https:// address.';
    }
    if (!('serviceWorker' in navigator)) {
      return 'This browser does not provide service workers (some private windows and old browsers do not). Offline caching is unavailable here.';
    }
    if (!('caches' in window)) {
      return 'This browser does not provide the Cache Storage needed for offline files.';
    }
    return '';
  }

  /* ---------------- Talking to the worker ---------------- */
  function askWorker(worker, type) {
    return new Promise(function (resolve) {
      if (!worker) { resolve(null); return; }
      var done = false;
      var ch = new MessageChannel();
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 3000);
      ch.port1.onmessage = function (ev) { if (!done) { done = true; clearTimeout(t); resolve(ev.data || null); } };
      try { worker.postMessage({ type: type }, [ch.port2]); } catch (e) { clearTimeout(t); resolve(null); }
    });
  }

  function refreshInfo() {
    var reg = S.reg;
    if (!reg || !reg.active) { return Promise.resolve(); }
    return askWorker(reg.active, 'GET_INFO').then(function (info) { S.info = info; S.waiting = !!reg.waiting; });
  }

  function cacheSize() {
    if (!window.caches || !S.info || !S.info.cache) { return Promise.resolve(null); }
    return caches.open(S.info.cache).then(function (c) {
      return c.keys().then(function (reqs) {
        return Promise.all(reqs.map(function (r) {
          return c.match(r).then(function (res) { return res ? res.clone().blob().then(function (b) { return b.size; }) : 0; });
        }));
      });
    }).then(function (sizes) {
      S.size = sizes.reduce(function (a, b) { return a + b; }, 0);
      return S.size;
    }).catch(function () { return null; });
  }

  /* ---------------- Registration and updates ---------------- */
  function scriptUrl() { return SW_FILE + (DHA.settings.get(DEV_KEY, false) ? '?mode=dev' : ''); }

  function watchInstalling(worker) {
    if (!worker) { return; }
    worker.addEventListener('statechange', function () {
      if (worker.state === 'installed') {
        if (navigator.serviceWorker.controller) { S.waiting = true; S.phase = 'ready'; refreshInfo().then(function () { emit(); announceUpdate(true); }); }
        else { S.phase = 'ready'; }
        emit();
      } else if (worker.state === 'activated') {
        S.controlled = !!navigator.serviceWorker.controller;
        S.phase = 'ready';
        refreshInfo().then(function () { emit(); firstReadyNote(); });
      } else if (worker.state === 'redundant') {
        // Installation failed (a file could not be downloaded) or it was replaced
        if (!(S.reg && (S.reg.active || S.reg.waiting))) {
          S.phase = 'error';
          S.error = 'The offline copy could not be prepared (a file did not download). The studio still works while the server is running. Try "Check for updates" again.';
        }
        emit();
      }
    });
  }

  function register() {
    S.phase = 'registering';
    emit();
    return navigator.serviceWorker.register(scriptUrl(), { scope: './', updateViaCache: 'none' }).then(function (reg) {
      S.reg = reg;
      S.controlled = !!navigator.serviceWorker.controller;
      if (reg.installing) { S.phase = 'installing'; watchInstalling(reg.installing); }
      else if (reg.active) { S.phase = 'ready'; }
      S.waiting = !!(reg.waiting && navigator.serviceWorker.controller);
      reg.addEventListener('updatefound', function () {
        watchInstalling(reg.installing);
      });
      return navigator.serviceWorker.ready;
    }).then(function () {
      return refreshInfo();
    }).then(function () {
      S.phase = 'ready';
      S.controlled = !!navigator.serviceWorker.controller;
      emit();
      if (S.waiting) { announceUpdate(); }
      firstReadyNote();
    }).catch(function (err) {
      S.phase = 'error';
      S.error = 'Offline caching could not be started: ' + ((err && err.message) || 'unknown problem') + '. The studio still works while the server is running.';
      emit();
    });
  }

  function announceUpdate(isNew) {
    if (isNew) {
      DHA.notifications && DHA.notifications.add({ title: 'Update ready', message: 'A newer version of the studio has been downloaded. Choose "Reload to update" when you are at a good stopping point.', icon: 'download' });
    }
    showBar();
  }

  function firstReadyNote() {
    if (!S.controlled && !(S.info && S.reg && S.reg.active)) { return; }
    if (DHA.settings.get(SHOWN_KEY, false)) { return; }
    DHA.settings.set(SHOWN_KEY, true);
    DHA.toast('Ready for offline use', 'The studio is saved on this device and will open without a connection.', 'success');
    DHA.notifications && DHA.notifications.add({ title: 'Ready for offline use', message: 'All studio files are saved in this browser. Your properties, maps and designs were already stored here.', icon: 'circle-check' });
  }

  /* ---------------- Public actions ---------------- */
  function checkForUpdates() {
    if (!S.reg) { return Promise.resolve('unavailable'); }
    S.lastCheck = Date.now();
    return S.reg.update().then(function () {
      return new Promise(function (resolve) { setTimeout(resolve, 600); });   // let an install begin
    }).then(function () {
      var reg = S.reg;
      function settle() {
        S.waiting = !!(reg.waiting && navigator.serviceWorker.controller);
        return refreshInfo().then(function () { emit(); return S.waiting ? 'update-ready' : 'current'; });
      }
      if (reg.installing) {
        return new Promise(function (resolve) {
          var w = reg.installing, to = setTimeout(function () { settle().then(resolve); }, 20000);
          w.addEventListener('statechange', function () {
            if (w.state === 'installed' || w.state === 'redundant' || w.state === 'activated') { clearTimeout(to); settle().then(resolve); }
          });
        });
      }
      return settle();
    }).catch(function () { return 'offline'; });
  }

  function applyUpdate() {
    var reg = S.reg;
    if (!reg || !reg.waiting) { return false; }
    wantReload = true;
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }

  function install() {
    var ev = S.installEvent;
    if (!ev) { return Promise.resolve('unavailable'); }
    S.installEvent = null;
    emit();
    ev.prompt();
    return ev.userChoice.then(function (c) { return c && c.outcome; });
  }

  /** Remove the offline copy and register again. User data is not touched. */
  function resetOfflineCopy() {
    var reg = S.reg;
    var steps = reg ? reg.unregister() : Promise.resolve();
    return steps.then(function () { return caches.keys(); }).then(function (names) {
      return Promise.all(names.filter(function (n) { return n.indexOf('dha-estate-studio-') === 0; }).map(function (n) { return caches.delete(n); }));
    }).then(function () {
      S.reg = null; S.info = null; S.size = null; S.waiting = false; S.controlled = false;
      DHA.settings.remove(SHOWN_KEY);
      return register();
    });
  }

  function setDevMode(on) {
    DHA.settings.set(DEV_KEY, !!on);
    if (!S.supported) { return Promise.resolve(); }
    return register();
  }

  /* ---------------- Page chrome: update bar and sidebar status ---------------- */
  var bar = null;
  function showBar() {
    if (bar || !S.waiting) { return; }
    var main = DHA.$('.main');
    var topbar = DHA.$('.topbar');
    if (!main || !topbar) { return; }
    bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Update available');
    bar.innerHTML = '<span class="update-ic" aria-hidden="true">' + DHA.icon('download', 18) + '</span>' +
      '<span class="update-text"><b>A new version is ready.</b> Your saved data is not affected.</span>' +
      '<span class="update-actions"><button type="button" class="btn btn-gold btn-sm" data-pwa="apply">Reload to update</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-pwa="later">Later</button></span>';
    topbar.insertAdjacentElement('afterend', bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-pwa]') : null;
      if (!b) { return; }
      if (b.getAttribute('data-pwa') === 'apply') { b.disabled = true; applyUpdate(); }
      else { hideBar(); }
    });
  }
  function hideBar() { if (bar && bar.parentNode) { bar.parentNode.removeChild(bar); } bar = null; }

  function syncChrome() {
    var net = DHA.$('#netStatus');
    if (net) {
      var online = navigator.onLine !== false;
      var ready = S.phase === 'ready' && S.controlled && S.info;
      var txt = DHA.$('.net-text', net);
      if (txt) { txt.textContent = online ? (ready ? 'Online · offline ready' : 'Online') : 'Offline mode'; }
      net.setAttribute('title', ready ? 'The studio is saved on this device and opens without a connection.' :
        (S.supported ? 'Preparing the offline copy…' : 'Offline copy is not available at this address.'));
    }
    if (!S.waiting) { hideBar(); }
  }

  /* ---------------- Settings card ---------------- */
  function when(ts) { return ts ? new Date(ts).toLocaleString() : ''; }

  function mountCard(root) {
    var host = DHA.$('#pwaCard', root);
    if (!host) { return; }
    var esc = DHA.esc;

    function statusBadge() {
      if (!S.supported) { return ['badge badge-warning', 'circle-alert', 'Not available here']; }
      if (S.phase === 'error') { return ['badge badge-warning', 'circle-alert', 'Could not prepare']; }
      if (S.phase === 'ready' && S.controlled && S.info) { return ['badge badge-success', 'circle-check', 'Ready for offline use']; }
      if (S.phase === 'ready' && S.info) { return ['badge badge-accent', 'info', 'Ready after reload']; }
      return ['badge badge-accent', 'info', 'Preparing…'];
    }

    function draw() {
      if (!host.isConnected) { return; }
      var b = statusBadge();
      var online = navigator.onLine !== false;
      var html = '<div class="setting-row"><div><h2 class="card-title" id="pwaTitle">Offline use and installation</h2>' +
        '<div class="card-sub">Open the studio with no internet, and add it to your computer like an app.</div></div>' +
        '<span class="' + b[0] + '" id="pwaBadge">' + DHA.icon(b[1], 14) + esc(b[2]) + '</span></div>';

      if (!S.supported) {
        html += '<p class="pwa-note" id="pwaReason">' + esc(S.reason) + '</p>';
      } else {
        var rows = [];
        if (S.info) {
          rows.push(['Saved version', 'v' + esc(S.info.version) + (S.info.mode === 'dev' ? ' (developer mode)' : '')]);
          rows.push(['Files saved', esc(S.info.files) + (S.size != null ? ' · ' + esc(DHA.formatBytes(S.size)) : '')]);
          if (S.info.savedAt) { rows.push(['Saved on', esc(when(S.info.savedAt))]); }
        }
        rows.push(['Running as', S.standalone ? 'Installed app window' : 'Browser tab']);
        html += '<dl class="pwa-facts">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>';
        if (S.phase === 'error') { html += '<p class="pwa-note is-warn" id="pwaError">' + esc(S.error) + '</p>'; }
        if (S.waiting) {
          html += '<p class="pwa-note" id="pwaWaiting"><b>A newer version is ready.</b> Reloading applies it. Your saved data is not affected.</p>';
        }
        html += '<div class="pwa-actions">';
        if (S.waiting) { html += '<button type="button" class="btn btn-gold btn-sm" id="pwaApply">Reload to update</button>'; }
        if (S.installEvent) { html += '<button type="button" class="btn btn-gold btn-sm" id="pwaInstall">' + DHA.icon('download', 16) + 'Install app</button>'; }
        html += '<button type="button" class="btn btn-outline btn-sm" id="pwaCheck"' + (online ? '' : ' disabled') + '>Check for updates</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="pwaReset"' + (online ? '' : ' disabled') + '>Rebuild offline copy</button></div>';
        html += '<p class="pwa-msg" id="pwaMsg" role="status"></p>';
        if (!S.installEvent && !S.standalone) {
          html += '<p class="pwa-note" id="pwaInstallHelp">No install button appears here? Chrome and Edge show one (or an install icon in the address bar) once the studio is ready. ' +
            'Firefox and Safari on a computer do not offer installation; the offline copy still works in a normal tab.</p>';
        }
        html += '<div class="setting-row pwa-dev"><div><h3 class="pwa-sub" id="pwaDevTitle">Developer mode</h3>' +
          '<div class="card-sub">Ask the server for the newest files first, and use the saved copy only when the server cannot be reached. Turn this on while you edit the code.</div></div>' +
          '<label class="switch"><input type="checkbox" id="pwaDev" aria-labelledby="pwaDevTitle"' + (DHA.settings.get(DEV_KEY, false) ? ' checked' : '') + '><span class="switch-track"></span></label></div>';
      }
      host.innerHTML = html;
      wire();
    }

    function say(text, ok) {
      var m = DHA.$('#pwaMsg', host);
      if (m) { m.textContent = text; m.className = 'pwa-msg' + (ok === false ? ' is-warn' : ''); }
    }

    function wire() {
      var apply = DHA.$('#pwaApply', host), inst = DHA.$('#pwaInstall', host), chk = DHA.$('#pwaCheck', host),
        rst = DHA.$('#pwaReset', host), dev = DHA.$('#pwaDev', host);
      if (apply) { apply.addEventListener('click', function () { apply.disabled = true; applyUpdate(); }); }
      if (inst) { inst.addEventListener('click', function () { install().then(function (o) { if (o === 'dismissed') { say('Installation was cancelled. You can start it again any time.'); } }); }); }
      if (chk) {
        chk.addEventListener('click', function () {
          chk.disabled = true; say('Checking…');
          checkForUpdates().then(function (r) {
            if (!host.isConnected) { return; }
            draw();
            say(r === 'update-ready' ? 'A newer version is ready.' : r === 'current' ? 'You have the newest version.' : 'The server could not be reached, so nothing was checked.', r !== 'offline');
          });
        });
      }
      if (rst) {
        rst.addEventListener('click', function () {
          DHA.confirm({
            title: 'Rebuild the offline copy?',
            message: 'The saved studio files are removed and downloaded again. Your properties, maps, photos, designs and settings are not touched. Do this only while the studio server is running: if the download fails, offline use stops working until you try again.',
            confirmText: 'Rebuild', cancelText: 'Cancel'
          }).then(function (yes) {
            if (!yes) { return; }
            rst.disabled = true; say('Rebuilding…');
            resetOfflineCopy().then(function () { return cacheSize(); }).then(function () {
              if (!host.isConnected) { return; }
              draw();
              say(S.phase === 'ready' ? 'The offline copy was rebuilt.' : 'The offline copy could not be rebuilt. Check that the server is running.', S.phase === 'ready');
            });
          });
        });
      }
      if (dev) {
        dev.addEventListener('change', function () {
          dev.disabled = true;
          setDevMode(dev.checked).then(function () {
            DHA.toast(dev.checked ? 'Developer mode on' : 'Developer mode off', 'A new copy is being prepared. Choose "Reload to update" when it appears.', 'info');
            if (host.isConnected) { draw(); }
          });
        });
      }
    }

    var sizing = false;
    // Everything this card registers is removed again once the person leaves Settings
    function release() {
      DHA.pwa.off(onState);
      window.removeEventListener('online', onState);
      window.removeEventListener('offline', onState);
      window.removeEventListener('hashchange', checkGone);
    }
    function checkGone() { setTimeout(function () { if (!host.isConnected) { release(); } }, 300); }
    function onState() {
      if (!host.isConnected) { release(); return; }
      draw();
      // The first measurement can be missed when this page opens before the offline copy is ready
      if (S.info && S.size == null && !sizing) { sizing = true; cacheSize().then(function () { sizing = false; if (host.isConnected) { draw(); } }); }
    }
    DHA.pwa.on(onState);
    draw();
    refreshInfo().then(cacheSize).then(function () { if (host.isConnected) { draw(); } });
    window.addEventListener('online', onState);
    window.addEventListener('offline', onState);
    window.addEventListener('hashchange', checkGone);
  }

  /* ---------------- Public object ---------------- */
  DHA.pwa = {
    state: function () {
      return {
        supported: S.supported, reason: S.reason, phase: S.phase, controlled: S.controlled, waiting: S.waiting,
        info: S.info, size: S.size, canInstall: !!S.installEvent, standalone: S.standalone, error: S.error,
        offlineReady: !!(S.supported && S.phase === 'ready' && S.controlled && S.info)
      };
    },
    on: function (fn) { listeners.push(fn); },
    off: function (fn) { listeners = listeners.filter(function (f) { return f !== fn; }); },
    checkForUpdates: checkForUpdates,
    applyUpdate: applyUpdate,
    install: install,
    reset: resetOfflineCopy,
    setDevMode: setDevMode,
    mountCard: mountCard,
    ready: null
  };

  /* ---------------- Start ---------------- */
  function standaloneNow() {
    return !!((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone);
  }

  function start() {
    S.standalone = standaloneNow();
    S.reason = unsupportedReason();
    S.supported = !S.reason;

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      S.installEvent = e;
      emit();
    });
    window.addEventListener('appinstalled', function () {
      S.installEvent = null; S.standalone = standaloneNow();
      DHA.toast('Studio installed', 'You can open it from your desktop or start menu.', 'success');
      emit();
    });
    window.addEventListener('online', syncChrome);
    window.addEventListener('offline', syncChrome);

    if (!S.supported) { emit(); DHA.pwa.ready = Promise.resolve(DHA.pwa.state()); return; }

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      S.controlled = !!navigator.serviceWorker.controller;
      if (wantReload && !reloading) { reloading = true; window.location.reload(); return; }
      refreshInfo().then(emit);
    });

    DHA.pwa.ready = register().then(function () { return DHA.pwa.state(); });

    // Look for a newer version when the person comes back to the tab (at most every 30 minutes)
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && S.reg && navigator.onLine !== false && Date.now() - S.lastCheck > 30 * 60 * 1000) { checkForUpdates(); }
    });
  }

  // Wait until the page has finished loading so caching never competes with the first screen
  if (document.readyState === 'complete') { setTimeout(start, 0); }
  else { window.addEventListener('load', function () { setTimeout(start, 0); }); }
})();
