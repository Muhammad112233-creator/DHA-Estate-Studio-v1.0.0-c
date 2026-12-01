/* ==========================================================================
   DHA Estate Studio - database.js
   A small, dependency-free IndexedDB layer.

   - Versioned: each entry in MIGRATIONS upgrades the database by one version.
     Never edit an old migration; add a new one at the end instead.
   - Every write resolves only after the transaction has completed, so a
     resolved promise means the data is really stored.
   - Failures are classified (quota, blocked storage, newer data, other) and
     carry a plain-language message in `error.userMessage`.
   - Nothing is ever deleted unless a caller explicitly asks for it.

   createDatabase(name, migrations) builds an independent database, which is
   how the migration path is tested. DHA.db is the app's own instance.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});

  var MESSAGES = {
    quota: 'Your device is out of storage space. Free some space or remove items you no longer need, then try again.',
    unavailable: 'Browser storage is not available here. Private or incognito windows and some privacy settings block it. Open the studio in a normal browser window.',
    version: 'This data was written by a newer version of the studio. Reload the page, or use the latest version.',
    blocked: 'Another tab is using an older version of the studio. Close the other tabs and reload this page.',
    notfound: 'That item no longer exists.',
    exists: 'An item with the same identifier already exists, so nothing was changed.',
    unknown: 'Something went wrong while reading or saving your data. Please try again.'
  };

  function classify(err) {
    var name = err && err.name;
    if (name === 'QuotaExceededError' || (err && err.code === 22)) { return 'quota'; }
    if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotSupportedError' || name === 'UnknownError') { return 'unavailable'; }
    if (name === 'VersionError') { return 'version'; }
    if (name === 'DHABlocked') { return 'blocked'; }
    if (name === 'NotFoundError') { return 'notfound'; }
    if (name === 'ConstraintError') { return 'exists'; }
    return 'unknown';
  }

  function wrap(err, forcedKind) {
    if (err && err.name === 'DHADatabaseError') { return err; }
    var kind = forcedKind || classify(err);
    var e = new Error((err && err.message) || MESSAGES[kind]);
    e.name = 'DHADatabaseError';
    e.kind = kind;
    e.userMessage = MESSAGES[kind];
    e.cause = err;
    return e;
  }

  function makeId() {
    try {
      if (window.crypto && window.crypto.randomUUID) { return window.crypto.randomUUID(); }
    } catch (e) { /* fall through */ }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ---------------- Factory ---------------- */
  function createDatabase(name, migrations) {
    var version = migrations.length;
    var dbPromise = null;
    var api = { name: name, version: version, onVersionChange: null, onBlocked: null, makeId: makeId };

    function open() {
      if (dbPromise) { return dbPromise; }
      dbPromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(wrap(new Error('IndexedDB is not supported'), 'unavailable')); return; }
        var req;
        try { req = window.indexedDB.open(name, version); }
        catch (e) { reject(wrap(e)); return; }

        req.onupgradeneeded = function (ev) {
          var db = req.result;
          var tx = req.transaction;
          try {
            for (var v = ev.oldVersion; v < migrations.length; v++) { migrations[v](db, tx, ev.oldVersion); }
          } catch (e) {
            // aborting the upgrade leaves the previous version untouched
            try { tx.abort(); } catch (e2) { /* already aborted */ }
            reject(wrap(e));
          }
        };
        req.onsuccess = function () {
          var db = req.result;
          db.onversionchange = function () {
            db.close();
            dbPromise = null;
            if (typeof api.onVersionChange === 'function') { api.onVersionChange(); }
          };
          db.onclose = function () { dbPromise = null; };
          resolve(db);
        };
        req.onerror = function () { reject(wrap(req.error)); };
        req.onblocked = function () {
          if (typeof api.onBlocked === 'function') { api.onBlocked(); }
        };
      });
      dbPromise.catch(function () { dbPromise = null; }); // allow a later retry
      return dbPromise;
    }

    /* Runs `work(tx)` inside one transaction. `work` may return an IDBRequest,
       an array of IDBRequests, or any value. Resolves after the commit. */
    function run(storeNames, mode, work) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx;
          try { tx = db.transaction(storeNames, mode); }
          catch (e) { reject(wrap(e)); return; }
          var out;
          tx.oncomplete = function () {
            if (typeof IDBRequest !== 'undefined' && out instanceof IDBRequest) { resolve(out.result); }
            else if (Array.isArray(out)) { resolve(out.map(function (r) { return (typeof IDBRequest !== 'undefined' && r instanceof IDBRequest) ? r.result : r; })); }
            else { resolve(out); }
          };
          tx.onabort = function () { reject(wrap(tx.error || new Error('The save was cancelled'))); };
          // A failed request aborts the transaction (no preventDefault), so onabort reports it
          // and nothing is ever half-written or reported as saved.
          try { out = work(tx); }
          catch (e) { try { tx.abort(); } catch (e2) { /* ignore */ } reject(wrap(e)); }
        });
      });
    }

    api.open = open;
    api.run = run; // multi-store transactions, e.g. a map record and its file together
    api.get = function (store, key) { return run(store, 'readonly', function (tx) { return tx.objectStore(store).get(key); }); };
    api.getAll = function (store) { return run(store, 'readonly', function (tx) { return tx.objectStore(store).getAll(); }); };
    api.getAllFromIndex = function (store, index, query) {
      return run(store, 'readonly', function (tx) { return tx.objectStore(store).index(index).getAll(query); });
    };
    api.getAllKeys = function (store) { return run(store, 'readonly', function (tx) { return tx.objectStore(store).getAllKeys(); }); };
    api.keyPaths = function () {
      return api.storeNames().then(function (names) { return run(names, 'readonly', function (tx) { var o = {}; names.forEach(function (n) { o[n] = tx.objectStore(n).keyPath; }); return o; }); });
    };
    api.count = function (store) { return run(store, 'readonly', function (tx) { return tx.objectStore(store).count(); }); };
    api.put = function (store, record) { return run(store, 'readwrite', function (tx) { return tx.objectStore(store).put(record); }); };
    api.add = function (store, record) { return run(store, 'readwrite', function (tx) { return tx.objectStore(store).add(record); }); };
    api.putMany = function (store, records) {
      return run(store, 'readwrite', function (tx) {
        var s = tx.objectStore(store);
        records.forEach(function (r) { s.put(r); });
      });
    };
    api.remove = function (store, key) { return run(store, 'readwrite', function (tx) { return tx.objectStore(store).delete(key); }); };
    api.clear = function (store) { return run(store, 'readwrite', function (tx) { return tx.objectStore(store).clear(); }); };
    api.storeNames = function () { return open().then(function (db) { return Array.prototype.slice.call(db.objectStoreNames); }); };
    api.indexNames = function (store) {
      return run(store, 'readonly', function (tx) { return Array.prototype.slice.call(tx.objectStore(store).indexNames); });
    };

    api.close = function () {
      if (!dbPromise) { return Promise.resolve(); }
      var p = dbPromise;
      dbPromise = null;
      return p.then(function (db) { db.close(); }, function () { /* never opened */ });
    };
    /* Only ever called by tests or an explicit, confirmed "clear all data". */
    api.destroy = function () {
      return api.close().then(function () {
        return new Promise(function (resolve, reject) {
          var req = window.indexedDB.deleteDatabase(name);
          req.onsuccess = function () { resolve(); };
          req.onerror = function () { reject(wrap(req.error)); };
          req.onblocked = function () { reject(wrap(new Error('blocked'), 'blocked')); };
        });
      });
    };
    return api;
  }

  /* ---------------- Storage health (shared, not per database) ---------------- */
  var storage = {
    supported: function () { return !!(navigator.storage && navigator.storage.estimate); },
    estimate: function () {
      if (!storage.supported()) { return Promise.resolve(null); }
      return navigator.storage.estimate().then(function (e) {
        return { usage: e.usage || 0, quota: e.quota || 0 };
      }, function () { return null; });
    },
    isPersisted: function () {
      if (!(navigator.storage && navigator.storage.persisted)) { return Promise.resolve(null); }
      return navigator.storage.persisted().then(function (p) { return !!p; }, function () { return null; });
    },
    /* Asks the browser not to clear this site's data under storage pressure.
       The browser decides; the answer can be no. */
    persist: function () {
      if (!(navigator.storage && navigator.storage.persist)) { return Promise.resolve(null); }
      return navigator.storage.persist().then(function (p) { return !!p; }, function () { return null; });
    }
  };

  /* ---------------- The app's database ----------------
     Version 1 creates every store the brief lists. Stages 4 to 13 start using
     them one by one; the layout is fixed now so later stages only need to add
     migrations, not redesign storage.

       properties  saved property records (Stage 3)
       images      photo originals and edited versions as Blobs (Stage 6)
       maps        uploaded DHA maps: metadata + thumbnail (Stage 4)
       mapFiles    the original map files as Blobs, one per map (Stage 4, added in v2)
       imageFiles  the photo files as Blobs, one per image record (Stage 6, added in v3)
       regions     cropped map regions, found by [phase, block] (Stage 5)
       templates   user templates / design settings (Stage 7)
       ads         generated advertisements (Stage 9)
       designs     editor documents (Stage 10)
       settings    key/value app settings (Stage 13)                          */
  var MIGRATIONS = [
    function v1(db) {
      var props = db.createObjectStore('properties', { keyPath: 'id' });
      props.createIndex('updatedAt', 'updatedAt');
      props.createIndex('status', 'status');
      props.createIndex('purpose', 'purpose');
      props.createIndex('type', 'type');
      props.createIndex('phase', 'phase');

      var images = db.createObjectStore('images', { keyPath: 'id' });
      images.createIndex('createdAt', 'createdAt');
      images.createIndex('name', 'name');

      var maps = db.createObjectStore('maps', { keyPath: 'id' });
      maps.createIndex('phase', 'phase');
      maps.createIndex('name', 'name');

      var regions = db.createObjectStore('regions', { keyPath: 'id' });
      regions.createIndex('mapId', 'mapId');
      regions.createIndex('phaseBlock', ['phase', 'block']);

      db.createObjectStore('templates', { keyPath: 'id' });

      var ads = db.createObjectStore('ads', { keyPath: 'id' });
      ads.createIndex('propertyId', 'propertyId');
      ads.createIndex('createdAt', 'createdAt');

      var designs = db.createObjectStore('designs', { keyPath: 'id' });
      designs.createIndex('adId', 'adId');

      db.createObjectStore('settings', { keyPath: 'key' });
    },

    /* v2 (Stage 4): original map files live in their own store, keyed by the map id.
       The maps store then holds only light metadata and a thumbnail, so listing the
       library never touches the large files. */
    function v2(db) {
      db.createObjectStore('mapFiles', { keyPath: 'id' });
    },

    /* v3 (Stage 6): image files (originals and rendered edited versions) live in their own
       store, keyed by the image id, so the library list never loads full photos. Edited
       versions point at their original through parentId. */
    function v3(db, tx) {
      db.createObjectStore('imageFiles', { keyPath: 'id' });
      tx.objectStore('images').createIndex('parentId', 'parentId');
    }
  ];

  DHA.createDatabase = createDatabase;
  DHA.dbMigrations = MIGRATIONS;
  DHA.dbMessages = MESSAGES;
  DHA.storage = storage;
  DHA.db = createDatabase('dha-estate-studio', MIGRATIONS);
})();
