/* ==========================================================================
   DHA Estate Studio - backup.js  (Stage 13)
   Backup & Restore.
     DHA.backup.collect()        everything on this device -> one .zip Blob (read back and checked before it is offered)
     DHA.backup.inspect(file)    validate a backup file without changing anything
     DHA.backup.restore(r, mode) replace everything, or merge what is missing; one database transaction, so a
                                 failure (for example, no space) leaves the existing data exactly as it was
     DHA.backup.clearLocal(...)  delete local data, only after the caller has confirmed
   The screen (DHA.views.backup) asks before anything destructive and says what will be lost.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var Z = function () { return DHA.zip; };
  var BK = function () { return DHA.backupCore; };
  var esc = function (s) { return DHA.esc(s); };
  var PREFIX = 'dha.';

  function appError(message, kind) { var e = new Error(message); e.name = 'DHADatabaseError'; e.kind = kind || 'invalid'; e.userMessage = message; return e; }
  function noop() {}

  /* ---------------- local settings (LocalStorage) ---------------- */
  function readLocal() {
    var out = {};
    try {
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0) {
          var key = k.slice(PREFIX.length);
          if (!BK().keepSetting(key)) { continue; }
          try { out[key] = JSON.parse(window.localStorage.getItem(k)); } catch (e) { /* unreadable value: left out */ }
        }
      }
    } catch (e) { /* storage blocked */ }
    return out;
  }
  function localKeys(filter) {
    var out = [];
    try { for (var i = 0; i < window.localStorage.length; i++) { var k = window.localStorage.key(i); if (k && k.indexOf(PREFIX) === 0 && filter(k.slice(PREFIX.length))) { out.push(k.slice(PREFIX.length)); } } } catch (e) { /* blocked */ }
    return out;
  }

  function storesNow() { return DHA.db.storeNames().then(function (n) { return BK().STORES.filter(function (s) { return n.indexOf(s) > -1; }); }); }

  function streamCrc(blob) {
    if (blob.stream) {
      var rd = blob.stream().getReader(), crc = 0;
      return (function pump() { return rd.read().then(function (r) { if (r.done) { return crc; } crc = Z().crc32(r.value, crc); return pump(); }); })();
    }
    return blob.arrayBuffer().then(function (b) { return Z().crc32(new Uint8Array(b)); });
  }

  /* ======================================================================
     Export
     ====================================================================== */
  function collect(onProgress) {
    onProgress = onProgress || noop;
    var files = [], blobs = [], counts = {}, n = 0, bytes = 0;
    function addBlob(b) { var p = BK().blobPath(++n); blobs.push({ path: p, blob: b }); return p; }
    function addText(name, text) { var u = Z().enc.encode(text); files.push({ name: name, data: u, size: u.length, crc: Z().crc32(u) }); bytes += u.length; }
    return storesNow().then(function (stores) {
      return stores.reduce(function (p, s) {
        return p.then(function () {
          onProgress('Reading ' + BK().LABELS[s].toLowerCase() + '…', 0);
          return DHA.db.getAll(s).then(function (recs) { counts[s] = recs.length; addText('data/' + s + '.json', BK().encodeStore(recs, addBlob)); });
        });
      }, Promise.resolve()).then(function () { return stores; });
    }).then(function (stores) {
      var i = 0;
      return blobs.reduce(function (p, b) {
        return p.then(function () {
          if (++i % 20 === 0 || i === blobs.length) { onProgress('Checking pictures and files (' + i + ' of ' + blobs.length + ')…', i / Math.max(1, blobs.length)); }
          return streamCrc(b.blob).then(function (crc) { files.push({ name: b.path, data: b.blob, size: b.blob.size, crc: crc }); bytes += b.blob.size; });
        });
      }, Promise.resolve()).then(function () { return stores; });
    }).then(function (stores) {
      addText('settings.json', JSON.stringify(readLocal()));
      var manifest = { format: BK().FORMAT, formatVersion: BK().VERSION, app: 'DHA Estate Studio', appVersion: DHA.VERSION, appStage: DHA.STAGE, createdAt: Date.now(), dbVersion: DHA.db.version, stores: stores, counts: counts, blobCount: blobs.length, dataBytes: bytes };
      var mu = Z().enc.encode(JSON.stringify(manifest, null, 1));
      files.unshift({ name: BK().MANIFEST, data: mu, size: mu.length, crc: Z().crc32(mu) });
      onProgress('Packing the file…', 1);
      var built = Z().build(files, new Date());   // may throw a plain-language error (size limits)
      var blob = new Blob(built.parts, { type: 'application/zip' });
      var d = new Date(), pad = function (x) { return ('0' + x).slice(-2); };
      var name = 'DHA-Estate-Studio-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.zip';
      /* Read the finished file back and check every entry, as an import would. A backup that cannot be read is never offered. */
      onProgress('Verifying the finished backup…', 0);
      var rd = Z().blobReader(blob);
      return Z().read(rd).then(function (entries) {
        if (entries.length !== files.length) { throw appError('The backup file was not written completely. Nothing was saved. Please try again.', 'unknown'); }
        return Z().verifyAll(rd, entries, function (f) { onProgress('Verifying the finished backup…', f); });
      }).then(function (failed) {
        if (failed.length) { throw appError('The backup could not be verified (' + failed.length + ' file(s) did not read back correctly), so it was not offered. Please try again.', 'unknown'); }
        return { blob: blob, name: name, counts: counts, bytes: blob.size, manifest: manifest };
      });
    });
  }

  /* ======================================================================
     Validate (nothing is changed)
     ====================================================================== */
  function inspect(file, onProgress) {
    onProgress = onProgress || noop;
    var rep = { ok: false, errors: [], warnings: [], manifest: null, data: {}, settings: {}, counts: {}, ignored: [], bytes: file.size, name: file.name || 'backup' };
    function fail(msg) { rep.errors.push(msg); return rep; }
    var rd = Z().blobReader(file), byName = {};
    onProgress('Reading the file list…', 0);
    return Z().read(rd).then(function (entries) {
      if (entries.length > 20000 + 20) { return fail('This backup lists an unreasonable number of files.'); }
      entries.forEach(function (e) { byName[e.name] = e; });
      var strange = entries.filter(function (e) { return !BK().okName(e.name); });
      if (strange.length) { return fail('The ZIP contains files a backup never has (for example "' + String(strange[0].name).slice(0, 60) + '"). It was not made by the studio, so it will not be restored.'); }
      if (!byName[BK().MANIFEST]) { return fail('The ZIP has no manifest.json, so it is not a DHA Estate Studio backup.'); }
      onProgress('Checking every file…', 0);
      return Z().verifyAll(rd, entries, function (f) { onProgress('Checking every file…', f); }).then(function (failed) {
        if (failed.length) { return fail(failed.length + ' file(s) inside the backup are damaged or incomplete (for example ' + failed.slice(0, 3).join(', ') + '). The download or copy was probably interrupted. Nothing was changed.'); }
        return readParts(rd, file, entries, byName, rep);
      });
    }).catch(function (e) {
      if (rep.errors.length === 0) { rep.errors.push(e && e.zip ? e.message : 'This file could not be read as a backup. ' + ((e && e.message) || '')); }
      return rep;
    }).then(function (r) { r.ok = r.errors.length === 0; return r; });
  }

  function readText(rd, e, limit) {
    if (e.size > limit) { return Promise.reject(Object.assign(new Error('"' + e.name + '" is too large to be read safely.'), { zip: true })); }
    return rd.read(e.dataOffset, e.size).then(function (b) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (x) { throw Object.assign(new Error('"' + e.name + '" is not valid text.'), { zip: true }); } });
  }

  function readParts(rd, file, entries, byName, rep) {
    return readText(rd, byName[BK().MANIFEST], 5 * 1024 * 1024).then(function (txt) {
      var m; try { m = JSON.parse(txt); } catch (e) { rep.errors.push('manifest.json is not valid, so the backup cannot be understood.'); return rep; }
      var chk = BK().checkManifest(m, { dbVersion: DHA.db.version });
      rep.errors = rep.errors.concat(chk.errors); rep.warnings = rep.warnings.concat(chk.warnings); rep.manifest = m;
      if (rep.errors.length) { return rep; }
      return storesNow().then(function (known) {
        var names = entries.map(function (e) { return e.name; }), dataNames = names.filter(function (x) { return /^data\//.test(x); });
        function resolveBlob(path, type) { var e = byName[path]; return e ? file.slice(e.dataOffset, e.dataOffset + e.size, type || '') : null; }
        return db_keyPaths().then(function (kp) {
          return dataNames.reduce(function (p, nm) {
            return p.then(function () {
              var store = /^data\/([A-Za-z]+)\.json$/.exec(nm)[1];
              if (BK().STORES.indexOf(store) < 0 || known.indexOf(store) < 0) { rep.ignored.push(store); return null; }
              return readText(rd, byName[nm], BK().MAX_JSON).then(function (t) {
                var dec; try { dec = BK().decodeStore(t, resolveBlob); } catch (e) { rep.errors.push('The "' + BK().LABELS[store] + '" part of the backup is damaged (' + (e && e.message) + ').'); return null; }
                var key = kp[store], seen = {}, dups = 0, noKey = 0;
                dec.records.forEach(function (r) { var k = r[key]; if (typeof k !== 'string' || !k) { noKey++; } else if (seen[k]) { dups++; } else { seen[k] = 1; } });
                if (noKey) { rep.errors.push(noKey + ' item(s) in "' + BK().LABELS[store] + '" have no identifier, so the backup is damaged.'); }
                if (dups) { rep.errors.push(dups + ' item(s) in "' + BK().LABELS[store] + '" appear twice, so the backup is damaged.'); }
                if (dec.missing.length) { rep.errors.push('"' + BK().LABELS[store] + '" refers to ' + dec.missing.length + ' picture/file(s) that are not in the backup.'); }
                var want = m.counts[store]; if (typeof want === 'number' && want !== dec.records.length) { rep.errors.push('"' + BK().LABELS[store] + '" should hold ' + want + ' item(s) but holds ' + dec.records.length + '.'); }
                rep.data[store] = dec.records; rep.counts[store] = dec.records.length;
              });
            });
          }, Promise.resolve());
        }).then(function () {
          Object.keys(m.counts).forEach(function (s) { if (m.counts[s] > 0 && !(s in rep.data) && rep.ignored.indexOf(s) < 0) { rep.errors.push('The manifest lists ' + m.counts[s] + ' item(s) of "' + s + '" but their file is missing.'); } });
          if (rep.ignored.length) { rep.warnings.push('This backup holds data this version does not know (' + rep.ignored.join(', ') + '). It will be ignored.'); }
          rep.warnings = rep.warnings.concat(BK().checkLinks(rep.data));
          if (byName['settings.json']) {
            return readText(rd, byName['settings.json'], 20 * 1024 * 1024).then(function (t) {
              try { var s = JSON.parse(t); if (s && typeof s === 'object' && !Array.isArray(s)) { Object.keys(s).forEach(function (k) { if (BK().keepSetting(k)) { rep.settings[k] = s[k]; } }); } else { rep.warnings.push('The saved preferences in this backup could not be read; they will be skipped.'); } }
              catch (e) { rep.warnings.push('The saved preferences in this backup could not be read; they will be skipped.'); }
            });
          }
          return null;
        });
      });
    }).then(function () { return rep; });
  }
  function db_keyPaths() { return DHA.db.keyPaths(); }

  /* ======================================================================
     Restore
     ====================================================================== */
  /* mode: 'replace' | 'merge'. Resolves a summary { mode, stores: { name: { added, skipped, replaced } }, settings: { added, skipped } }. */
  function restore(rep, mode) {
    if (!rep || !rep.ok) { return Promise.reject(appError('This backup did not pass validation, so it cannot be restored.')); }
    mode = mode === 'merge' ? 'merge' : 'replace';
    return storesNow().then(function (known) {
      var summary = { mode: mode, stores: {}, settings: { added: 0, skipped: 0 } };
      var existing = {}, getKeys = mode === 'merge'
        ? known.reduce(function (p, s) { return p.then(function () { return DHA.db.getAllKeys(s).then(function (k) { existing[s] = {}; k.forEach(function (x) { existing[s][x] = 1; }); }); }); }, Promise.resolve())
        : Promise.resolve();
      return getKeys.then(function () { return db_keyPaths(); }).then(function (kp) {
        var plan = {};
        known.forEach(function (s) {
          var recs = rep.data[s] || [];
          if (mode === 'replace') { plan[s] = recs; summary.stores[s] = { added: recs.length, skipped: 0 }; }
          else {
            var fresh = recs.filter(function (r) { return !existing[s][r[kp[s]]]; });
            plan[s] = fresh; summary.stores[s] = { added: fresh.length, skipped: recs.length - fresh.length };
          }
        });
        var touch = known.filter(function (s) { return mode === 'replace' || plan[s].length; });
        var write = touch.length ? DHA.db.run(touch, 'readwrite', function (tx) {
          touch.forEach(function (s) { var os = tx.objectStore(s); if (mode === 'replace') { os.clear(); } plan[s].forEach(function (r) { os.put(r); }); });
        }) : Promise.resolve();
        return write.then(function () {
          /* Stored data is in. Now the preferences (LocalStorage): replace overwrites, merge only fills gaps. */
          Object.keys(rep.settings).forEach(function (k) {
            var has = false; try { has = window.localStorage.getItem(PREFIX + k) !== null; } catch (e) { has = false; }
            if (mode === 'merge' && has) { summary.settings.skipped++; return; }
            if (DHA.settings.set(k, rep.settings[k])) { summary.settings.added++; } else { summary.settings.skipped++; }
          });
          if (mode === 'replace') {   // preferences that the backup does not have are cleared so they cannot point at data that is gone
            localKeys(function (k) { return BK().keepSetting(k) && !(k in rep.settings); }).forEach(function (k) { DHA.settings.remove(k); });
          }
          return summary;
        });
      });
    });
  }

  /* ======================================================================
     Clear local data
     scope 'data'       : properties, photos, maps, regions, designs, advertisements and drafts. Brand settings, logos and preferences stay.
     scope 'everything' : all of the above and the brand, logos and remembered choices. The theme stays.
     ====================================================================== */
  function clearLocal(scope) {
    return storesNow().then(function (known) {
      var stores = scope === 'everything' ? known : known.filter(function (s) { return s !== 'settings'; });
      return DHA.db.run(stores, 'readwrite', function (tx) { stores.forEach(function (s) { tx.objectStore(s).clear(); }); }).then(function () {
        var keys = scope === 'everything' ? localKeys(function (k) { return BK().DEVICE_KEYS.indexOf(k) < 0 || k === 'backup.last'; }) : localKeys(function (k) { return /^(draft\.|editor\.draft\.)/.test(k); });
        keys.forEach(function (k) { DHA.settings.remove(k); });
        return { stores: stores, keys: keys.length };
      });
    });
  }

  function countsNow() {
    return storesNow().then(function (known) {
      var o = {}; return known.reduce(function (p, s) { return p.then(function () { return DHA.db.count(s).then(function (n) { o[s] = n; }); }); }, Promise.resolve()).then(function () { return o; });
    });
  }

  function lastBackup() { var l = DHA.settings.get('backup.last', null); return l && typeof l.at === 'number' ? l : null; }

  DHA.backup = { collect: collect, inspect: inspect, restore: restore, clearLocal: clearLocal, counts: countsNow, last: lastBackup };

  /* ======================================================================
     Screen
     ====================================================================== */
  /* A confirmation that needs a word typed. Resolves { yes, choice }: yes only for the exact word; choice is the value of the radio chosen inside the dialog. */
  function typedConfirm(o) {
    return new Promise(function (resolve) {
      var uid = 'tc' + Date.now().toString(36), d = document.createElement('dialog');
      d.className = 'dialog'; d.setAttribute('aria-labelledby', uid + 't');
      d.innerHTML = '<form method="dialog" class="dialog-body"><h2 class="dialog-title" id="' + uid + 't">' + esc(o.title) + '</h2>' +
        '<div class="dialog-msg">' + o.html + '</div>' +
        '<div class="field" style="margin-top:14px"><label for="' + uid + 'i">Type <strong>' + esc(o.word) + '</strong> to confirm</label><input class="input" id="' + uid + 'i" autocomplete="off" spellcheck="false"></div>' +
        '<div class="dialog-actions"><button type="submit" value="cancel" class="btn btn-outline">Cancel</button><button type="submit" value="ok" class="btn btn-danger" disabled>' + esc(o.confirmText) + '</button></div></form>';
      document.body.appendChild(d);
      var input = d.querySelector('#' + uid + 'i'), go = d.querySelector('[value="ok"]');
      input.addEventListener('input', function () { go.disabled = input.value.trim() !== o.word; });
      d.addEventListener('close', function () {
        var yes = d.returnValue === 'ok' && input.value.trim() === o.word, pick = d.querySelector('input[type="radio"]:checked');
        if (d.parentNode) { d.parentNode.removeChild(d); }
        resolve({ yes: yes, choice: pick ? pick.value : '' });
      });
      d.addEventListener('mousedown', function (e) { if (e.target === d) { d.close('cancel'); } });
      d.showModal(); input.focus();
    });
  }

  function countsList(counts) {
    var items = BK().STORES.filter(function (s) { return counts[s]; }).filter(function (s) { return s !== 'imageFiles' && s !== 'mapFiles' && s !== 'settings'; })
      .map(function (s) { return '<li><strong>' + counts[s] + '</strong> ' + esc(BK().LABELS[s].toLowerCase()) + '</li>'; });
    var files = (counts.imageFiles || 0) + (counts.mapFiles || 0);
    if (files) { items.push('<li><strong>' + files + '</strong> picture and map files</li>'); }
    return items.length ? '<ul class="bk-counts">' + items.join('') + '</ul>' : '<p class="card-sub" style="margin-top:10px">Nothing is stored on this device yet.</p>';
  }

  DHA.views.backup = function (root) {
    var alive = true, picked = null, busy = false;
    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Backup &amp; restore</div><h1 id="viewTitle" tabindex="-1">Keep your data safe</h1>' +
      '<p>Everything lives in this browser on this computer. A backup is one file you can keep elsewhere. If the browser data is cleared or the computer is replaced, the backup brings it all back.</p></div></div>' +
      '<div class="bk-grid">' +

      '<section class="card card-pad" aria-labelledby="bkExT"><div class="bk-row"><div><h2 class="card-title" id="bkExT">Export a complete backup</h2>' +
      '<div class="card-sub">Properties, photos, DHA maps, cropped regions, advertisements and hand edits, templates, brand settings and your logo, and saved preferences. Drafts that were never saved are left out. <strong>Private notes are included</strong>, so keep the file somewhere private.</div></div>' +
      '<button type="button" class="btn btn-gold" id="bkExport">' + DHA.icon('download', 16) + 'Export backup</button></div>' +
      '<div id="bkCounts"></div><p class="card-sub" id="bkLast" style="margin-top:12px"></p>' +
      '<div class="bk-progress" id="bkExBar" hidden><span></span></div><p class="card-sub" id="bkExMsg" aria-live="polite" style="margin-top:8px"></p><div id="bkExDone"></div></section>' +

      '<section class="card card-pad" aria-labelledby="bkRsT"><div class="bk-row"><div><h2 class="card-title" id="bkRsT">Validate and restore a backup</h2>' +
      '<div class="card-sub">Choose a backup file. It is checked first, completely, and nothing changes until you confirm.</div></div>' +
      '<div><label class="btn btn-outline" for="bkFile">' + DHA.icon('upload', 16) + 'Choose backup file…</label><input type="file" id="bkFile" accept=".zip,application/zip" class="sr-only"></div></div>' +
      '<div class="bk-progress" id="bkRsBar" hidden><span></span></div><p class="card-sub" id="bkRsMsg" aria-live="polite" style="margin-top:8px"></p>' +
      '<div id="bkReport"></div><div id="bkRestoreBox" hidden>' +
      '<div class="bk-modes" role="radiogroup" aria-label="How to restore">' +
      '<label class="bk-mode"><input type="radio" name="bkMode" value="merge" checked><div><strong>Merge: add what is missing</strong><span>Items already on this device are kept untouched. Only items that are not here yet are added from the backup.</span></div></label>' +
      '<label class="bk-mode"><input type="radio" name="bkMode" value="replace"><div><strong>Replace: make this device match the backup</strong><span>Everything currently stored here is deleted and replaced by the backup. You will be offered a safety backup first.</span></div></label></div>' +
      '<div style="margin-top:14px"><button type="button" class="btn btn-gold" id="bkRestore">' + DHA.icon('rotate-ccw', 16) + 'Restore this backup</button></div></div>' +
      '<div id="bkRestoreDone"></div></section>' +

      '<section class="card card-pad bk-danger" aria-labelledby="bkClT"><div class="bk-row"><div><h2 class="card-title" id="bkClT">Clear local data</h2>' +
      '<div class="card-sub">Deletes data stored by the studio in this browser. This cannot be undone. You will see what will be deleted and must type a word to confirm.</div></div>' +
      '<button type="button" class="btn btn-danger" id="bkClear">' + DHA.icon('trash-2', 16) + 'Clear local data…</button></div></section>' +

      '<section class="card card-pad" aria-labelledby="bkStT"><h2 class="card-title" id="bkStT">Storage on this device</h2><p class="card-sub" id="bkStore" style="margin-top:6px">Checking…</p>' +
      '<p class="card-sub" style="margin-top:8px">Backups are ZIP files, not compressed, so a backup is about as large as your photos and maps together. A backup larger than 4 GB cannot be made. If you ever get that far, delete photos or maps you no longer need first.</p></section>' +
      '</div>';

    var $ = function (s) { return DHA.$(s, root); };
    function bar(id, f) { var b = $(id); b.hidden = f == null; if (f != null) { b.firstChild.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; } }

    function refreshTop() {
      countsNow().then(function (c) { if (alive) { $('#bkCounts').innerHTML = countsList(c); } }, function () { if (alive) { $('#bkCounts').innerHTML = ''; } });
      var l = lastBackup();
      $('#bkLast').textContent = l ? 'Last backup made from this screen: ' + new Date(l.at).toLocaleString() + ' (' + DHA.timeAgo(l.at) + '), ' + DHA.formatBytes(l.bytes) + '.' : 'No backup has been made from this screen yet.';
      DHA.storage.estimate().then(function (e) {
        if (!alive) { return; }
        $('#bkStore').textContent = e ? DHA.formatBytes(e.usage) + ' used of about ' + DHA.formatBytes(e.quota) + ' the browser allows for this site.' : 'Your browser does not report storage usage.';
      });
    }

    /* ---------- export ---------- */
    $('#bkExport').addEventListener('click', function () { doExport(); });
    function doExport() {
      if (busy) { return Promise.resolve(null); }
      busy = true; $('#bkExport').disabled = true; $('#bkExDone').innerHTML = ''; $('#bkExMsg').textContent = 'Starting…'; bar('#bkExBar', 0);
      return collect(function (msg, f) { if (alive) { $('#bkExMsg').textContent = msg; bar('#bkExBar', f); } }).then(function (r) {
        DHA.exporter.download(r.blob, r.name);
        DHA.settings.set('backup.last', { at: Date.now(), bytes: r.bytes, file: r.name });
        if (alive) {
          bar('#bkExBar', null); $('#bkExMsg').textContent = '';
          $('#bkExDone').innerHTML = '<div class="bk-report is-ok"><h3>' + DHA.icon('circle-check', 16) + ' Backup ready: ' + esc(r.name) + ' (' + esc(DHA.formatBytes(r.bytes)) + ')</h3>' +
            '<div>Read back and checked after it was made. Your browser saved it to its download folder: the studio cannot see where that is. <strong>Move the file to a safe place</strong> such as a USB drive or cloud storage. A backup stored only on this computer does not protect you if the computer fails.</div>' +
            '<div><button type="button" class="btn btn-outline btn-sm" id="bkAgain">' + DHA.icon('download', 14) + 'Download again</button></div></div>';
          var again = $('#bkAgain'); if (again) { again.addEventListener('click', function () { DHA.exporter.download(r.blob, r.name); }); }
          refreshTop();
        }
        return r;
      }).catch(function (e) {
        if (alive) { bar('#bkExBar', null); $('#bkExMsg').textContent = ''; $('#bkExDone').innerHTML = '<div class="bk-report is-bad"><h3>The backup was not made</h3><div>' + esc((e && e.userMessage) || (e && e.message) || 'Something went wrong while making the backup.') + ' Your data on this device was not changed.</div></div>'; }
        return null;
      }).then(function (r) { busy = false; if (alive) { $('#bkExport').disabled = false; } return r; });
    }

    /* ---------- choose and validate ---------- */
    $('#bkFile').addEventListener('change', function () {
      var f = $('#bkFile').files && $('#bkFile').files[0]; $('#bkFile').value = '';
      if (!f || busy) { return; }
      busy = true; picked = null; $('#bkRestoreBox').hidden = true; $('#bkReport').innerHTML = ''; $('#bkRestoreDone').innerHTML = ''; bar('#bkRsBar', 0); $('#bkRsMsg').textContent = 'Checking ' + f.name + '…';
      inspect(f, function (msg, fr) { if (alive) { $('#bkRsMsg').textContent = msg; bar('#bkRsBar', fr); } }).then(function (rep) {
        if (!alive) { return; }
        bar('#bkRsBar', null); $('#bkRsMsg').textContent = ''; picked = rep.ok ? rep : null;
        var m = rep.manifest, head;
        if (rep.ok) { head = '<h3>' + DHA.icon('circle-check', 16) + ' This backup is valid</h3><div>' + esc(rep.name) + ' &middot; ' + esc(DHA.formatBytes(rep.bytes)) + (m && m.createdAt ? ' &middot; made ' + esc(new Date(m.createdAt).toLocaleString()) : '') + (m && m.appVersion ? ' &middot; studio v' + esc(String(m.appVersion).slice(0, 12)) : '') + '. Every file was read and its checksum matched.</div>' + countsList(rep.counts); }
        else { head = '<h3>' + DHA.icon('circle-alert', 16) + ' This file cannot be restored</h3><ul>' + rep.errors.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div>Nothing on this device was changed.</div>'; }
        var warn = rep.ok && rep.warnings.length ? '<div><strong>Notes</strong></div><ul>' + rep.warnings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
        $('#bkReport').innerHTML = '<div class="bk-report ' + (rep.ok ? 'is-ok' : 'is-bad') + '">' + head + warn + '</div>';
        $('#bkRestoreBox').hidden = !rep.ok;
      }).catch(function () { if (alive) { bar('#bkRsBar', null); $('#bkRsMsg').textContent = ''; $('#bkReport').innerHTML = '<div class="bk-report is-bad"><h3>The file could not be checked</h3><div>Something went wrong while reading it. Nothing was changed.</div></div>'; } })
        .then(function () { busy = false; });
    });

    /* ---------- restore ---------- */
    function storageNote(bytes) {
      return DHA.storage.estimate().then(function (e) { return e && e.quota && (e.quota - e.usage) < bytes * 1.1 ? ' The browser reports only ' + DHA.formatBytes(Math.max(0, e.quota - e.usage)) + ' of free space for this site, so this may not fit. If it does not, nothing is changed.' : ''; });
    }
    $('#bkRestore').addEventListener('click', function () {
      if (!picked || busy) { return; }
      var rep = picked, mode = (DHA.$('input[name="bkMode"]:checked', root) || {}).value === 'replace' ? 'replace' : 'merge';
      countsNow().then(function (cur) {
        var total = Object.keys(cur).reduce(function (a, s) { return a + (s === 'settings' ? 0 : cur[s]); }, 0), bkTotal = Object.keys(rep.counts).reduce(function (a, s) { return a + (s === 'settings' ? 0 : rep.counts[s]); }, 0);
        return storageNote(rep.bytes).then(function (note) {
          if (mode === 'merge') {
            return DHA.confirm({ title: 'Merge this backup into the studio?', message: 'Items from the backup that are not on this device yet will be added. Nothing that is already here is changed or deleted.' + note, confirmText: 'Merge', cancelText: 'Cancel' });
          }
          var ask = total ? DHA.confirm({ title: 'Make a safety backup first?', message: 'Replace deletes the ' + total + ' item(s) currently stored here. A backup of the current data lets you undo this. ' + (lastBackup() ? 'Your last backup from this screen was ' + DHA.timeAgo(lastBackup().at).toLowerCase() + '.' : 'You have not made a backup from this screen yet.'), confirmText: 'Download a safety backup', cancelText: 'Skip' }) : Promise.resolve(false);
          return ask.then(function (want) { return want ? doExport().then(function (r) { return r ? true : null; }) : true; }).then(function (go) {
            if (!go) { return false; }
            return DHA.confirm({ title: 'Replace everything on this device?', message: 'The ' + total + ' item(s) stored here now will be deleted and replaced by the ' + bkTotal + ' item(s) in the backup. This cannot be undone.' + note, confirmText: 'Replace everything', cancelText: 'Cancel', danger: true });
          });
        });
      }).then(function (yes) {
        if (!yes) { return null; }
        busy = true; $('#bkRestore').disabled = true; bar('#bkRsBar', 0.3); $('#bkRsMsg').textContent = (mode === 'merge' ? 'Merging' : 'Replacing') + '…';
        return restore(rep, mode).then(function (sum) { return sum; }, function (e) {
          $('#bkRestoreDone').innerHTML = '<div class="bk-report is-bad"><h3>The backup was not restored</h3><div>' + esc((e && e.userMessage) || (e && e.message) || 'Something went wrong.') + ' ' + (e && e.kind === 'quota' ? 'There was not enough storage space. ' : '') + 'Your existing data was not changed.</div></div>';
          return null;
        });
      }).then(function (sum) {
        busy = false; if (!alive) { return; }
        bar('#bkRsBar', null); $('#bkRsMsg').textContent = ''; $('#bkRestore').disabled = false;
        if (!sum) { return; }
        var rows = Object.keys(sum.stores).filter(function (s) { return s !== 'imageFiles' && s !== 'mapFiles' && s !== 'settings' && (sum.stores[s].added || sum.stores[s].skipped); }).map(function (s) {
          var r = sum.stores[s]; return '<li><strong>' + esc(BK().LABELS[s]) + ':</strong> ' + r.added + ' ' + (sum.mode === 'merge' ? 'added' : 'restored') + (r.skipped ? ', ' + r.skipped + ' already here (kept)' : '') + '</li>';
        });
        $('#bkRestoreDone').innerHTML = '<div class="bk-report is-ok"><h3>' + DHA.icon('circle-check', 16) + ' ' + (sum.mode === 'merge' ? 'Backup merged' : 'Backup restored') + '</h3><ul>' + rows.join('') + '</ul>' +
          '<div>Preferences: ' + sum.settings.added + ' applied' + (sum.settings.skipped ? ', ' + sum.settings.skipped + ' kept as they were' : '') + '.</div>' +
          '<div><button type="button" class="btn btn-gold btn-sm" id="bkReload">Reload the studio</button></div></div>';
        $('#bkReload').addEventListener('click', function () { location.hash = '#/dashboard'; location.reload(); });
        $('#bkRestoreBox').hidden = true; $('#bkReport').innerHTML = ''; picked = null;
        DHA.applyBrand && DHA.applyBrand(); refreshTop();
        DHA.toast(sum.mode === 'merge' ? 'Backup merged' : 'Backup restored', 'Reload the studio so every screen shows the restored data.', 'success');
      });
    });

    /* ---------- clear local data ---------- */
    $('#bkClear').addEventListener('click', function () {
      if (busy) { return; }
      countsNow().then(function (cur) {
        var total = Object.keys(cur).reduce(function (a, s) { return a + (s === 'settings' ? 0 : cur[s]); }, 0), l = lastBackup();
        var html = '<p>' + (total ? 'This deletes <strong>' + total + '</strong> item(s) stored by the studio in this browser:' : 'Nothing is stored yet, but this resets what the studio remembers.') + '</p>' + countsList(cur) +
          '<div class="bk-modes" role="radiogroup" aria-label="What to clear"><label class="bk-mode"><input type="radio" name="clrScope" value="data" checked><div><strong>My data only</strong><span>Properties, photos, maps, designs and drafts. Brand settings, your logo and preferences stay.</span></div></label>' +
          '<label class="bk-mode"><input type="radio" name="clrScope" value="everything"><div><strong>Everything</strong><span>Also the brand settings, your logo and remembered choices. The light/dark theme stays.</span></div></label></div>' +
          '<p style="margin-top:12px">' + (l ? 'Your last backup from this screen was ' + esc(DHA.timeAgo(l.at).toLowerCase()) + '.' : '<strong>You have not made a backup from this screen yet.</strong>') + ' This cannot be undone.</p>';
        return typedConfirm({ title: 'Clear local data?', html: html, word: 'DELETE', confirmText: 'Delete now' });
      }).then(function (r) {
        if (!r || !r.yes) { return null; }
        busy = true;
        return clearLocal(r.choice === 'everything' ? 'everything' : 'data').then(function (res) { return { scope: r.choice, res: res }; }, function (e) {
          DHA.toast('Nothing was deleted', (e && e.userMessage) || 'Something went wrong while clearing. Your data is unchanged.', 'error'); return null;
        });
      }).then(function (out) {
        busy = false; if (!out) { return; }
        DHA.applyBrand && DHA.applyBrand();
        if (alive) {
          $('#bkRestoreDone').innerHTML = '<div class="bk-report is-ok"><h3>' + DHA.icon('circle-check', 16) + ' Local data cleared</h3><div>' + (out.scope === 'everything' ? 'Everything, including brand settings, was cleared.' : 'Your data was cleared. Brand settings and preferences were kept.') + '</div>' +
            '<div><button type="button" class="btn btn-gold btn-sm" id="bkReload2">Reload the studio</button></div></div>';
          $('#bkReload2').addEventListener('click', function () { location.hash = '#/dashboard'; location.reload(); });
          refreshTop();
        }
        DHA.toast('Local data cleared', 'Reload the studio so every screen starts clean.', 'success');
      });
    });

    refreshTop();
    var obs = new MutationObserver(function () { if (!root.querySelector('.bk-grid')) { alive = false; obs.disconnect(); } });
    obs.observe(root, { childList: true });
  };
})();
