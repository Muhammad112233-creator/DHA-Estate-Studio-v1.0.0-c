/* ==========================================================================
   DHA Estate Studio - app.js
   Application shell: route table, hash router, sidebar (desktop collapse and
   mobile drawer), theme toggle, connectivity status and start-up.
   Plain scripts (no ES modules) so Stage 1 also opens straight from disk.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  var $ = DHA.$, $$ = DHA.$$;

  /* ---------------- Route table ---------------- */
  var ROUTES = [
    { id: 'dashboard', group: 'Workspace', label: 'Dashboard', icon: 'layout-dashboard', stage: 1, live: true,
      desc: 'Overview of your properties and recent advertisements.', keywords: 'home overview stats' },
    { id: 'create', group: 'Workspace', label: 'Create Advertisement', icon: 'square-plus', stage: 2, live: true,
      desc: 'Enter property details and see the listing take shape.', keywords: 'new generate property form ad rent sale price' },
    { id: 'generate', group: 'Workspace', label: 'Generate Advertisement', icon: 'sparkles', stage: 9, live: true,
      desc: 'Three different designs for one property.', keywords: 'generate variations luxury modern minimal designs preview select regenerate duplicate' },
    { id: 'inventory', group: 'Workspace', label: 'Property Inventory', icon: 'building-2', stage: 3, live: true,
      desc: 'Your saved properties.', keywords: 'properties listings houses plots saved edit delete' },

    { id: 'maps', group: 'Libraries', label: 'DHA Maps Library', icon: 'map', stage: 4, live: true,
      desc: 'Upload your DHA maps, crop each block once and reuse it forever.', keywords: 'phase block crop pdf png region upload',
      features: ['Upload PDF, PNG, JPG and WEBP maps', 'Organise by DHA Phase 1 to 9 and other extensions',
        'Zoom, pan and crop a block by hand (Stage 5)', 'Automatic retrieval of the saved region for a phase and block',
        'Location marker on the cropped map', 'Replace or correct a region at any time'] },
    { id: 'images', group: 'Libraries', label: 'Image Library', icon: 'images', stage: 6, live: true,
      desc: 'Property photographs with non-destructive editing.', keywords: 'photos pictures upload crop brightness',
      features: ['Upload many images at once', 'Crop, rotate, zoom, brightness, contrast, saturation and blur',
        'Originals are never modified; edits are kept separately', 'Compression for large photos',
        'Save frequently used images'] },
    { id: 'templates', group: 'Libraries', label: 'Advertisement Templates', icon: 'layout-template', stage: 7, live: true,
      desc: 'Twelve premium design styles and the layout engine behind them.', keywords: 'styles themes layouts gold luxury',
      features: ['Luxury Gold, Black and Gold, Modern White and Blue and more', 'Layouts chosen from the property type',
        'Plots emphasise the map; apartments emphasise interiors', 'Typography and price highlighting built in'] },

    { id: 'editor', group: 'Studio', label: 'Design Editor', icon: 'pen-tool', stage: 10, live: true,
      desc: 'Change a chosen design by hand before you export it.', keywords: 'canvas layers text logo shapes undo redo zoom edit' },
    { id: 'history', group: 'Studio', label: 'Advertisement History', icon: 'history', stage: 12, live: true,
      desc: 'Every advertisement you have chosen, ready to reopen.', keywords: 'past previous generated export again preview duplicate delete regenerate saved designs' },

    { id: 'brand', group: 'System', label: 'Brand Settings', icon: 'palette', stage: 13, live: true,
      desc: 'Your estate name, logo, colours and contact details.', keywords: 'logo colors fonts dealer phone whatsapp identity',
      features: ['Estate name, logo and dealer details', 'Primary and secondary brand colours',
        'Phone and WhatsApp numbers', 'Applied automatically to every new design'] },
    { id: 'backup', group: 'System', label: 'Backup & Restore', icon: 'archive', stage: 13, live: true,
      desc: 'Keep your data safe with versioned local backups.', keywords: 'export import restore data safety',
      features: ['Export a complete backup file', 'Validate and restore a backup', 'Clear local data, with a warning first'] },
    { id: 'settings', group: 'System', label: 'Application Settings', icon: 'settings', stage: 1, live: true,
      desc: 'Theme and workspace preferences.', keywords: 'theme dark light sidebar preferences' }
  ];
  DHA.routes = ROUTES;

  var els = {};
  var renderToken = 0;
  var drawerMq = window.matchMedia('(max-width: 1024px)');

  function routeById(id) {
    for (var i = 0; i < ROUTES.length; i++) { if (ROUTES[i].id === id) { return ROUTES[i]; } }
    return null;
  }
  function hashParts() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var q = h.indexOf('?');
    return { id: q > -1 ? h.slice(0, q) : h, query: q > -1 ? h.slice(q + 1) : '' };
  }
  function currentId() {
    var id = hashParts().id;
    return routeById(id) ? id : 'dashboard';
  }
  /* Query parameters of the current route, e.g. #/create?id=abc */
  DHA.params = function () {
    try { return new URLSearchParams(hashParts().query); }
    catch (e) { return { get: function () { return null; } }; }
  };
  DHA.navigate = function (id, params) {
    if (!routeById(id)) { return; }
    var q = '';
    if (params) {
      var parts = [];
      Object.keys(params).forEach(function (k) { if (params[k] != null) { parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k])); } });
      q = parts.length ? '?' + parts.join('&') : '';
    }
    var target = '#/' + id + q;
    if (location.hash === target) { render(); } else { location.hash = target; }
  };

  /* ---------------- Sidebar ---------------- */
  function buildNav() {
    var html = '';
    var group = '';
    ROUTES.forEach(function (r) {
      if (r.group !== group) { group = r.group; html += '<div class="nav-label">' + DHA.esc(group) + '</div>'; }
      html += '<a class="nav-link" href="#/' + r.id + '" data-route="' + r.id + '" data-tip="' + DHA.esc(r.label) + '" aria-label="' + DHA.esc(r.label) + '">' +
        DHA.icon(r.icon, 20) + '<span class="nav-text">' + DHA.esc(r.label) + '</span>' +
        (r.live ? '' : '<span class="nav-stage" title="Arrives in Stage ' + r.stage + '">S' + r.stage + '</span>') + '</a>';
    });
    els.nav.innerHTML = html;
  }

  function markActive(id) {
    $$('.nav-link', els.nav).forEach(function (a) {
      var on = a.getAttribute('data-route') === id;
      a.classList.toggle('is-active', on);
      if (on) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); }
    });
  }

  function applyBrand() {
    var b = DHA.brand.get();
    var mark = $('#brandMark');
    if (b.logo && /^data:image\//.test(b.logo)) {
      mark.innerHTML = '<img alt="" src="' + DHA.esc(b.logo) + '">';
    } else {
      var initials = b.estateName.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
      mark.textContent = initials || 'D';
    }
    $('#brandName').textContent = b.estateName;
    var name = b.dealerName || 'Dealer';
    $('#userName').textContent = name;
    $('#userAvatar').textContent = name.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || 'D';
  }

  DHA.applyBrand = applyBrand;

  /* Desktop collapse */
  DHA.setSidebarCollapsed = function (on) {
    els.app.classList.toggle('is-collapsed', !!on);
    DHA.settings.set('sidebarCollapsed', !!on);
    els.collapseBtn.setAttribute('aria-expanded', on ? 'false' : 'true');
    var t = $('.collapse-text', els.collapseBtn);
    if (t) { t.textContent = on ? 'Expand sidebar' : 'Collapse sidebar'; }
    var box = $('#setCollapse');
    if (box) { box.checked = !!on; }
  };

  /* Mobile drawer */
  var scrim = null;
  function drawerOpen() { return els.app.classList.contains('nav-open'); }
  function setDrawer(open) {
    var mobile = drawerMq.matches;
    if (!mobile) { open = false; }
    els.app.classList.toggle('nav-open', open);
    els.menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    // Keep the off-screen drawer out of the tab order
    els.sidebar.inert = mobile && !open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (open && !scrim) {
      scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.addEventListener('click', function () { setDrawer(false); });
      document.body.appendChild(scrim);
    } else if (!open && scrim) {
      scrim.parentNode.removeChild(scrim);
      scrim = null;
    }
    if (open) {
      var first = $('.nav-link.is-active', els.nav) || $('.nav-link', els.nav);
      if (first) { first.focus(); }
    }
  }

  /* ---------------- Theme button ---------------- */
  function syncThemeButton() {
    var dark = DHA.theme.effective() === 'dark';
    els.themeBtn.innerHTML = DHA.icon(dark ? 'sun' : 'moon', 20);
    els.themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    els.themeBtn.setAttribute('title', dark ? 'Switch to light mode' : 'Switch to dark mode');
    // Keep the settings radios in step when the theme changes elsewhere
    var m = DHA.theme.mode();
    var r = $('input[name="theme"][value="' + m + '"]');
    if (r) { r.checked = true; }
  }

  /* ---------------- Connectivity ---------------- */
  function syncNet(announce) {
    var online = navigator.onLine !== false;
    els.net.classList.toggle('is-offline', !online);
    $('.net-text', els.net).textContent = online ? 'Online' : 'Offline mode';
    if (announce) {
      if (online) { DHA.toast('Back online', 'Connection restored.'); }
      else { DHA.toast('You are offline', 'The studio does not need a connection to work.'); }
    }
  }

  /* ---------------- Router ---------------- */
  function render() {
    var id = currentId();
    var route = routeById(id);
    var my = ++renderToken;

    markActive(id);
    $('#pageTitle').textContent = route.label;
    document.title = route.label + ' | ' + DHA.brand.get().estateName;
    DHA.closeNotifications && DHA.closeNotifications();
    DHA.closeSearch && DHA.closeSearch();
    if (drawerOpen()) { setDrawer(false); }

    var view = document.createElement('div');
    view.className = 'view';
    view.setAttribute('data-view', id);
    els.content.innerHTML = '';
    els.content.appendChild(view);

    var fn = DHA.views[id] || DHA.views.planned;
    var result;
    try { result = fn(view, route); }
    catch (err) { result = Promise.reject(err); }

    Promise.resolve(result).then(function () {
      if (my !== renderToken) { return; }
      var h = $('#viewTitle', view) || $('#heroTitle', view);
      window.scrollTo(0, 0);
      if (h && !isInitial) { h.focus({ preventScroll: true }); }
      isInitial = false;
    }).catch(function (err) {
      if (my !== renderToken) { return; }
      if (window.console) { console.error('[DHA] View failed:', err); }
      view.innerHTML = '<div class="card card-pad"><h1 class="card-title">This page could not be shown</h1>' +
        '<p class="muted" style="margin-top:6px">Something went wrong while loading ' + DHA.esc(route.label) + '. Try again, or return to the dashboard.</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" data-go="dashboard">Back to dashboard</button></div>';
    });
  }
  var isInitial = true;

  /* ---------------- Start-up ---------------- */
  function init() {
    els.app = $('#app');
    els.sidebar = $('#sidebar');
    els.nav = $('#nav');
    els.content = $('#content');
    els.menuBtn = $('#menuBtn');
    els.themeBtn = $('#themeBtn');
    els.collapseBtn = $('#collapseBtn');
    els.net = $('#netStatus');

    DHA.hydrateIcons(document);
    buildNav();
    applyBrand();

    // Theme
    DHA.theme.onChange = syncThemeButton;
    DHA.theme.apply();
    els.themeBtn.addEventListener('click', function () { DHA.theme.toggle(); });

    // Sidebar
    DHA.setSidebarCollapsed(!!DHA.settings.get('sidebarCollapsed', false));
    els.collapseBtn.addEventListener('click', function () { DHA.setSidebarCollapsed(!els.app.classList.contains('is-collapsed')); });
    els.menuBtn.addEventListener('click', function () { setDrawer(!drawerOpen()); });
    var onMq = function () { setDrawer(false); };
    if (drawerMq.addEventListener) { drawerMq.addEventListener('change', onMq); } else if (drawerMq.addListener) { drawerMq.addListener(onMq); }
    setDrawer(false);

    // Shared click delegation for [data-go] buttons inside views
    document.addEventListener('click', function (e) {
      var go = e.target.closest ? e.target.closest('[data-go]') : null;
      if (go) { e.preventDefault(); DHA.navigate(go.getAttribute('data-go')); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') { return; }
      if (drawerOpen()) { setDrawer(false); els.menuBtn.focus(); }
      DHA.closeNotifications && DHA.closeNotifications();
    });

    // Search, notifications, connectivity
    DHA.initSearch(function () { return ROUTES; }, function (item) { DHA.navigate(item.id); });
    DHA.initNotifications();
    window.addEventListener('online', function () { syncNet(true); });
    window.addEventListener('offline', function () { syncNet(true); });
    syncNet(false);

    // Storage health: open the database now so a problem is reported once, early and clearly
    DHA.db.onVersionChange = function () {
      DHA.toast('Studio updated in another tab', 'Reload this page to keep working.', 'error');
    };
    DHA.db.onBlocked = function () { DHA.toast('Update waiting', DHA.dbMessages.blocked, 'error'); };
    DHA.db.open().catch(function (err) {
      var msg = (err && err.userMessage) || DHA.dbMessages.unknown;
      DHA.notifications.add({ title: 'Saved data is unavailable', message: msg, icon: 'circle-alert' });
      DHA.toast('Saved data is unavailable', msg, 'error');
    });

    window.addEventListener('hashchange', render);
    render();
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
  else { init(); }
})();
