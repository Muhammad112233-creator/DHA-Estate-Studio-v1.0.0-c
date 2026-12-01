/* ==========================================================================
   DHA Estate Studio - dashboard.js
   Dashboard view, the Application Settings view (theme + sidebar) and the
   "planned module" view used by sections that arrive in later stages.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var esc = function (s) { return DHA.esc(s); };

  function greeting() {
    var h = new Date().getHours();
    return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  function statCard(icon, tone, value, label) {
    return '<div class="stat ' + tone + '">' +
      '<div class="stat-ic">' + DHA.icon(icon, 20) + '</div>' +
      '<div class="stat-val">' + esc(value) + '</div>' +
      '<div class="stat-label">' + esc(label) + '</div></div>';
  }

  /* ---------------- Dashboard ---------------- */
  DHA.views.dashboard = function (root) {
    return DHA.stats.get().then(function (s) {
      var brand = DHA.brand.get();
      var who = brand.dealerName ? ', ' + esc(brand.dealerName) : '';
      var today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

      var steps = [
        ['Enter property details', 'Rent or sale, size, price, contact'],
        ['Upload property photos', 'Stored on this device only'],
        ['Pick DHA phase and block', 'Your saved map region is attached'],
        ['Choose a design style', 'Twelve premium directions'],
        ['Generate three variations', 'Preview, edit, export PNG / JPG / PDF']
      ].map(function (st, i) {
        return '<div class="flow-step"><span class="flow-num">' + (i + 1) + '</span><div><b>' + st[0] + '</b><span>' + st[1] + '</span></div></div>';
      }).join('');

      var T = DHA.templates;
      var recent = s.recent && s.recent.length
        ? '<ul class="recent-list">' + s.recent.map(function (a) {
          var st = T.style(a.styleId), f = T.format(a.formatId);
          return '<li><a class="recent-item" href="#/history?property=' + encodeURIComponent(a.propertyId) + '" data-recent="' + esc(a.id) + '"><span class="recent-thumb" aria-hidden="true"></span>' +
            '<span class="recent-text"><b>' + esc(a.title || 'Advertisement') + '</b><span>' + esc((a.variationName || '') + (st ? ' · ' + st.name : '') + ' · ' + f.label) + (a.edited ? ' · edited' : '') + '</span>' +
            '<span>' + esc(DHA.timeAgo(a.updatedAt)) + '</span></span></a></li>';
        }).join('') + '</ul><div class="recent-more"><button type="button" class="btn btn-outline btn-sm" data-go="history">' + DHA.icon('history', 16) + 'Open advertisement history</button></div>'
        : '<div class="empty"><div class="empty-ic">' + DHA.icon('file-image', 26) + '</div>' +
        '<h3>No advertisements yet</h3>' +
        '<p>Designs you choose, edit or export will appear here so you can reopen, edit and export them again.</p>' +
        '<button type="button" class="btn btn-outline btn-sm" data-go="create">' + DHA.icon('square-plus', 16) + 'Create advertisement</button></div>';

      var banner = s.error
        ? '<div class="banner" role="alert">' + DHA.icon('circle-alert', 20) + '<div><b>Your saved data cannot be reached</b>' + esc(s.error) +
          '<div class="banner-actions"><button type="button" class="btn btn-outline btn-sm" data-go="settings">Open storage settings</button></div></div></div>'
        : '';

      root.innerHTML = banner +
        '<section class="hero" aria-labelledby="heroTitle">' +
          '<div><div class="eyebrow">' + esc(greeting()) + who + ' &middot; ' + esc(today) + '</div>' +
          '<h1 id="heroTitle" tabindex="-1">Turn a few details into listings that sell <em>DHA Lahore</em></h1>' +
          '<p>Enter the property, add photos, pick the block and let the studio compose three professional advertisements, ready for WhatsApp and Facebook.</p>' +
          '<div class="hero-cta">' +
            '<button type="button" class="btn btn-gold" data-go="create">' + DHA.icon('wand-sparkles', 18) + 'Create advertisement</button>' +
            '<button type="button" class="btn btn-outline" data-go="maps">' + DHA.icon('map', 18) + 'Open DHA maps</button>' +
          '</div></div>' +
          '<div class="flow" aria-label="Advertisement workflow">' + steps + '</div>' +
        '</section>' +

        '<div class="section-title"><h2>Overview</h2><span>Live from this device</span></div>' +
        '<div class="stats">' +
          statCard('building-2', '', s.total, 'Total properties') +
          statCard('circle-check', 't-success', s.available, 'Available') +
          statCard('key-round', 't-accent', s.rent, 'Available for rent') +
          statCard('tag', 't-warning', s.sale, 'Available for sale') +
          statCard('sparkles', '', s.ads, 'Advertisements generated') +
        '</div>' +

        '<div class="dash-grid">' +
          '<section class="card card-pad" aria-labelledby="recentTitle">' +
            '<div class="card-head"><div><h2 class="card-title" id="recentTitle">Recently created advertisements</h2>' +
            '<div class="card-sub">Your latest designs, newest first</div></div></div>' + recent +
          '</section>' +
          '<section class="card card-pad" aria-labelledby="quickTitle">' +
            '<div class="card-head"><div><h2 class="card-title" id="quickTitle">Quick actions</h2>' +
            '<div class="card-sub">Jump straight into a task</div></div></div>' +
            '<div class="quick">' +
              quick('square-plus', 'New advertisement', 'Start from property details', 'create') +
              quick('building-2', 'Property inventory', 'Browse and manage listings', 'inventory') +
              quick('map', 'DHA maps', 'Upload and crop block maps', 'maps') +
              quick('images', 'Image library', 'Organise property photos', 'images') +
            '</div>' +
          '</section>' +
        '</div>' +

        '<div class="principles">' +
          principle('shield-check', 'No server, no account', 'Everything runs in your browser. Nothing is sent anywhere.') +
          principle('database', 'Your data stays with you', 'Properties, photos and maps will be stored on this device, with full backup and restore.') +
          principle('tag', 'Free, with no watermarks', 'No subscription, no API keys and no branding on your exports.') +
        '</div>';

      /* small pictures of the latest designs, drawn one at a time after the page is up */
      if (s.recent && s.recent.length && DHA.history) {
        s.recent.forEach(function (a) {
          var holder = DHA.$('[data-recent="' + a.id + '"] .recent-thumb', root);
          if (holder) { DHA.history.thumb(a, holder, a.formatId === 'landscape' ? 160 : 96); }
        });
      }
    });
  };

  function quick(icon, title, desc, go) {
    return '<button type="button" class="quick-tile" data-go="' + go + '"><span class="qt-ic">' + DHA.icon(icon, 18) + '</span><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></button>';
  }
  function principle(icon, title, desc) {
    return '<div class="principle"><span class="p-ic">' + DHA.icon(icon, 20) + '</span><div><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></div></div>';
  }

  /* ---------------- Planned module view ---------------- */
  DHA.views.planned = function (root, route) {
    var feats = (route.features || []).map(function (f) {
      return '<li>' + DHA.icon('circle-check', 16) + '<span>' + esc(f) + '</span></li>';
    }).join('');
    root.innerHTML =
      '<div class="card card-pad planned">' +
        '<div class="planned-head"><div class="planned-ic">' + DHA.icon(route.icon, 28) + '</div><div>' +
          '<span class="badge badge-gold">Planned for Stage ' + esc(route.stage) + '</span>' +
          '<h1 id="viewTitle" tabindex="-1">' + esc(route.label) + '</h1>' +
          '<p class="planned-lead">' + esc(route.desc) + '</p></div></div>' +
        (feats ? '<h2 class="eyebrow" style="margin-top:28px">What this section will include</h2><ul class="feature-list">' + feats + '</ul>' : '') +
        '<div style="margin-top:28px;display:flex;gap:12px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-gold" data-go="dashboard">' + DHA.icon('layout-dashboard', 18) + 'Back to dashboard</button>' +
        '</div>' +
      '</div>';
  };

  /* ---------------- Storage card: real usage, counts and persistence ---------------- */
  var STORE_LABELS = [['properties', 'Properties'], ['images', 'Images'], ['maps', 'Maps'], ['regions', 'Map regions'], ['ads', 'Advertisements']];

  function fillStorageCard(root) {
    var sub = DHA.$('#storeSub', root);
    var meter = DHA.$('#storeMeter', root);
    var bar = DHA.$('#storeBar', root);
    var counts = DHA.$('#dataCounts', root);
    var note = DHA.$('#persistNote', root);
    var btn = DHA.$('#btnPersist', root);

    Promise.all(STORE_LABELS.map(function (s) { return DHA.db.count(s[0]); })).then(function (nums) {
      counts.innerHTML = STORE_LABELS.map(function (s, i) {
        return '<div class="data-count"><b>' + nums[i] + '</b><small>' + esc(s[1]) + '</small></div>';
      }).join('');
      return DHA.storage.estimate();
    }).then(function (est) {
      if (est && est.quota) {
        var pct = Math.min(100, (est.usage / est.quota) * 100);
        sub.textContent = 'Using ' + DHA.formatBytes(est.usage) + ' of about ' + DHA.formatBytes(est.quota) + ' your browser allows for this site.';
        meter.hidden = false;
        meter.classList.toggle('is-high', pct > 80);
        bar.style.width = Math.max(pct, 0.5) + '%';
      } else {
        sub.textContent = 'Your browser does not report storage usage.';
      }
      return DHA.storage.isPersisted();
    }).then(function (persisted) {
      if (persisted === null) { note.textContent = 'This browser cannot guarantee that stored data is kept.'; return; }
      if (persisted) { note.textContent = 'Protected: your browser has agreed not to clear this data when space runs low.'; return; }
      note.textContent = 'Not protected yet. Browsers may clear site data when disk space is very low, and always if you clear browsing data. Make a backup regularly (Backup and Restore) and keep the file somewhere safe.';
      btn.hidden = false;
      btn.addEventListener('click', function () {
        btn.disabled = true;
        DHA.storage.persist().then(function (ok) {
          if (ok) { note.textContent = 'Protected: your browser has agreed not to clear this data when space runs low.'; btn.hidden = true; DHA.toast('Storage protected', '', 'success'); }
          else { btn.disabled = false; DHA.toast('The browser declined', 'Chrome decides this itself, often based on how much you use the site. You can try again later.'); }
        });
      });
    }).catch(function (err) {
      sub.textContent = (err && err.userMessage) || DHA.dbMessages.unknown;
      counts.innerHTML = '';
    });
  }

  /* ---------------- Application Settings ---------------- */
  DHA.views.settings = function (root) {
    var mode = DHA.theme.mode();
    var collapsed = !!DHA.settings.get('sidebarCollapsed', false);

    function seg(value, label, icon) {
      return '<label class="seg-item"><input type="radio" name="theme" value="' + value + '"' + (mode === value ? ' checked' : '') + '>' +
        '<span>' + DHA.icon(icon, 16) + esc(label) + '</span></label>';
    }

    root.innerHTML =
      '<div class="settings">' +
        '<h1 class="display" id="viewTitle" tabindex="-1" style="font-size:30px;margin-bottom:6px">Application settings</h1>' +
        '<p class="muted" style="margin-bottom:24px">Preferences are saved on this device.</p>' +

        '<section class="card card-pad setting-block" aria-labelledby="themeTitle">' +
          '<div class="setting-row"><div><h2 class="card-title" id="themeTitle">Appearance</h2>' +
          '<div class="card-sub">Choose light, dark, or follow your device.</div></div>' +
          '<div class="seg" role="radiogroup" aria-labelledby="themeTitle">' + seg('light', 'Light', 'sun') + seg('dark', 'Dark', 'moon') + seg('system', 'System', 'settings') + '</div></div>' +
        '</section>' +

        '<section class="card card-pad setting-block collapse-setting" aria-labelledby="sideTitle">' +
          '<div class="setting-row"><div><h2 class="card-title" id="sideTitle">Compact sidebar</h2>' +
          '<div class="card-sub">Show icons only on desktop to give the workspace more room.</div></div>' +
          '<label class="switch"><input type="checkbox" id="setCollapse"' + (collapsed ? ' checked' : '') + ' aria-labelledby="sideTitle"><span class="switch-track"></span></label></div>' +
        '</section>' +

        '<section class="card card-pad setting-block" aria-labelledby="notifTitle">' +
          '<div class="setting-row"><div><h2 class="card-title" id="notifTitle">Notifications</h2>' +
          '<div class="card-sub">Clear the notification history shown in the bell menu.</div></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="setClearNotifs">Clear notifications</button></div>' +
        '</section>' +

        '<section class="card card-pad setting-block" aria-labelledby="storeTitle" id="storageCard">' +
          '<div class="setting-row"><div><h2 class="card-title" id="storeTitle">Data on this device</h2>' +
          '<div class="card-sub" id="storeSub">Checking storage\u2026</div></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btnPersist" hidden>Ask browser to keep my data</button></div>' +
          '<div class="meter" id="storeMeter" hidden><span id="storeBar" style="width:0"></span></div>' +
          '<div class="data-counts" id="dataCounts"></div>' +
          '<p class="card-sub" id="persistNote" style="margin-top:14px"></p>' +
        '</section>' +

        '<section class="card card-pad setting-block" aria-labelledby="pwaTitle" id="pwaCard"></section>' +

        '<section class="card card-pad setting-block" aria-labelledby="aboutTitle">' +
          '<div class="setting-row"><div><h2 class="card-title" id="aboutTitle">About</h2>' +
          '<div class="card-sub">DHA Estate Studio v' + esc(DHA.VERSION) + ' &middot; build stage ' + esc(DHA.STAGE) + ' of 15</div></div>' +
          '<span class="badge badge-success">' + DHA.icon('shield-check', 14) + 'No external requests</span></div>' +
        '</section>' +
      '</div>';

    DHA.$$('input[name="theme"]', root).forEach(function (r) {
      r.addEventListener('change', function () {
        if (r.checked) { DHA.theme.set(r.value); }
      });
    });
    DHA.$('#setCollapse', root).addEventListener('change', function (e) {
      DHA.setSidebarCollapsed(e.target.checked);
    });
    fillStorageCard(root);
    if (DHA.pwa) { DHA.pwa.mountCard(root); }
    DHA.$('#setClearNotifs', root).addEventListener('click', function () {
      DHA.notifications.clear();
      DHA.toast('Notifications cleared', '', 'success');
    });
  };
})();
