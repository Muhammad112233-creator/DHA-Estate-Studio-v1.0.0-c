/* ==========================================================================
   DHA Estate Studio - regions.js
   Saved block regions (Stage 5): a rectangle you drew by hand on one of your
   maps, filed under a DHA phase and a block.

   - The rectangle is stored as fractions (0 to 1) of the map page, never as
     pixels, so it stays correct if the map file is replaced by a sharper copy.
   - Nothing is detected or guessed: every region comes from a rectangle the
     user drew and confirmed.
   - Retrieval is exact: phase + block. "Block B", "block b" and "b" match.
   - One region per phase + block. Saving over an existing one is a replacement
     and the caller must ask first.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  var C = function () { return DHA.mapsCore; };
  var SCHEMA = 1;
  var THUMB = 480;

  function appError(kind, message) {
    var e = new Error(message);
    e.name = 'DHADatabaseError';
    e.kind = kind;
    e.userMessage = message;
    return e;
  }

  function order(a, b) {
    function rank(p) { return p === 'other' ? 99 : parseInt(p, 10) || 100; }
    var d = rank(a.phase) - rank(b.phase);
    if (d) { return d; }
    return a.block < b.block ? -1 : a.block > b.block ? 1 : 0;
  }

  /* Draws a region from the original map file at `maxSide` pixels (longest side). */
  function drawFor(map, blob, region, maxSide, pdf) {
    return C().renderRegion({ kind: map.kind, blob: blob, page: region.page, pdf: pdf }, region.rect, maxSide);
  }

  var regions = {
    THUMB: THUMB,

    list: function () {
      return DHA.db.getAll('regions').then(function (rows) { return rows.sort(order); });
    },
    listByMap: function (mapId) {
      return DHA.db.getAllFromIndex('regions', 'mapId', mapId).then(function (rows) { return rows.sort(order); });
    },
    get: function (id) { return DHA.db.get('regions', id); },
    count: function () { return DHA.db.count('regions'); },

    /* The saved region for a phase and block, or null. If data ever holds more than one
       (it should not), the most recently changed wins. */
    find: function (phase, block) {
      var key = C().blockKey(block);
      phase = C().cleanPhase(phase);
      if (!phase || !key) { return Promise.resolve(null); }
      return DHA.db.getAllFromIndex('regions', 'phaseBlock', [phase, key]).then(function (rows) {
        if (!rows.length) { return null; }
        rows.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
        return rows[0];
      });
    },

    /* Another region (not `exceptId`) that already uses this phase + block, or null. */
    conflict: function (phase, block, exceptId) {
      return regions.find(phase, block).then(function (r) { return r && r.id !== exceptId ? r : null; });
    },

    /* Validates and saves. `input` = { id?, mapId, page, phase, block, name, rect }.
       The thumbnail is cut from the ORIGINAL file. If `input.id` exists the region is
       updated in place; otherwise a new one is added. Does not check for a phase + block
       clash: call conflict() first and ask the user. */
    save: function (input) {
      var phase = C().cleanPhase(input.phase);
      var key = C().blockKey(input.block);
      var rect = C().normalizeRect(input.rect);
      if (!phase) { return Promise.reject(appError('invalid', 'Choose the DHA phase for this region.')); }
      if (!key) { return Promise.reject(appError('invalid', 'Enter the block, for example B.')); }
      if (!rect) { return Promise.reject(appError('invalid', 'Draw a rectangle on the map first.')); }
      var name = C().cleanName(input.name) || C().suggestRegionName(phase, key);

      return Promise.all([DHA.maps.get(input.mapId), DHA.maps.getFile(input.mapId), input.id ? regions.get(input.id) : null]).then(function (r) {
        var map = r[0], blob = r[1], old = r[2];
        if (!map || !blob) { throw appError('notfound', 'The map for this region is missing. Add the map again first.'); }
        var page = Math.max(1, Math.min(map.pageCount || 1, Math.round(input.page || 1)));
        var now = Date.now();
        var rec = {
          id: old ? old.id : DHA.db.makeId(),
          schema: SCHEMA,
          mapId: map.id,
          page: page,
          phase: phase,
          block: key,                       // normalised, used by the [phase, block] index
          blockLabel: C().blockLabel(key),
          name: name,
          rect: rect,
          createdAt: old ? old.createdAt : now,
          updatedAt: now
        };
        return drawFor(map, blob, rec, THUMB * 2).then(function (canvas) {
          var t = C().scaleToCanvas(canvas, canvas.width, canvas.height, THUMB);
          return C().canvasToBlob(t, 'image/jpeg', 0.88).then(function (thumb) {
            rec.thumb = thumb; rec.thumbWidth = t.width; rec.thumbHeight = t.height;
            return DHA.db.put('regions', rec).then(function () { return rec; });
          });
        });
      });
    },

    /* Replaces one saved region with the new one in a single step: used when the user
       confirms "replace the existing Block B region". The old record is removed. */
    saveReplacing: function (input, oldId) {
      return regions.save(input).then(function (rec) {
        if (rec.id === oldId) { return rec; }
        return DHA.db.remove('regions', oldId).then(function () { return rec; });
      });
    },

    remove: function (id) { return DHA.db.remove('regions', id); },

    /* Draws a saved region from its original file.
       Resolves { canvas, region, map }. `maxSide` is the longest side in pixels. */
    render: function (id, maxSide) {
      return regions.get(id).then(function (region) {
        if (!region) { throw appError('notfound', 'That region no longer exists.'); }
        return Promise.all([DHA.maps.get(region.mapId), DHA.maps.getFile(region.mapId)]).then(function (r) {
          if (!r[0] || !r[1]) { throw appError('notfound', 'The map this region was cut from is missing.'); }
          return drawFor(r[0], r[1], region, maxSide || 1200).then(function (canvas) {
            return { canvas: canvas, region: region, map: r[0] };
          });
        });
      });
    },

    /* Retrieval used by the property form and, later, the layout engine:
       phase + block -> { region, map, blob } where blob is a ready-to-use PNG or JPEG. */
    retrieve: function (phase, block, maxSide) {
      return regions.find(phase, block).then(function (region) {
        if (!region) { return null; }
        return regions.render(region.id, maxSide || 1200).then(function (r) {
          return C().canvasToBlob(r.canvas, 'image/jpeg', 0.92).then(function (blob) {
            return { region: r.region, map: r.map, canvas: r.canvas, blob: blob };
          });
        });
      });
    },

    /* New thumbnails for every region of a map, cut from `blob` (used when the map file
       is replaced). Resolves the updated records WITHOUT saving them. */
    rethumb: function (map, blob) {
      return regions.listByMap(map.id).then(function (rows) {
        var out = [];
        return rows.reduce(function (p, region) {
          return p.then(function () {
            if (region.page > (map.pageCount || 1)) { out.push(region); return; }
            return drawFor(map, blob, region, THUMB * 2).then(function (canvas) {
              var t = C().scaleToCanvas(canvas, canvas.width, canvas.height, THUMB);
              return C().canvasToBlob(t, 'image/jpeg', 0.88).then(function (thumb) {
                region.thumb = thumb; region.thumbWidth = t.width; region.thumbHeight = t.height;
                out.push(region);
              });
            });
          });
        }, Promise.resolve()).then(function () { return out; });
      });
    }
  };

  DHA.regions = regions;
})();
