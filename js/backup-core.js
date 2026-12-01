/* ==========================================================================
   DHA Estate Studio - backup-core.js  (Stage 13)
   The parts of Backup & Restore that need no page and no database, so they are
   tested in Node:
     - CRC-32 and a small ZIP writer / reader (stored, not compressed; no library)
     - the backup file layout: manifest.json + data/<store>.json + blobs/NNNNNN
     - validation of a backup before anything is restored
   A backup is an ordinary .zip file. Opening it in Windows Explorer shows the JSON files and the
   pictures; nothing in it is hidden or encrypted.
   ========================================================================== */
(function (root) {
  'use strict';
  var DHA = (root.DHA = root.DHA || {});
  var Z = {}, BK = {};
  var enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });

  /* ---------------- CRC-32 ---------------- */
  var TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) { c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } t[n] = c >>> 0; }
    return t;
  })();
  /* crc32(bytes, previous) : pass the previous result to continue over several chunks. */
  Z.crc32 = function (bytes, prev) {
    var c = ~(prev || 0) >>> 0;
    for (var i = 0; i < bytes.length; i++) { c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); }
    return (~c) >>> 0;
  };

  Z.MAX_ENTRIES = 65000;
  Z.MAX_SIZE = 0xfffffffe;   // no ZIP64: a single file or the whole archive must stay below 4 GB

  function dosTime(d) { return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff; }
  function dosDate(d) { return ((Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff; }

  function Writer(len) { this.b = new Uint8Array(len); this.v = new DataView(this.b.buffer); this.o = 0; }
  Writer.prototype.w16 = function (x) { this.v.setUint16(this.o, x, true); this.o += 2; };
  Writer.prototype.w32 = function (x) { this.v.setUint32(this.o, x >>> 0, true); this.o += 4; };
  Writer.prototype.bytes = function (a) { this.b.set(a, this.o); this.o += a.length; };

  /* entries: [{ name, data: Uint8Array | Blob, size, crc }]  (size and crc of the data)
     Returns { parts: [Uint8Array | Blob...], size } in the order they are written; callers join them with `new Blob(parts)`. */
  Z.build = function (entries, date) {
    date = date || new Date();
    if (entries.length > Z.MAX_ENTRIES) { throw new Error('This backup would hold ' + entries.length + ' files, more than the ZIP format used here allows (' + Z.MAX_ENTRIES + ').'); }
    var parts = [], offset = 0, central = [], t = dosTime(date), d = dosDate(date);
    entries.forEach(function (e) {
      var name = enc.encode(e.name);
      if (e.size > Z.MAX_SIZE) { throw new Error('"' + e.name + '" is larger than 4 GB, which this backup format cannot hold.'); }
      var h = new Writer(30 + name.length);
      h.w32(0x04034b50); h.w16(20); h.w16(0x0800); h.w16(0); h.w16(t); h.w16(d); h.w32(e.crc); h.w32(e.size); h.w32(e.size); h.w16(name.length); h.w16(0); h.bytes(name);
      central.push({ name: name, crc: e.crc, size: e.size, offset: offset });
      parts.push(h.b, e.data); offset += h.b.length + e.size;
      if (offset > Z.MAX_SIZE) { throw new Error('The backup would be larger than 4 GB, which this backup format cannot hold. Remove some photos or maps and try again.'); }
    });
    var cdStart = offset, cdSize = 0;
    central.forEach(function (c) {
      var w = new Writer(46 + c.name.length);
      w.w32(0x02014b50); w.w16(20); w.w16(20); w.w16(0x0800); w.w16(0); w.w16(t); w.w16(d); w.w32(c.crc); w.w32(c.size); w.w32(c.size);
      w.w16(c.name.length); w.w16(0); w.w16(0); w.w16(0); w.w16(0); w.w32(0); w.w32(c.offset); w.bytes(c.name);
      parts.push(w.b); cdSize += w.b.length;
    });
    var end = new Writer(22);
    end.w32(0x06054b50); end.w16(0); end.w16(0); end.w16(central.length); end.w16(central.length); end.w32(cdSize); end.w32(cdStart); end.w16(0);
    parts.push(end.b);
    return { parts: parts, size: offset + cdSize + 22 };
  };
  /* Convenience for tests and small archives: all bytes joined. */
  Z.buildBytes = function (files, date) {
    var entries = files.map(function (f) { var b = typeof f.data === 'string' ? enc.encode(f.data) : f.data; return { name: f.name, data: b, size: b.length, crc: Z.crc32(b) }; });
    var r = Z.build(entries, date), out = new Uint8Array(r.size), o = 0;
    r.parts.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  };

  function bad(msg) { var e = new Error(msg); e.zip = true; return e; }

  /* reader: { size, read(offset, length) -> Promise<Uint8Array> }.  Resolves the entry list:
     [{ name, size, crc, dataOffset }] after checking the archive's structure (not the data: see verifyAll). */
  Z.read = function (reader) {
    var size = reader.size;
    if (size < 22) { return Promise.reject(bad('This file is too small to be a backup.')); }
    var tail = Math.min(size, 22 + 65535);
    return reader.read(size - tail, tail).then(function (buf) {
      var dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), at = -1;
      for (var i = buf.length - 22; i >= 0; i--) { if (dv.getUint32(i, true) === 0x06054b50 && i + 22 + dv.getUint16(i + 20, true) === buf.length) { at = i; break; } }
      if (at < 0) { throw bad('This is not a ZIP file, or it is incomplete (the end of the file is missing). A backup that was only partly downloaded looks like this.'); }
      var total = dv.getUint16(at + 10, true), cdSize = dv.getUint32(at + 12, true), cdOffset = dv.getUint32(at + 16, true);
      if (dv.getUint16(at + 4, true) !== 0 || dv.getUint16(at + 6, true) !== 0) { throw bad('Backups split over several files are not supported.'); }
      if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) { throw bad('ZIP64 archives are not supported.'); }
      if (cdOffset + cdSize > size) { throw bad('The file list inside the backup points outside the file, so the file is damaged.'); }
      if (cdSize > 64 * 1024 * 1024) { throw bad('The file list inside the backup is unreasonably large.'); }
      return reader.read(cdOffset, cdSize).then(function (cd) {
        var v = new DataView(cd.buffer, cd.byteOffset, cd.byteLength), p = 0, list = [], seen = {};
        for (var n = 0; n < total; n++) {
          if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) { throw bad('The file list inside the backup is damaged.'); }
          var flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
          var nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
          if (p + 46 + nl + el + cl > cd.length) { throw bad('The file list inside the backup is damaged.'); }
          var name;
          try { name = dec.decode(cd.subarray(p + 46, p + 46 + nl)); } catch (e) { throw bad('A file name inside the backup is not valid text.'); }
          if (flags & 1) { throw bad('Encrypted ZIP files are not supported.'); }
          if (method !== 0) { throw bad('This ZIP file uses compression. Backups made by DHA Estate Studio are not compressed, so this file was not made by the studio (or was re-saved by another program).'); }
          if (csize !== usize || csize === 0xffffffff) { throw bad('A file inside the backup has inconsistent sizes.'); }
          if (seen[name]) { throw bad('The backup lists "' + name + '" twice.'); }
          seen[name] = 1;
          var dataOffset = off + 30 + nl;   // the studio writes no extra field in local headers
          if (dataOffset + usize > cdOffset) { throw bad('"' + name + '" extends outside the data area, so the backup is damaged.'); }
          list.push({ name: name, size: usize, crc: crc, dataOffset: dataOffset, headerOffset: off });
          p += 46 + nl + el + cl;
        }
        return list;
      });
    });
  };

  /* Reads the local header of an entry to confirm it matches the file list. Used for a few spot checks. */
  Z.checkHeader = function (reader, e) {
    return reader.read(e.headerOffset, 30).then(function (b) {
      var v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      return b.length === 30 && v.getUint32(0, true) === 0x04034b50 && v.getUint16(28, true) === 0 && v.getUint16(26, true) === enc.encode(e.name).length;
    });
  };

  /* One pass over the whole file, checking every entry's CRC. Resolves the list of entries whose data does not match.
     onProgress(fraction) is optional. */
  Z.verifyAll = function (reader, entries, onProgress) {
    var CH = 4 * 1024 * 1024, order = entries.slice().sort(function (a, b) { return a.dataOffset - b.dataOffset; }), st = order.map(function () { return { crc: 0, seen: 0 }; });
    var failed = [], lo = 0, pos = 0, size = reader.size;
    function step() {
      if (pos >= size) {
        order.forEach(function (e, i) { if (e.size === 0 ? e.crc !== 0 : (st[i].seen !== e.size || st[i].crc !== e.crc)) { failed.push(e.name); } });
        return Promise.resolve(failed);
      }
      var len = Math.min(CH, size - pos);
      return reader.read(pos, len).then(function (buf) {
        var end = pos + buf.length;
        for (var k = lo; k < order.length && order[k].dataOffset < end; k++) {
          var e = order[k], a = Math.max(pos, e.dataOffset), b = Math.min(end, e.dataOffset + e.size);
          if (b > a) { st[k].crc = Z.crc32(buf.subarray(a - pos, b - pos), st[k].crc); st[k].seen += b - a; }
        }
        while (lo < order.length && order[lo].dataOffset + order[lo].size <= end) { lo++; }
        pos = end; if (onProgress) { onProgress(pos / size); }
        return step();
      });
    }
    return step();
  };

  /* A reader over a Uint8Array (tests) and over a Blob / File (the browser). */
  Z.bytesReader = function (u8) { return { size: u8.length, read: function (o, l) { return Promise.resolve(u8.subarray(o, o + l)); } }; };
  Z.blobReader = function (blob) { return { size: blob.size, read: function (o, l) { return blob.slice(o, o + l).arrayBuffer().then(function (b) { return new Uint8Array(b); }); } }; };

  /* ======================================================================
     The backup layout
     ====================================================================== */
  BK.FORMAT = 'dha-estate-studio-backup';
  BK.VERSION = 1;
  BK.MANIFEST = 'manifest.json';
  BK.STORES = ['properties', 'images', 'imageFiles', 'maps', 'mapFiles', 'regions', 'templates', 'ads', 'designs', 'settings'];
  BK.LABELS = { properties: 'Properties', images: 'Photos', imageFiles: 'Photo files', maps: 'DHA maps', mapFiles: 'Map files', regions: 'Cropped map regions', templates: 'Templates', ads: 'Advertisements', designs: 'Design documents', settings: 'Stored settings and logos' };
  BK.MAX_JSON = 256 * 1024 * 1024;

  function isBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
  function isPlain(o) { return o && typeof o === 'object' && !Array.isArray(o) && !isBlob(o); }

  /* Turns the records of one store into JSON text. Every top-level Blob field is moved out to its own file:
     addBlob(blob) returns the path it will have. The field becomes { "$blob": path, "type": ... }. */
  BK.encodeStore = function (records, addBlob) {
    var out = records.map(function (r) {
      var o = {};
      Object.keys(r).forEach(function (k) { o[k] = isBlob(r[k]) ? { $blob: addBlob(r[k]), type: r[k].type || '' } : r[k]; });
      return o;
    });
    return JSON.stringify(out);
  };

  BK.blobPath = function (n) { return 'blobs/' + ('000000' + n).slice(-6); };

  /* The inverse. resolveBlob(path, type) returns the Blob (or null when the file is missing). Missing blobs are
     reported in `missing`. Returns { records, missing[] }. */
  BK.decodeStore = function (text, resolveBlob) {
    var arr = JSON.parse(text), missing = [];
    if (!Array.isArray(arr)) { throw new Error('not a list'); }
    var records = arr.map(function (r) {
      if (!isPlain(r)) { throw new Error('a record is not an object'); }
      var o = {};
      Object.keys(r).forEach(function (k) {
        var v = r[k];
        if (isPlain(v) && typeof v.$blob === 'string') { var b = resolveBlob(v.$blob, v.type || ''); if (b) { o[k] = b; } else { missing.push(v.$blob); } }
        else { o[k] = v; }
      });
      return o;
    });
    return { records: records, missing: missing };
  };

  /* Names that may appear in a backup. Nothing else is read. */
  BK.okName = function (name) {
    if (name === BK.MANIFEST || name === 'settings.json') { return true; }
    if (/^blobs\/\d{6}$/.test(name)) { return true; }
    var m = /^data\/([A-Za-z]+)\.json$/.exec(name); return !!m;
  };

  /* Local settings worth keeping: everything except unsaved drafts and this device's own preferences. values: { key: jsonValue } with the "dha." prefix already removed. */
  BK.DEVICE_KEYS = ['welcomed', 'theme', 'sidebarCollapsed', 'backup.last', 'pwaDev', 'pwaReadyShown'];   // belong to this device, not to the data
  BK.keepSetting = function (key) { return !/^(draft\.|editor\.draft\.)/.test(key) && BK.DEVICE_KEYS.indexOf(key) < 0; };

  /* manifest: the parsed manifest.json. Returns { errors[], warnings[] }. */
  BK.checkManifest = function (m, current) {
    var errors = [], warnings = [];
    current = current || {};
    if (!isPlain(m)) { return { errors: ['manifest.json is not a valid description of a backup.'], warnings: [] }; }
    if (m.format !== BK.FORMAT) { errors.push('This ZIP file is not a DHA Estate Studio backup (its manifest says "' + String(m.format).slice(0, 40) + '").'); }
    else if (typeof m.formatVersion !== 'number' || m.formatVersion < 1) { errors.push('The backup has no valid format version.'); }
    else if (m.formatVersion > BK.VERSION) { errors.push('This backup was made by a newer version of the studio (backup format ' + m.formatVersion + '). Update the studio, then try again. Nothing was changed.'); }
    if (typeof m.createdAt !== 'number' || !isFinite(m.createdAt)) { warnings.push('The backup does not say when it was made.'); }
    if (!isPlain(m.counts)) { errors.push('The backup does not list how many items it holds.'); }
    if (typeof m.dbVersion === 'number' && current.dbVersion && m.dbVersion > current.dbVersion) { errors.push('This backup comes from a newer database layout (' + m.dbVersion + ') than this version understands (' + current.dbVersion + ').'); }
    return { errors: errors, warnings: warnings };
  };

  /* Links between records that should resolve inside one backup. These are warnings: a Merge restore may
     legitimately point at records already on this device. data: { store: records[] } */
  BK.checkLinks = function (data) {
    var warns = [], ids = {};
    function idset(store) { if (!ids[store]) { ids[store] = {}; (data[store] || []).forEach(function (r) { ids[store][r.id] = 1; }); } return ids[store]; }
    function count(label, n) { if (n) { warns.push(n + ' ' + label); } }
    var props = idset('properties'), maps = idset('maps'), imgs = idset('images'), imgFiles = idset('imageFiles'), mapFiles = idset('mapFiles');
    count('advertisement(s) point to a property that is not in this backup', (data.ads || []).filter(function (a) { return a.propertyId && !props[a.propertyId]; }).length);
    count('photo(s) have no picture file in this backup', (data.images || []).filter(function (r) { return !imgFiles[r.id]; }).length);
    count('map(s) have no map file in this backup', (data.maps || []).filter(function (r) { return !mapFiles[r.id]; }).length);
    count('cropped region(s) point to a map that is not in this backup', (data.regions || []).filter(function (r) { return r.mapId && !maps[r.mapId]; }).length);
    return warns;
  };

  Z.enc = enc;
  DHA.zip = Z; DHA.backupCore = BK;
  if (typeof module !== 'undefined' && module.exports) { module.exports = { Z: Z, BK: BK }; }
})(typeof window !== 'undefined' ? window : globalThis);
