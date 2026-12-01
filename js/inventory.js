/* ==========================================================================
   DHA Estate Studio - inventory.js
   1. DHA.properties: the property repository on top of IndexedDB
   2. The Property Inventory view (Stage 3: list, edit, duplicate, status, delete.
      Stage 12: search, filters by phase / block / type / purpose / price / status,
      sorting, and the number of saved designs per property.)
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var STORE = 'properties';
  var P = function () { return DHA.property; };
  var esc = function (s) { return DHA.esc(s); };

  /* ---------------- Repository ---------------- */
  function appError(kind, message) {
    var e = new Error(message);
    e.name = 'DHADatabaseError';
    e.kind = kind;
    e.userMessage = message;
    return e;
  }

  /* The stored record keeps the full form data plus a few flat fields that
     lists, filters and the dashboard can read without re-parsing it. */
  function toRecord(rawIn, existing) {
    var p = P();
    var data = p.sanitizeRaw(rawIn);
    var s = p.summary(data);
    var now = Date.now();
    var search = [p.displayTitle(data), s.location.join(' '), s.landmark, data.dealerName, data.description,
      data.features, data.specialFeatures, data.notes].join(' ').toLowerCase();
    return {
      id: existing ? existing.id : DHA.db.makeId(),
      schema: p.SCHEMA,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
      status: s.record.status,
      purpose: s.record.purpose,
      type: s.record.type,
      phase: s.record.phase,
      block: s.record.block,
      amount: s.price ? s.price.amount : null,
      title: p.displayTitle(data),
      location: s.location.join(' · '),
      searchText: search,
      data: data
    };
  }

  var properties = {
    /* Saves a new property, or updates one when `id` is given. */
    save: function (raw, id) {
      var v = P().validate(raw);
      if (!v.ok) { return Promise.reject(appError('invalid', 'Choose the purpose and type, and fix any highlighted fields, before saving.')); }
      if (!id) {
        var rec = toRecord(raw, null);
        return DHA.db.add(STORE, rec).then(function () { return rec; });
      }
      return DHA.db.get(STORE, id).then(function (existing) {
        if (!existing) { throw appError('notfound', 'This property was deleted in another tab, so it cannot be updated. Use Clear form and save it again as a new property.'); }
        var rec2 = toRecord(raw, existing);
        return DHA.db.put(STORE, rec2).then(function () { return rec2; });
      });
    },
    get: function (id) { return DHA.db.get(STORE, id).then(function (r) { return r || null; }); },
    list: function () {
      return DHA.db.getAll(STORE).then(function (all) {
        return all.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
      });
    },
    remove: function (id) { return DHA.db.remove(STORE, id); },
    duplicate: function (id) {
      return DHA.db.get(STORE, id).then(function (existing) {
        if (!existing) { throw appError('notfound', 'That property no longer exists.'); }
        var data = P().sanitizeRaw(existing.data);
        data.status = 'available';
        var rec = toRecord(data, null);
        return DHA.db.add(STORE, rec).then(function () { return rec; });
      });
    },
    setStatus: function (id, status) {
      if (!P().STATUSES.some(function (s) { return s.id === status; })) { return Promise.reject(appError('invalid', 'Unknown status.')); }
      return DHA.db.get(STORE, id).then(function (existing) {
        if (!existing) { throw appError('notfound', 'That property no longer exists.'); }
        var data = P().sanitizeRaw(existing.data);
        data.status = status;
        var rec = toRecord(data, existing);
        return DHA.db.put(STORE, rec).then(function () { return rec; });
      });
    },
    count: function () { return DHA.db.count(STORE); }
  };
  DHA.properties = properties;

  /* ---------------- Dashboard numbers ---------------- */
  DHA.stats = {
    get: function () {
      var empty = { total: 0, available: 0, rent: 0, sale: 0, ads: 0, recent: [], error: null };
      return Promise.all([properties.list(), DHA.ads.list()]).then(function (res) {
        var list = res[0];
        var out = { total: list.length, available: 0, rent: 0, sale: 0, ads: res[1].length, recent: res[1].slice(0, 4), error: null };
        list.forEach(function (r) {
          if (r.status === 'available') {
            out.available++;
            if (r.purpose === 'rent') { out.rent++; }
            if (r.purpose === 'sale') { out.sale++; }
          }
        });
        return out;
      }).catch(function (err) {
        empty.error = err && err.userMessage ? err.userMessage : DHA.dbMessages.unknown;
        return empty;
      });
    }
  };

  /* ---------------- Inventory view ---------------- */
  function priceText(r) {
    if (!r.amount) { return ''; }
    return DHA.property.formatPKR(r.amount) + (r.purpose === 'rent' ? ' / month' : '');
  }

  function statusSelect(r) {
    var opts = DHA.property.STATUSES.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === r.status ? ' selected' : '') + '>' + esc(s.label) + '</option>';
    }).join('');
    return '<label class="sr-only" for="st-' + esc(r.id) + '">Status of ' + esc(r.title) + '</label>' +
      '<select class="input status-select st-' + esc(r.status) + '" id="st-' + esc(r.id) + '" data-act="status" data-id="' + esc(r.id) + '">' + opts + '</select>';
  }

  var rowCounts = {};
  function adsCell(r) {
    var n = rowCounts[r.id] || 0;
    return n ? '<a class="inv-ads" href="#/history?property=' + encodeURIComponent(r.id) + '">' + DHA.icon('history', 13) + n + (n === 1 ? ' design' : ' designs') + '</a>' : '<span class="inv-ads is-none">No designs yet</span>';
  }

  function row(r) {
    var type = DHA.property.typeInfo(r.type);
    var purpose = DHA.property.purposeInfo(r.purpose);
    var price = priceText(r);
    return '<li class="card inv-row" data-id="' + esc(r.id) + '">' +
      '<div class="inv-main">' +
        '<div class="lp-chips">' + (purpose ? '<span class="badge badge-gold">' + esc(purpose.label) + '</span>' : '') +
        (type ? '<span class="badge">' + esc(type.label) + '</span>' : '') + '</div>' +
        '<h2 class="inv-title">' + esc(r.title) + '</h2>' +
        (r.location ? '<div class="inv-loc">' + DHA.icon('map-pin', 14) + '<span>' + esc(r.location) + '</span></div>' : '') +
        '<div class="inv-meta">Updated ' + esc(DHA.timeAgo(r.updatedAt)) + ' · ' + adsCell(r) + '</div>' +
      '</div>' +
      '<div class="inv-price">' + (price ? '<small>' + (r.purpose === 'rent' ? 'Rent' : 'Demand') + '</small><strong>' + esc(price) + '</strong>' : '<span class="muted">No price</span>') + '</div>' +
      '<div class="inv-status">' + statusSelect(r) + '</div>' +
      '<div class="inv-actions">' +
        '<button type="button" class="btn btn-gold btn-sm" data-act="gen" data-id="' + esc(r.id) + '">' + DHA.icon('sparkles', 14) + 'Generate</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="edit" data-id="' + esc(r.id) + '">Edit</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="dup" data-id="' + esc(r.id) + '">' + DHA.icon('copy', 14) + 'Duplicate</button>' +
        '<button type="button" class="btn btn-ghost btn-sm danger-text" data-act="del" data-id="' + esc(r.id) + '" aria-label="Delete ' + esc(r.title) + '">' + DHA.icon('x', 14) + 'Delete</button>' +
      '</div></li>';
  }

  DHA.views.inventory = function (root) {
    var LC = DHA.listsCore;
    var F = { q: '', phase: '', block: '', type: '', purpose: '', status: '', min: '', max: '', sort: 'updated' };   // what the boxes hold (text for the prices)
    var all = [], counts = {};

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Property inventory</div>' +
      '<h1 id="viewTitle" tabindex="-1">Your properties</h1>' +
      '<p id="invLead">Every property you save appears here.</p></div>' +
      '<button type="button" class="btn btn-gold" data-go="create">' + DHA.icon('square-plus', 18) + 'Add property</button></div>' +
      '<div id="invBody"><div class="muted" style="padding:24px 0">Loading…</div></div>';

    var body = DHA.$('#invBody', root);
    var lead = DHA.$('#invLead', root);

    function showError(err) {
      var msg = err && err.userMessage ? err.userMessage : DHA.dbMessages.unknown;
      body.innerHTML = '<div class="card card-pad"><h2 class="card-title">Your properties could not be loaded</h2>' +
        '<p class="muted" style="margin-top:6px">' + esc(msg) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" id="invRetry">Try again</button></div>';
      DHA.$('#invRetry', root).addEventListener('click', load);
    }

    function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    function sel(id, label, options) { return '<div class="field"><label for="' + id + '">' + label + '</label><select class="input" id="' + id + '" data-f="' + id.replace('invF-', '') + '">' + options + '</select></div>'; }

    /* The filter boxes. Built once per load; the lists inside the Phase and Block menus follow the data. */
    function controlsHtml() {
      var o = LC.propertyOptions(all, F.phase);
      var phaseOpts = opt('', 'All phases', F.phase) + o.phases.map(function (p) { return opt(p.value, p.value === 'other' ? 'Other / extension' : 'Phase ' + p.value, F.phase); }).join('');
      var blockOpts = opt('', 'All blocks', F.block) + o.blocks.map(function (b) { return opt(b.value, 'Block ' + b.value, F.block); }).join('');
      var P = DHA.property;
      return '<div class="card card-pad inv-filters" role="search" aria-label="Search and filter properties">' +
        '<div class="field inv-search"><label for="invF-q">Search</label><input class="input" id="invF-q" data-f="q" type="search" placeholder="Block, street, feature, dealer, anything you typed" value="' + esc(F.q) + '" autocomplete="off"></div>' +
        sel('invF-phase', 'DHA phase', phaseOpts) + sel('invF-block', 'Block', blockOpts) +
        sel('invF-type', 'Property type', opt('', 'All types', F.type) + P.TYPES.map(function (t) { return opt(t.id, t.label, F.type); }).join('')) +
        sel('invF-purpose', 'Purpose', opt('', 'Rent and sale', F.purpose) + P.PURPOSES.map(function (t) { return opt(t.id, t.label, F.purpose); }).join('')) +
        sel('invF-status', 'Status', opt('', 'Any status', F.status) + P.STATUSES.map(function (t) { return opt(t.id, t.label, F.status); }).join('')) +
        '<div class="field"><label for="invF-min">Price from</label><input class="input" id="invF-min" data-f="min" inputmode="text" placeholder="e.g. 50 lakh" value="' + esc(F.min) + '" autocomplete="off"></div>' +
        '<div class="field"><label for="invF-max">Price up to</label><input class="input" id="invF-max" data-f="max" inputmode="text" placeholder="e.g. 2 crore" value="' + esc(F.max) + '" autocomplete="off"></div>' +
        sel('invF-sort', 'Sort by', LC.PROPERTY_SORTS.map(function (t) { return opt(t.id, t.label, F.sort); }).join('')) +
        '<div class="inv-fbar"><p class="inv-count" id="invCount" role="status" aria-live="polite"></p><p class="field-error" id="invPriceErr" role="alert" hidden></p>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="invClear">' + DHA.icon('x', 14) + 'Clear filters</button></div></div>';
    }

    function spec() {
      var P = DHA.property, a = LC.parsePriceBox(F.min, P.parseMoney), b = LC.parsePriceBox(F.max, P.parseMoney);
      return { f: { q: F.q, phase: F.phase, block: F.block, type: F.type, purpose: F.purpose, status: F.status, min: a.ok ? a.value : null, max: b.ok ? b.value : null, sort: F.sort }, bad: (!a.ok ? 'Price from' : '') + (!a.ok && !b.ok ? ' and ' : '') + (!b.ok ? 'Price up to' : '') };
    }
    function isFiltered() { return !!(F.q || F.phase || F.block || F.type || F.purpose || F.status || F.min || F.max); }

    /* The list under the boxes. Called after every change. */
    function paintList() {
      var sp = spec(), shown = LC.filterProperties(all, sp.f);
      var err = DHA.$('#invPriceErr', root), cnt = DHA.$('#invCount', root), list = DHA.$('#invList', root);
      err.hidden = !sp.bad; err.textContent = sp.bad ? 'Could not read ' + sp.bad + '. Type a number such as 85 lakh, 2.5 crore or 4500000. That box is ignored for now.' : '';
      ['min', 'max'].forEach(function (k) { var el = DHA.$('#invF-' + k, root); el.setAttribute('aria-invalid', (k === 'min' ? !LC.parsePriceBox(F.min, DHA.property.parseMoney).ok : !LC.parsePriceBox(F.max, DHA.property.parseMoney).ok) ? 'true' : 'false'); });
      cnt.textContent = isFiltered() ? 'Showing ' + shown.length + ' of ' + all.length + (all.length === 1 ? ' property.' : ' properties.') + (typeof sp.f.min === 'number' || typeof sp.f.max === 'number' ? ' Properties without a price are left out of a price range.' : '') : all.length + (all.length === 1 ? ' property' : ' properties') + ' saved on this device.';
      DHA.$('#invClear', root).hidden = !isFiltered();
      if (!shown.length) {
        list.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('building-2', 26) + '</div><h3>No property matches</h3><p>Nothing saved fits these filters. Your properties are all still here.</p>' +
          '<button type="button" class="btn btn-outline btn-sm" id="invClear2">Clear filters</button></div>';
        return;
      }
      list.innerHTML = '<ul class="inv-list">' + shown.map(row).join('') + '</ul>';
      DHA.hydrateIcons && DHA.hydrateIcons(list);
    }

    function render() {
      if (!all.length) {
        lead.textContent = 'Every property you save appears here.';
        body.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('building-2', 26) + '</div>' +
          '<h3>No properties saved yet</h3><p>Fill in the property form and choose Save property. It will be stored on this device.</p>' +
          '<button type="button" class="btn btn-gold btn-sm" data-go="create">' + DHA.icon('square-plus', 16) + 'Add your first property</button></div>';
        return;
      }
      lead.textContent = 'Search, filter, change status, duplicate, edit or generate an advertisement for any saved property.';
      body.innerHTML = controlsHtml() + '<div id="invList" class="inv-listwrap"></div>';
      DHA.hydrateIcons && DHA.hydrateIcons(body);
      paintList();
    }

    function load() {
      return Promise.all([properties.list(), DHA.ads ? DHA.ads.list().catch(function () { return []; }) : []]).then(function (r) {
        all = r[0]; counts = rowCounts = LC.countByProperty(r[1]);
        /* a filter value that no longer exists (a block that was edited away) must not hide everything */
        var o = LC.propertyOptions(all, F.phase);
        if (F.phase && !o.phases.some(function (p) { return p.value === F.phase; })) { F.phase = ''; }
        if (F.block && !LC.propertyOptions(all, F.phase).blocks.some(function (b) { return b.value === LC.blockKey(F.block); })) { F.block = ''; }
        render();
      }, showError);
    }
    function reloadKeepingFilters() {   // after a status change, duplicate, delete: refresh data, keep the boxes
      return Promise.all([properties.list(), DHA.ads ? DHA.ads.list().catch(function () { return []; }) : []]).then(function (r) {
        all = r[0]; counts = rowCounts = LC.countByProperty(r[1]);
        if (!all.length) { render(); return; }
        var focusId = document.activeElement && document.activeElement.id;
        render(); if (focusId) { var el = document.getElementById(focusId); if (el) { el.focus({ preventScroll: true }); } }
      }, showError);
    }

    var typing = null;
    body.addEventListener('input', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-f');
      if (!k || (t.tagName === 'SELECT')) { return; }
      F[k] = t.value; clearTimeout(typing); typing = setTimeout(paintList, 120);
    });
    function clearAll() { F.q = F.phase = F.block = F.type = F.purpose = F.status = F.min = F.max = ''; render(); var q = DHA.$('#invF-q', root); if (q) { q.focus({ preventScroll: true }); } }

    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.matches && t.matches('[data-f]') && t.tagName === 'SELECT') {
        var k = t.getAttribute('data-f'); F[k] = t.value;
        if (k === 'phase') { F.block = ''; }
        if (k === 'phase') { render(); var again = DHA.$('#invF-phase', root); if (again) { again.focus({ preventScroll: true }); } } else { paintList(); }
        return;
      }
      if (!t.matches || !t.matches('[data-act="status"]')) { return; }
      var id = t.getAttribute('data-id');
      properties.setStatus(id, t.value).then(function () {
        DHA.toast('Status updated', '', 'success');
        return reloadKeepingFilters();
      }, function (err) { DHA.toast('Could not update status', err.userMessage || '', 'error'); reloadKeepingFilters(); });
    });

    body.addEventListener('click', function (e) {
      if (e.target.closest && (e.target.closest('#invClear') || e.target.closest('#invClear2'))) { clearAll(); return; }
      var btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn) { return; }
      var act = btn.getAttribute('data-act');
      var id = btn.getAttribute('data-id');
      if (act === 'gen') { DHA.navigate('generate', { id: id }); return; }
      if (act === 'edit') { DHA.navigate('create', { id: id }); }
      else if (act === 'dup') {
        btn.disabled = true;
        properties.duplicate(id).then(function () {
          DHA.toast('Property duplicated', 'The copy is marked Available.', 'success');
          return reloadKeepingFilters();
        }, function (err) { DHA.toast('Could not duplicate', err.userMessage || '', 'error'); btn.disabled = false; });
      } else if (act === 'del') {
        var li = btn.closest('.inv-row');
        var title = li ? li.querySelector('.inv-title').textContent : 'this property';
        var n = counts[id] || 0;
        DHA.confirm({
          title: 'Delete this property?',
          message: '“' + title + '” will be removed from your inventory. This cannot be undone.' + (n ? ' Its ' + n + (n === 1 ? ' saved design stays' : ' saved designs stay') + ' in Advertisement History, with their own copy of the details.' : ''),
          confirmText: 'Delete property', cancelText: 'Keep it', danger: true
        }).then(function (yes) {
          if (!yes) { return; }
          return properties.remove(id).then(function () {
            DHA.settings.remove('draft.' + id); // its unsaved-edit draft goes with it
            DHA.toast('Property deleted', '', 'success');
            return reloadKeepingFilters();
          }, function (err) { DHA.toast('Could not delete', err.userMessage || '', 'error'); });
        });
      }
    });

    return load();
  };
})();
