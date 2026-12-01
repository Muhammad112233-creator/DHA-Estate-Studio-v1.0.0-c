/* ==========================================================================
   DHA Estate Studio - images.js
   1. DHA.images: the photo repository on top of IndexedDB
        images      one light record per photo: name, category, tags, size, thumbnail
        imageFiles  the picture itself as a Blob, stored separately
      Two kinds of record:
        original  the file you uploaded. It is never modified.
        edited    a NEW picture rendered from an original with a recipe. It keeps the
                  recipe so it can be reopened and adjusted.
   2. The Image Library view (Stage 6), and a photo picker used by the property form.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var C = function () { return DHA.mapsCore; };
  var I = function () { return DHA.imagesCore; };
  var esc = function (s) { return DHA.esc(s); };
  var SCHEMA = 1;

  function appError(kind, message) {
    var e = new Error(message); e.name = 'DHADatabaseError'; e.kind = kind; e.userMessage = message; return e;
  }
  function errText(err, fallback) { return (err && err.userMessage) || fallback || DHA.dbMessages.unknown; }
  function formatLabel(rec) { return rec.mime === 'image/png' ? 'PNG' : rec.mime === 'image/webp' ? 'WEBP' : 'JPG'; }

  /* ---------------- Checking and preparing a photo file ---------------- */
  function prepare(file) {
    return C().readHead(file).then(function (head) {
      if (!file.size) { return { ok: false, message: 'This file is empty.' }; }
      if (file.size > I().MAX_BYTES) {
        return { ok: false, message: 'This photo is ' + DHA.formatBytes(file.size) + '. The limit is ' + DHA.formatBytes(I().MAX_BYTES) + '. Save a smaller copy and try again.' };
      }
      var type = C().sniff(head);
      if (type === 'pdf') { return { ok: false, message: 'PDF files belong in the DHA Maps Library. Photos must be JPG, PNG or WEBP.' }; }
      if (type === 'gif') { return { ok: false, message: 'GIF files are not supported. Use a JPG, PNG or WEBP photo.' }; }
      if (type !== 'png' && type !== 'jpeg' && type !== 'webp') {
        return { ok: false, message: 'This is not a JPG, PNG or WEBP photo, even if its name says so. It was not added.' };
      }
      var dims = C().imageSize(head, type);
      if (dims && dims.width * dims.height > I().MAX_PIXELS) {
        return { ok: false, message: 'This photo is ' + dims.width + ' x ' + dims.height + ' pixels (' + Math.round(dims.width * dims.height / 1e6) + ' megapixels). The limit is ' + Math.round(I().MAX_PIXELS / 1e6) + ' megapixels. Save a smaller copy and try again.' };
      }
      return C().processImage(file).then(function (r) {
        return { ok: true, type: type, mime: C().TYPES[type].mime, width: r.width, height: r.height, thumb: r.thumb, thumbWidth: r.thumbWidth, thumbHeight: r.thumbHeight };
      }, function (err) { return { ok: false, message: errText(err, 'This photo could not be read. It may be damaged.') }; });
    }, function () { return { ok: false, message: 'This file could not be read. It may have been moved or deleted since you chose it.' }; });
  }

  /* ---------------- Repository ---------------- */
  var images = {
    prepare: prepare,

    add: function (file, prep, meta) {
      meta = meta || {};
      var now = Date.now();
      var rec = {
        id: DHA.db.makeId(), schema: SCHEMA, createdAt: now, updatedAt: now,
        kind: 'original', parentId: null, recipe: null,
        name: C().cleanName(meta.name) || C().nameFromFile(file.name),
        category: I().cleanCategory(meta.category), tags: I().cleanTags(meta.tags), favorite: false,
        fileName: C().cleanName(file.name || '', 200), mime: prep.mime, bytes: file.size,
        width: prep.width, height: prep.height, thumb: prep.thumb, thumbWidth: prep.thumbWidth, thumbHeight: prep.thumbHeight
      };
      var blob = file.slice(0, file.size, prep.mime);
      return DHA.db.run(['images', 'imageFiles'], 'readwrite', function (tx) {
        tx.objectStore('images').add(rec);
        tx.objectStore('imageFiles').add({ id: rec.id, blob: blob });
      }).then(function () { return rec; });
    },

    /* Uploads many files one at a time. Resolves one row per file: { ok, name, text, id? }.
       Stops cleanly if storage runs out. Never throws for a bad file. */
    addFiles: function (files, opts) {
      opts = opts || {};
      var rows = [], stop = false;
      var existing = opts.existing || [];
      return Array.prototype.slice.call(files).reduce(function (p, file) {
        return p.then(function () {
          if (stop) { rows.push({ ok: false, name: file.name, text: 'was not added because storage ran out earlier in this batch.' }); return; }
          if (opts.onProgress) { opts.onProgress(file.name); }
          var dup = existing.some(function (m) { return m.kind === 'original' && m.fileName === file.name && m.bytes === file.size; });
          var ask = dup ? DHA.confirm({ title: 'Add this photo again?', message: '"' + file.name + '" (' + DHA.formatBytes(file.size) + ') is already in your library. Adding it again keeps both copies.', confirmText: 'Add anyway', cancelText: 'Skip it' }) : Promise.resolve(true);
          return ask.then(function (go) {
            if (!go) { rows.push({ ok: false, name: file.name, text: 'was skipped because it is already in the library.' }); return; }
            return prepare(file).then(function (prep) {
              if (!prep.ok) { rows.push({ ok: false, name: file.name, text: prep.message }); return; }
              return images.add(file, prep, { category: opts.category }).then(function (rec) {
                existing.push(rec);
                rows.push({ ok: true, name: rec.name, id: rec.id, text: 'added (' + formatLabel(rec) + ', ' + rec.width + ' × ' + rec.height + ' px, ' + DHA.formatBytes(rec.bytes) + ').' });
              }, function (err) {
                if (err && err.kind === 'quota') { stop = true; }
                rows.push({ ok: false, name: file.name, text: errText(err, 'could not be saved.') });
              });
            });
          });
        });
      }, Promise.resolve()).then(function () { return rows; });
    },

    list: function () { return DHA.db.getAll('images'); },
    get: function (id) { return DHA.db.get('images', id); },
    getMany: function (ids) { return Promise.all(ids.map(function (id) { return DHA.db.get('images', id); })); },
    getFile: function (id) { return DHA.db.get('imageFiles', id).then(function (r) { return r ? r.blob : null; }); },
    versionsOf: function (id) { return DHA.db.getAllFromIndex('images', 'parentId', id); },
    count: function () { return DHA.db.count('images'); },

    update: function (id, patch) {
      return DHA.db.get('images', id).then(function (rec) {
        if (!rec) { throw appError('notfound', 'That photo no longer exists.'); }
        if ('name' in patch) {
          var name = C().cleanName(patch.name);
          if (!name) { throw appError('invalid', 'Give the photo a name.'); }
          rec.name = name;
        }
        if ('category' in patch) { rec.category = I().cleanCategory(patch.category); }
        if ('tags' in patch) { rec.tags = I().cleanTags(patch.tags); }
        if ('favorite' in patch) { rec.favorite = patch.favorite === true; }
        rec.updatedAt = Date.now();
        return DHA.db.put('images', rec).then(function () { return rec; });
      });
    },

    /* Saves a rendered edited version as a NEW photo, in one transaction. `render` =
       { blob, mime, width, height, thumb, thumbWidth, thumbHeight, recipe }. The original
       is not touched. */
    saveVersion: function (parentId, name, render) {
      return DHA.db.get('images', parentId).then(function (parent) {
        if (!parent || parent.kind !== 'original') { throw appError('notfound', 'The original photo is missing, so an edited version cannot be saved.'); }
        var now = Date.now();
        var rec = {
          id: DHA.db.makeId(), schema: SCHEMA, createdAt: now, updatedAt: now,
          kind: 'edited', parentId: parentId, recipe: I().cleanRecipe(render.recipe),
          name: C().cleanName(name) || I().versionName(parent.name),
          category: parent.category, tags: parent.tags.slice(), favorite: false,
          fileName: '', mime: render.mime, bytes: render.blob.size,
          width: render.width, height: render.height, thumb: render.thumb, thumbWidth: render.thumbWidth, thumbHeight: render.thumbHeight
        };
        return DHA.db.run(['images', 'imageFiles'], 'readwrite', function (tx) {
          tx.objectStore('images').add(rec);
          tx.objectStore('imageFiles').add({ id: rec.id, blob: render.blob });
        }).then(function () { return rec; });
      });
    },

    /* Re-renders an existing edited version in place (same id, so properties keep using it). */
    updateVersion: function (id, render, name) {
      return DHA.db.get('images', id).then(function (rec) {
        if (!rec || rec.kind !== 'edited') { throw appError('notfound', 'That edited version no longer exists.'); }
        rec.recipe = I().cleanRecipe(render.recipe);
        if (name) { rec.name = C().cleanName(name) || rec.name; }
        rec.mime = render.mime; rec.bytes = render.blob.size; rec.width = render.width; rec.height = render.height;
        rec.thumb = render.thumb; rec.thumbWidth = render.thumbWidth; rec.thumbHeight = render.thumbHeight; rec.updatedAt = Date.now();
        return DHA.db.run(['images', 'imageFiles'], 'readwrite', function (tx) {
          tx.objectStore('images').put(rec);
          tx.objectStore('imageFiles').put({ id: id, blob: render.blob });
        }).then(function () { return rec; });
      });
    },

    /* Swaps the picture of an ORIGINAL (a better copy). Name, category, tags, favourite, the
       id (so properties keep using it) and all edited versions are kept; edited versions keep
       the pictures they were already rendered with. */
    replaceFile: function (id, file, prep) {
      return DHA.db.get('images', id).then(function (rec) {
        if (!rec || rec.kind !== 'original') { throw appError('notfound', 'That photo no longer exists.'); }
        rec.fileName = C().cleanName(file.name || '', 200); rec.mime = prep.mime; rec.bytes = file.size;
        rec.width = prep.width; rec.height = prep.height; rec.thumb = prep.thumb; rec.thumbWidth = prep.thumbWidth; rec.thumbHeight = prep.thumbHeight;
        rec.updatedAt = Date.now();
        var blob = file.slice(0, file.size, prep.mime);
        return DHA.db.run(['images', 'imageFiles'], 'readwrite', function (tx) {
          tx.objectStore('images').put(rec);
          tx.objectStore('imageFiles').put({ id: id, blob: blob });
        }).then(function () { return rec; });
      });
    },

    /* How many properties use each photo: { imageId: count } */
    usage: function () {
      return DHA.db.getAll('properties').then(function (rows) {
        var u = {};
        rows.forEach(function (p) {
          I().parsePhotoIds(p.data && p.data.photos).forEach(function (id) { u[id] = (u[id] || 0) + 1; });
        });
        return u;
      }, function () { return {}; });
    },

    /* What deleting this photo would affect. */
    impact: function (id) {
      return Promise.all([images.get(id), images.versionsOf(id), images.usage()]).then(function (r) {
        var rec = r[0], versions = r[1] || [], use = r[2];
        var ids = [id].concat(versions.map(function (v) { return v.id; }));
        var props = 0;
        ids.forEach(function (i) { props += use[i] || 0; });
        return { rec: rec, versions: versions, usedIn: props };
      });
    },

    /* Deletes the photo and, if it is an original, its edited versions. All or nothing. */
    remove: function (id) {
      return images.versionsOf(id).then(function (versions) {
        var ids = [id].concat(versions.map(function (v) { return v.id; }));
        return DHA.db.run(['images', 'imageFiles'], 'readwrite', function (tx) {
          ids.forEach(function (i) { tx.objectStore('images').delete(i); tx.objectStore('imageFiles').delete(i); });
        });
      });
    }
  };
  DHA.images = images;

  /* ---------------- Shared helpers ---------------- */
  var urls = [];
  function revokeUrls() { urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } }); urls = []; }
  function urlFor(blob) { if (!blob) { return ''; } var u = URL.createObjectURL(blob); urls.push(u); return u; }
  DHA.images.thumbUrl = urlFor;
  DHA.images.revoke = revokeUrls;

  function categoryOptions(sel, firstLabel) {
    return I().CATEGORIES.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.id === '' && firstLabel ? firstLabel : c.label) + '</option>';
    }).join('');
  }

  function openDialog(html, cls) {
    var d = document.createElement('dialog');
    d.className = 'dialog ' + (cls || '');
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', function () { if (d.parentNode) { d.parentNode.removeChild(d); } });
    d.addEventListener('mousedown', function (e) { if (e.target === d) { d.close(); } });
    d.showModal();
    return d;
  }

  function matchText(text, q) {
    q = String(q || '').trim().toLowerCase();
    if (!q || text.indexOf(q) > -1) { return true; }
    var tokens = text.split(/[^a-z0-9]+/);
    return q.split(/\s+/).every(function (w) { return w.length < 3 ? tokens.indexOf(w) > -1 : text.indexOf(w) > -1; });
  }
  function searchText(rec, names) {
    return [rec.name, rec.fileName, I().categoryLabel(rec.category), (rec.tags || []).join(' '), rec.kind === 'edited' ? 'edited ' + (names[rec.parentId] || '') : ''].join(' ').toLowerCase();
  }

  /* ---------------- Photo picker (used by the property form) ----------------
     DHA.images.pick({ selected: [ids], max }) resolves the chosen ids in order, or null if cancelled. */
  images.pick = function (opts) {
    opts = opts || {};
    var max = opts.max || I().MAX_PHOTOS;
    var chosen = (opts.selected || []).slice();
    var all = [], q = '', onlyFav = false;
    return new Promise(function (resolve) {
      var local = [];
      function url(blob) { var u = blob ? URL.createObjectURL(blob) : ''; if (u) { local.push(u); } return u; }
      var dlg = openDialog(
        '<div class="dialog-body pick"><div class="map-prev-head"><div><h2 class="dialog-title">' + esc(opts.title || 'Choose photos') + '</h2>' +
        '<p class="card-sub" id="pkCount"></p></div>' +
        '<button type="button" class="icon-btn" data-pk="cancel" aria-label="Close">' + DHA.icon('x', 20) + '</button></div>' +
        '<div class="pick-bar"><div class="search-field"><span class="search-field-ic">' + DHA.icon('search', 18) + '</span>' +
        '<input class="input" id="pkSearch" type="search" placeholder="Search photos" aria-label="Search photos" autocomplete="off"></div>' +
        '<label class="check-inline"><input type="checkbox" id="pkFav"> Favourites only</label>' +
        '<button type="button" class="btn btn-outline btn-sm" id="pkUpload">' + DHA.icon('upload', 16) + 'Upload new…</button>' +
        '<input type="file" id="pkFile" accept="' + esc(I().ACCEPT) + '" multiple hidden></div>' +
        '<div class="pick-grid" id="pkGrid" role="group" aria-label="Photos"></div>' +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-pk="cancel">Cancel</button>' +
        '<button type="button" class="btn btn-gold" id="pkDone" data-pk="done">Use these photos</button></div></div>', 'dialog-wide');
      var grid = DHA.$('#pkGrid', dlg), count = DHA.$('#pkCount', dlg);

      function names() { var n = {}; all.forEach(function (r) { n[r.id] = r.name; }); return n; }
      function render() {
        local.forEach(function (u) { URL.revokeObjectURL(u); }); local = [];
        var nm = names();
        var list = all.filter(function (r) { return (!onlyFav || r.favorite) && matchText(searchText(r, nm), q); })
          .sort(function (a, b) { return b.createdAt - a.createdAt; });
        count.textContent = max === 1 ? (opts.hint || 'Choose one picture.') : chosen.length + ' of ' + max + ' selected. The first one is the cover photo.';
        DHA.$('#pkDone', dlg).textContent = opts.doneLabel ? (chosen.length ? opts.doneLabel : 'Choose a picture first') : (chosen.length ? 'Use ' + chosen.length + (chosen.length === 1 ? ' photo' : ' photos') : 'Use no photos');
        DHA.$('#pkDone', dlg).disabled = !!opts.doneLabel && !chosen.length;
        if (!all.length) { grid.innerHTML = '<div class="empty"><h3>Your library is empty</h3><p>Upload a photo to start.</p></div>'; return; }
        if (!list.length) { grid.innerHTML = '<div class="empty"><h3>No photos match</h3></div>'; return; }
        grid.innerHTML = list.map(function (r) {
          var on = chosen.indexOf(r.id) > -1;
          return '<label class="pick-item' + (on ? ' is-on' : '') + '"><input type="checkbox" data-id="' + esc(r.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(r.name) + '">' +
            '<img src="' + url(r.thumb) + '" alt="" width="' + (r.thumbWidth || 160) + '" height="' + (r.thumbHeight || 120) + '">' +
            '<span class="pick-name">' + esc(r.name) + '</span>' + (on ? '<span class="pick-num">' + (chosen.indexOf(r.id) + 1) + '</span>' : '') +
            (r.kind === 'edited' ? '<span class="pick-tag">Edited</span>' : '') + '</label>';
        }).join('');
      }
      function load() { return images.list().then(function (rows) { all = rows; render(); }, function (err) { grid.innerHTML = '<p class="muted">' + esc(errText(err)) + '</p>'; }); }

      grid.addEventListener('change', function (e) {
        var id = e.target.getAttribute('data-id'); if (!id) { return; }
        var i = chosen.indexOf(id);
        if (e.target.checked && i < 0) {
          if (max === 1) { chosen = [id]; render(); return; }   // a single-picture picker swaps the choice
          if (chosen.length >= max) { e.target.checked = false; DHA.toast('Photo limit reached', 'A property can have up to ' + max + ' photos.'); return; }
          chosen.push(id);
        } else if (!e.target.checked && i > -1) { chosen.splice(i, 1); }
        render();
      });
      DHA.$('#pkSearch', dlg).addEventListener('input', function (e) { q = e.target.value; render(); });
      DHA.$('#pkFav', dlg).addEventListener('change', function (e) { onlyFav = e.target.checked; render(); });
      DHA.$('#pkUpload', dlg).addEventListener('click', function () { DHA.$('#pkFile', dlg).click(); });
      DHA.$('#pkFile', dlg).addEventListener('change', function (e) {
        var files = e.target.files; if (!files || !files.length) { return; }
        count.textContent = 'Adding photos…';
        images.addFiles(files, { existing: all.slice() }).then(function (rows) {
          rows.forEach(function (r) { if (r.ok && r.id && chosen.length < max) { chosen.push(r.id); } });
          var bad = rows.filter(function (r) { return !r.ok; });
          if (bad.length) { DHA.toast(bad.length + (bad.length === 1 ? ' photo was' : ' photos were') + ' not added', bad[0].name + ' ' + bad[0].text, 'error'); }
          e.target.value = '';
          return load();
        });
      });
      dlg.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-pk]') : null; if (!b) { return; }
        done = b.getAttribute('data-pk') === 'done' ? chosen.slice() : null;
        dlg.close();
      });
      var done = null;
      dlg.addEventListener('close', function () { local.forEach(function (u) { URL.revokeObjectURL(u); }); resolve(done); });
      load();
    });
  };

  /* ---------------- The Image Library view ---------------- */
  DHA.views.images = function (root) {
    var params = DHA.params();
    if (params.get('edit')) { return DHA.views.imageEditor(root, params.get('edit')); }
    revokeUrls();

    var state = { all: [], use: {}, cat: 'all', fav: false, kind: 'all', sort: 'new', q: '', busy: false };
    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Image Library</div>' +
      '<h1 id="viewTitle" tabindex="-1">Your property photos</h1>' +
      '<p id="imgLead">Upload photographs once, edit them without changing the originals, and attach them to any property.</p></div>' +
      '<button type="button" class="btn btn-gold" id="imgPick">' + DHA.icon('upload', 18) + 'Add photos</button></div>' +
      '<div class="card card-pad map-drop" id="imgDrop"><div class="map-drop-main"><span class="map-drop-ic">' + DHA.icon('image', 26) + '</span>' +
        '<div><h2 class="card-title">Drop photos here</h2><p class="card-sub">JPG, PNG or WEBP, up to ' + DHA.formatBytes(I().MAX_BYTES) + ' each. Many at once is fine.</p></div></div>' +
        '<div class="field map-drop-phase"><label for="imgCat">File new photos under</label><select class="input" id="imgCat">' + categoryOptions('', 'Not sorted (choose later)') + '</select></div>' +
        '<input type="file" id="imgFiles" accept="' + esc(I().ACCEPT) + '" multiple hidden></div>' +
      '<div class="map-report" id="imgReport" role="status" aria-live="polite" hidden></div>' +
      '<div class="map-toolbar"><div class="search-field"><span class="search-field-ic">' + DHA.icon('search', 18) + '</span>' +
        '<input class="input" id="imgSearch" type="search" placeholder="Search name, category or tag" aria-label="Search photos" autocomplete="off"></div>' +
        '<div class="img-selects"><label class="sr-only" for="imgKind">Show</label><select class="input" id="imgKind"><option value="all">Originals and edited</option><option value="original">Originals only</option><option value="edited">Edited versions only</option></select>' +
        '<label class="sr-only" for="imgSort">Sort</label><select class="input" id="imgSort"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name A to Z</option><option value="big">Largest file first</option></select></div></div>' +
      '<div class="map-filters" id="imgFilters" role="group" aria-label="Filter by category"></div>' +
      '<div id="imgBody"><div class="muted" style="padding:24px 0">Loading…</div></div>';

    var body = DHA.$('#imgBody', root), lead = DHA.$('#imgLead', root), report = DHA.$('#imgReport', root);
    var filters = DHA.$('#imgFilters', root), drop = DHA.$('#imgDrop', root), picker = DHA.$('#imgFiles', root), catSel = DHA.$('#imgCat', root);
    catSel.value = I().cleanCategory(DHA.settings.get('images.uploadCategory', ''));

    function names() { var n = {}; state.all.forEach(function (r) { n[r.id] = r.name; }); return n; }
    function versionCount(id) { return state.all.filter(function (r) { return r.parentId === id; }).length; }

    function visible() {
      var nm = names();
      var list = state.all.filter(function (r) {
        if (state.kind !== 'all' && r.kind !== state.kind) { return false; }
        if (state.fav && !r.favorite) { return false; }
        if (state.cat !== 'all' && (r.category || 'none') !== state.cat) { return false; }
        return matchText(searchText(r, nm), state.q);
      });
      var by = { new: function (a, b) { return b.createdAt - a.createdAt; }, old: function (a, b) { return a.createdAt - b.createdAt; },
        name: function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; }, big: function (a, b) { return b.bytes - a.bytes; } };
      return list.sort(by[state.sort]);
    }

    function renderFilters() {
      if (!state.all.length) { filters.innerHTML = ''; return; }
      var c = { all: state.all.length }, fav = 0;
      state.all.forEach(function (r) { var k = r.category || 'none'; c[k] = (c[k] || 0) + 1; if (r.favorite) { fav++; } });
      var items = [['all', 'All photos']].concat(I().CATEGORIES.filter(function (x) { return x.id; }).map(function (x) { return [x.id, x.label]; })).concat([['none', 'Not sorted']]);
      filters.innerHTML = '<button type="button" class="map-chip' + (state.fav ? ' is-on' : '') + '" data-fav="1" aria-pressed="' + state.fav + '">' + DHA.icon('star', 14) + 'Favourites<span>' + fav + '</span></button>' +
        items.filter(function (it) { return it[0] === 'all' || c[it[0]]; }).map(function (it) {
          var on = state.cat === it[0];
          return '<button type="button" class="map-chip' + (on ? ' is-on' : '') + '" data-cat="' + it[0] + '" aria-pressed="' + on + '">' + esc(it[1]) + '<span>' + (c[it[0]] || 0) + '</span></button>';
        }).join('');
    }

    function card(r, nm) {
      var url = urlFor(r.thumb), used = state.use[r.id] || 0, vers = r.kind === 'original' ? versionCount(r.id) : 0;
      return '<li class="card map-card img-card" data-id="' + esc(r.id) + '">' +
        '<button type="button" class="map-thumb" data-act="view" data-id="' + esc(r.id) + '" aria-label="View ' + esc(r.name) + '">' +
          '<img src="' + url + '" alt="" width="' + (r.thumbWidth || 360) + '" height="' + (r.thumbHeight || 270) + '" loading="lazy">' +
          '<span class="map-type">' + (r.kind === 'edited' ? 'EDITED' : formatLabel(r)) + '</span></button>' +
        '<button type="button" class="img-star' + (r.favorite ? ' is-on' : '') + '" data-act="star" data-id="' + esc(r.id) + '" aria-pressed="' + (r.favorite ? 'true' : 'false') + '" aria-label="' + (r.favorite ? 'Remove from favourites' : 'Add to favourites') + ': ' + esc(r.name) + '">' + DHA.icon('star', 18) + '</button>' +
        '<div class="map-info"><h3 class="map-name" title="' + esc(r.name) + '">' + esc(r.name) + '</h3>' +
          '<div class="map-badges"><span class="badge ' + (r.category ? 'badge-gold' : 'badge-warning') + '">' + esc(I().categoryLabel(r.category)) + '</span>' +
            (r.kind === 'edited' ? '<span class="badge">From ' + esc(nm[r.parentId] || 'a deleted original') + '</span>' : '') +
            (vers ? '<span class="badge badge-success">' + vers + (vers === 1 ? ' edited version' : ' edited versions') + '</span>' : '') +
            (used ? '<span class="badge badge-success">In ' + used + (used === 1 ? ' property' : ' properties') + '</span>' : '') + '</div>' +
          '<div class="map-meta">' + r.width + ' × ' + r.height + ' px · ' + esc(DHA.formatBytes(r.bytes)) + '</div>' +
          (r.tags && r.tags.length ? '<div class="map-meta">' + r.tags.map(function (t) { return '#' + esc(t); }).join(' ') + '</div>' : '') + '</div>' +
        '<div class="map-actions">' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="edit" data-id="' + esc(r.id) + '">' + DHA.icon('pencil', 16) + 'Edit</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="details" data-id="' + esc(r.id) + '">Details</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-act="delete" data-id="' + esc(r.id) + '">' + DHA.icon('trash-2', 16) + 'Delete</button></div></li>';
    }

    function render() {
      revokeUrls();
      renderFilters();
      DHA.$('#imgKind', root).value = state.kind; DHA.$('#imgSort', root).value = state.sort;
      if (!state.all.length) {
        lead.textContent = 'Upload photographs once, edit them without changing the originals, and attach them to any property.';
        body.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('image', 26) + '</div><h3>No photos yet</h3><p>Add JPG, PNG or WEBP photos. They stay on this computer and work offline.</p>' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="pick">' + DHA.icon('upload', 16) + 'Add your first photos</button></div>';
        return;
      }
      var list = visible(), nm = names(), originals = state.all.filter(function (r) { return r.kind === 'original'; }).length;
      lead.textContent = originals + (originals === 1 ? ' photo' : ' photos') + ' and ' + (state.all.length - originals) + ' edited ' + (state.all.length - originals === 1 ? 'version' : 'versions') + ' on this device.';
      body.innerHTML = list.length ? '<ul class="map-grid img-grid">' + list.map(function (r) { return card(r, nm); }).join('') + '</ul>'
        : '<div class="empty"><h3>No photos match</h3><p>Try a different search or filter.</p></div>';
    }

    function load() {
      return Promise.all([images.list(), images.usage()]).then(function (r) {
        state.all = r[0]; state.use = r[1]; render();
      }, function (err) {
        body.innerHTML = '<div class="card card-pad"><h2 class="card-title">Your photos could not be loaded</h2><p class="muted" style="margin-top:6px">' + esc(errText(err)) +
          '</p><button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" data-act="retry">Try again</button></div>';
      });
    }

    function showReport(rows, summary) {
      var bad = rows.filter(function (r) { return !r.ok; }).length;
      report.hidden = false; report.className = 'map-report' + (bad ? ' has-problems' : ' is-good');
      report.innerHTML = '<div class="map-report-head"><b>' + esc(summary) + '</b><button type="button" class="btn btn-ghost btn-sm" data-act="dismiss">Dismiss</button></div><ul>' +
        rows.map(function (r) { return '<li class="' + (r.ok ? 'is-ok' : 'is-bad') + '">' + DHA.icon(r.ok ? 'circle-check' : 'circle-alert', 16) + '<span><b>' + esc(r.name) + '</b> ' + esc(r.text) + '</span></li>'; }).join('') + '</ul>';
    }

    function addFiles(list) {
      var files = Array.prototype.slice.call(list || []);
      if (!files.length || state.busy) { return Promise.resolve(); }
      var cat = I().cleanCategory(catSel.value);
      state.busy = true; drop.classList.add('is-busy'); picker.disabled = true; DHA.$('#imgPick', root).disabled = true;
      return images.addFiles(files, { category: cat, existing: state.all.slice(), onProgress: function (n) { lead.textContent = 'Reading ' + n + '…'; } }).then(function (rows) {
        DHA.settings.set('images.uploadCategory', cat);
        var ok = rows.filter(function (r) { return r.ok; }).length;
        var summary = ok + (ok === 1 ? ' photo added' : ' photos added') + (rows.length - ok ? ', ' + (rows.length - ok) + ' not added' : '');
        showReport(rows, summary);
        if (ok) { DHA.toast(summary, '', rows.length - ok ? '' : 'success'); } else { DHA.toast('Nothing was added', 'See the list below for the reason.', 'error'); }
        return load();
      }).catch(function (err) { DHA.toast('Upload stopped', errText(err), 'error'); })
        .then(function () { state.busy = false; drop.classList.remove('is-busy'); picker.disabled = false; picker.value = ''; DHA.$('#imgPick', root).disabled = false; });
    }

    /* ----- dialogs ----- */
    function find(id) { return state.all.filter(function (r) { return r.id === id; })[0]; }

    function viewPhoto(id) {
      var r = find(id); if (!r) { return; }
      var dlg = openDialog('<div class="dialog-body map-prev"><div class="map-prev-head"><div><h2 class="dialog-title">' + esc(r.name) + '</h2>' +
        '<p class="card-sub">' + esc(I().categoryLabel(r.category)) + ' · ' + r.width + ' × ' + r.height + ' px · ' + esc(DHA.formatBytes(r.bytes)) + '</p></div>' +
        '<button type="button" class="icon-btn" data-close aria-label="Close">' + DHA.icon('x', 20) + '</button></div>' +
        '<div class="map-prev-stage" id="phStage"><div class="muted">Loading…</div></div></div>', 'dialog-wide');
      var u = null, closed = false;
      dlg.addEventListener('close', function () { closed = true; if (u) { URL.revokeObjectURL(u); } });
      DHA.$('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
      images.getFile(id).then(function (blob) {
        if (closed) { return; }
        if (!blob) { throw appError('notfound', 'The stored file for this photo is missing. Delete the entry and add the photo again.'); }
        u = URL.createObjectURL(blob);
        var img = new Image(); img.className = 'map-prev-img'; img.alt = r.name;
        img.onerror = function () { DHA.$('#phStage', dlg).innerHTML = '<div class="needs-note">' + DHA.icon('circle-alert', 18) + '<span>This photo could not be shown. It may be damaged.</span></div>'; };
        img.src = u; var st = DHA.$('#phStage', dlg); st.innerHTML = ''; st.appendChild(img);
      }).catch(function (err) { if (!closed) { DHA.$('#phStage', dlg).innerHTML = '<div class="needs-note">' + DHA.icon('circle-alert', 18) + '<span>' + esc(errText(err)) + '</span></div>'; } });
    }

    function details(id) {
      var r = find(id); if (!r) { return; }
      var dlg = openDialog('<form class="dialog-body" id="imgForm" novalidate><h2 class="dialog-title">Photo details</h2>' +
        '<p class="dialog-msg">' + (r.kind === 'original' ? 'Changing these never touches the stored photo.' : 'This is an edited version. Open Edit to change how it looks.') + '</p>' +
        '<div class="field" style="margin-top:16px"><label for="idName">Name</label><input class="input" id="idName" maxlength="120" value="' + esc(r.name) + '" autocomplete="off"><div class="field-msg" id="idNameMsg"></div></div>' +
        '<div class="field" style="margin-top:14px"><label for="idCat">Category</label><select class="input" id="idCat">' + categoryOptions(r.category) + '</select></div>' +
        '<div class="field" style="margin-top:14px"><label for="idTags">Tags <span class="muted">(separate with commas, up to 10)</span></label><input class="input" id="idTags" maxlength="200" value="' + esc((r.tags || []).join(', ')) + '" placeholder="front, lawn, night" autocomplete="off"></div>' +
        '<label class="check-inline" style="margin-top:14px"><input type="checkbox" id="idFav"' + (r.favorite ? ' checked' : '') + '> Favourite (quick to find when attaching photos)</label>' +
        '<div class="map-replace"><div><b>Save a copy to your computer</b><p class="muted">Downloads this picture as it is stored.</p></div><button type="button" class="btn btn-outline btn-sm" id="idDown">' + DHA.icon('download', 16) + 'Download</button></div>' +
        (r.kind === 'original' ? '<div class="map-replace"><div><b>Replace the photo</b><p class="muted">Use a better copy. Name, tags, properties using it and edited versions are kept.</p></div><button type="button" class="btn btn-outline btn-sm" id="idReplace">' + DHA.icon('upload', 16) + 'Choose new file…</button></div>' : '') +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="submit" class="btn btn-gold" id="idSave">Save details</button></div></form>');
      DHA.$('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
      DHA.$('#idName', dlg).focus();
      DHA.$('#idDown', dlg).addEventListener('click', function () {
        images.getFile(id).then(function (blob) {
          if (!blob) { DHA.toast('Nothing to download', 'The stored file is missing.', 'error'); return; }
          var u = URL.createObjectURL(blob), a = document.createElement('a'), ext = r.mime === 'image/png' ? 'png' : r.mime === 'image/webp' ? 'webp' : 'jpg';
          a.href = u; a.download = (r.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'photo') + '.' + ext; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        });
      });
      var rep = DHA.$('#idReplace', dlg);
      if (rep) {
        rep.addEventListener('click', function () {
          var inp = document.createElement('input'); inp.type = 'file'; inp.accept = I().ACCEPT;
          inp.addEventListener('change', function () { if (inp.files && inp.files[0]) { dlg.close(); replaceFlow(id, inp.files[0]); } });
          inp.click();
        });
      }
      DHA.$('#imgForm', dlg).addEventListener('submit', function (e) {
        e.preventDefault();
        var msg = DHA.$('#idNameMsg', dlg);
        if (!C().cleanName(DHA.$('#idName', dlg).value)) { msg.textContent = 'Give the photo a name.'; msg.className = 'field-msg is-error'; DHA.$('#idName', dlg).focus(); return; }
        var btn = DHA.$('#idSave', dlg); btn.disabled = true;
        images.update(id, { name: DHA.$('#idName', dlg).value, category: DHA.$('#idCat', dlg).value, tags: DHA.$('#idTags', dlg).value, favorite: DHA.$('#idFav', dlg).checked }).then(function () {
          dlg.close(); DHA.toast('Details saved', '', 'success'); return load();
        }, function (err) { btn.disabled = false; msg.textContent = errText(err); msg.className = 'field-msg is-error'; });
      });
    }

    function replaceFlow(id, file) {
      var r = find(id); if (!r) { return; }
      lead.textContent = 'Reading ' + file.name + '…';
      prepare(file).then(function (prep) {
        if (!prep.ok) { DHA.toast('The photo was not replaced', prep.message, 'error'); render(); return; }
        var v = versionCount(id), used = state.use[id] || 0;
        var lines = ['"' + r.name + '" will use "' + file.name + '" (' + prep.width + ' × ' + prep.height + ' px) instead of the current photo. The old file is deleted.'];
        if (used) { lines.push('It is used in ' + used + (used === 1 ? ' property, which keeps' : ' properties, which keep') + ' using it.'); }
        if (v) { lines.push(v + (v === 1 ? ' edited version keeps' : ' edited versions keep') + ' the picture it was already rendered with. Open it and choose Update to apply it to the new photo.'); }
        return DHA.confirm({ title: 'Replace this photo?', message: lines.join(' '), confirmText: 'Replace photo', cancelText: 'Keep the current photo', danger: true }).then(function (ok) {
          if (!ok) { render(); return; }
          return images.replaceFile(id, file, prep).then(function () { DHA.toast('Photo replaced', '', 'success'); return load(); });
        });
      }).catch(function (err) { DHA.toast('The photo was not replaced', errText(err), 'error'); render(); });
    }

    function remove(id) {
      images.impact(id).then(function (im) {
        if (!im.rec) { return null; }
        var lines = ['"' + im.rec.name + '" will be removed from this device.'];
        if (im.versions.length) { lines.push('Its ' + im.versions.length + (im.versions.length === 1 ? ' edited version is' : ' edited versions are') + ' deleted with it.'); }
        if (im.usedIn) { lines.push('It is attached to ' + im.usedIn + (im.usedIn === 1 ? ' property' : ' properties') + ', which will show a "photo missing" notice until you choose another.'); }
        lines.push('This cannot be undone.');
        return DHA.confirm({ title: 'Delete this photo?', message: lines.join(' '), confirmText: 'Delete photo', cancelText: 'Keep it', danger: true }).then(function (ok) { return ok ? im.rec : null; });
      }).then(function (rec) {
        if (!rec) { return; }
        return images.remove(id).then(function () { DHA.toast('Photo deleted', '"' + rec.name + '" was removed.', 'success'); return load(); },
          function (err) { DHA.toast('Could not delete', errText(err), 'error'); });
      });
    }

    /* ----- events ----- */
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act],[data-cat],[data-fav]') : null; if (!t) { return; }
      if (t.hasAttribute('data-cat')) { state.cat = t.getAttribute('data-cat'); render(); return; }
      if (t.hasAttribute('data-fav')) { state.fav = !state.fav; render(); return; }
      var act = t.getAttribute('data-act'), id = t.getAttribute('data-id');
      if (act === 'pick') { picker.click(); }
      else if (act === 'retry') { load(); }
      else if (act === 'dismiss') { report.hidden = true; }
      else if (act === 'view') { viewPhoto(id); }
      else if (act === 'edit') { DHA.navigate('images', { edit: id }); }
      else if (act === 'details') { details(id); }
      else if (act === 'delete') { remove(id); }
      else if (act === 'star') {
        var r = find(id); if (!r) { return; }
        images.update(id, { favorite: !r.favorite }).then(load, function (err) { DHA.toast('Could not change favourite', errText(err), 'error'); });
      }
    });
    DHA.$('#imgPick', root).addEventListener('click', function () { picker.click(); });
    picker.addEventListener('change', function () { addFiles(picker.files); });
    catSel.addEventListener('change', function () { DHA.settings.set('images.uploadCategory', I().cleanCategory(catSel.value)); });
    DHA.$('#imgSearch', root).addEventListener('input', function (e) { state.q = e.target.value; render(); });
    DHA.$('#imgKind', root).addEventListener('change', function (e) { state.kind = e.target.value; render(); });
    DHA.$('#imgSort', root).addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); if (!state.busy) { drop.classList.add('is-over'); } }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { if (ev === 'dragleave' && drop.contains(e.relatedTarget)) { return; } drop.classList.remove('is-over'); }); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { addFiles(e.dataTransfer.files); } });
    window.addEventListener('hashchange', revokeUrls);

    return load();
  };
})();
