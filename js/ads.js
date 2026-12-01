/* ==========================================================================
   DHA Estate Studio - ads.js
   DHA.ads: the repository for designs the dealer has chosen (Stage 9).
   One record per chosen design, kept in the existing "ads" IndexedDB store.
   It remembers everything needed to redraw the design later, even if the
   property is edited afterwards:
     propertyId, a copy of the property data, the style, the format and the
     order of the photos. The picture itself is not stored; it is drawn again
     from these facts, so nothing can go stale or take extra space.
   Stage 10 adds `edits`: the layers of a design after the dealer changed it by hand in
   the editor (positions, text, colours, added pictures...). A design without `edits`
   is simply drawn again from its style; one with `edits` is drawn from those layers.
   Stage 12 builds the history screen on top of the same records.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  var STORE = 'ads', SCHEMA = 1;

  function appError(kind, message) { var e = new Error(message); e.name = 'DHADatabaseError'; e.kind = kind; e.userMessage = message; return e; }
  function same(a, b) { return a.propertyId === b.propertyId && a.styleId === b.styleId && a.formatId === b.formatId && (a.photoIds || []).join(',') === (b.photoIds || []).join(','); }

  var ads = {
    SCHEMA: SCHEMA,
    /* rec: { propertyId, title, variation, variationName, styleId, formatId, photoIds[], data }
       Choosing the same design twice updates the first record instead of adding a copy. */
    save: function (rec) {
      if (!rec || !rec.propertyId) { return Promise.reject(appError('invalid', 'Save the property first, then choose a design.')); }
      if (!DHA.templates.style(rec.styleId)) { return Promise.reject(appError('invalid', 'That design style no longer exists.')); }
      return ads.listForProperty(rec.propertyId).then(function (old) {
        var now = Date.now(), prior = old.filter(function (o) { return same(o, rec); })[0];
        var out = {
          id: prior ? prior.id : DHA.db.makeId(), schema: SCHEMA, createdAt: prior ? prior.createdAt : now, updatedAt: now,
          propertyId: rec.propertyId, title: String(rec.title || '').slice(0, 160), variation: String(rec.variation || '').slice(0, 2),
          variationName: String(rec.variationName || '').slice(0, 60), styleId: rec.styleId, formatId: DHA.templates.format(rec.formatId).id,
          photoIds: (rec.photoIds || []).slice(0, 12), data: rec.data || {}
        };
        /* Stage 13: the brand this design was made with. Choosing it again takes today's brand, except
           that a hand-edited design keeps its brand bar exactly as the dealer left it. */
        var snap = (prior && prior.edits) ? prior.brand : (rec.brand || (prior && prior.brand));
        var vs = DHA.brandCore && DHA.brandCore.validSnapshot(snap); if (vs) { out.brand = vs; }
        if (prior && prior.edits) { out.edits = prior.edits; out.edited = true; }   // choosing it again never throws away hand edits
        if (prior && prior.exports) { out.exports = prior.exports; }
        return DHA.db.put(STORE, out).then(function () { out.replaced = !!prior; return out; });
      });
    },
    get: function (id) { return DHA.db.get(STORE, id).then(function (r) { return r || null; }); },
    list: function () { return DHA.db.getAll(STORE).then(function (all) { return all.sort(function (a, b) { return b.updatedAt - a.updatedAt; }); }); },
    listForProperty: function (propertyId) {
      return DHA.db.getAllFromIndex(STORE, 'propertyId', propertyId).then(function (all) { return all.sort(function (a, b) { return b.updatedAt - a.updatedAt; }); });
    },
    remove: function (id) { return DHA.db.remove(STORE, id); },
    count: function () { return DHA.db.count(STORE); },

    /* ---- hand edits (Stage 10) ---- */
    saveEdits: function (id, edits) {
      return ads.get(id).then(function (rec) {
        if (!rec) { throw appError('missing', 'This design no longer exists.'); }
        if (!DHA.editorCore.validEdits(edits)) { throw appError('invalid', 'These edits could not be saved because they are damaged.'); }
        rec.edits = edits; rec.edited = true; rec.updatedAt = Date.now();
        return DHA.db.put(STORE, rec).then(function () { return rec; });
      });
    },
    /* Back to the plain design drawn from its style. */
    clearEdits: function (id) {
      return ads.get(id).then(function (rec) {
        if (!rec) { throw appError('missing', 'This design no longer exists.'); }
        delete rec.edits; rec.edited = false; rec.updatedAt = Date.now();
        return DHA.db.put(STORE, rec).then(function () { return rec; });
      });
    },
    /* A new record that starts as a copy of `id` (with the given edits, if any). */
    copy: function (id, edits) {
      return ads.get(id).then(function (rec) {
        if (!rec) { throw appError('missing', 'This design no longer exists.'); }
        var now = Date.now(), out = JSON.parse(JSON.stringify(rec));
        out.id = DHA.db.makeId(); out.createdAt = now; out.updatedAt = now; out.variation = ''; delete out.exports;
        out.variationName = (String(rec.variationName || 'Design').replace(/ \(copy\)$/, '') + ' (copy)').slice(0, 60);
        if (edits) { if (!DHA.editorCore.validEdits(edits)) { throw appError('invalid', 'These edits could not be saved because they are damaged.'); } out.edits = edits; out.edited = true; }
        return DHA.db.put(STORE, out).then(function () { return out; });
      });
    },

    /* ---- export log (Stage 11) ----
       Remembers the last 20 exports of a design (format, size, file name, time) so the history
       screen can offer "Export again". The design itself and its updatedAt are not touched. */
    noteExport: function (id, entry) {
      return ads.get(id).then(function (rec) {
        if (!rec) { return null; }
        var list = Array.isArray(rec.exports) ? rec.exports : [];
        list.unshift({ at: Date.now(), format: String(entry.format || '').slice(0, 4), w: Number(entry.w) || 0, h: Number(entry.h) || 0, mode: String(entry.mode || '').slice(0, 8), file: String(entry.file || '').slice(0, 160), bytes: Number(entry.bytes) || 0, unsaved: !!entry.unsaved });
        rec.exports = list.slice(0, 20);
        return DHA.db.put(STORE, rec).then(function () { return rec; });
      });
    },

    /* One picture from the Image Library as a drawable canvas (null when it is gone or damaged). */
    loadPicture: function (imageId, maxSide) {
      var C = DHA.mapsCore;
      return DHA.images.getFile(imageId).then(function (blob) {
        if (!blob) { return null; }
        return C.decodeImage(blob).then(function (bmp) { var cv = C.scaleToCanvas(bmp, bmp.width, bmp.height, maxSide || 1600); if (bmp.close) { bmp.close(); } return cv; });
      }).catch(function () { return null; });
    },

    /* Everything needed to draw a chosen design: Promise -> { scene, assets, info, edited, dispose() }.
       Designs without hand edits are rebuilt from their style; edited ones from their saved layers. */
    sceneFor: function (ad, opts) {
      opts = opts || {};
      var T = DHA.templates, E = DHA.editorCore, maxSide = opts.maxSide || 1600;
      var raw = DHA.property.sanitizeRaw(ad.data || {}), edits = E.validEdits(ad.edits), photoIds = ad.photoIds || [];
      var brand = DHA.brandCore.validSnapshot(ad.brand);   // null for designs made before Stage 13: they stay as they were
      function pack(scene, assets, info, edited) {
        return { scene: scene, assets: assets, info: info, edited: edited, dispose: function () { T.disposeAssets(assets); T.disposeAssets(scene.assets); } };
      }
      return DHA.scene.ensureFonts().then(function () {
        if (!edits) {
          var content = DHA.adContent.build(raw, brand);
          return T.loadAssets(Object.assign({}, raw, { photos: photoIds.join(',') }), { maxSide: maxSide, brand: brand }).then(function (loaded) {
            var use = T.applyPhotoOrder(loaded, photoIds);
            return pack(T.build(ad.styleId, ad.formatId, content, use.info), use.assets, use.info, false);
          });
        }
        var els = E.ensureIds(E.cloneAll(edits.elements)), assets = {}, art = {}, info = { missing: 0, problems: [], map: false };
        els.forEach(function (el) {
          if (el.type === 'text') { try { DHA.scene.layoutText(el); } catch (e) { /* drawn without a cache */ } }
          if (el.type === 'image' && el.art && el.artSpec && !art[el.src]) { art[el.src] = T.makeArt(el.artSpec.family, el.artSpec.w, el.artSpec.h, el.artSpec.pal); }
        });
        var keys = {};
        els.forEach(function (el) { if (el.type === 'image' && !el.art) { keys[el.src] = 1; } });
        var list = Object.keys(keys), p = Promise.resolve();
        list.forEach(function (key) {
          p = p.then(function () {
            var m = /^photo(\d+)$/.exec(key), l = /^lib:(.+)$/.exec(key);
            if (m || l) {
              var id = m ? photoIds[Number(m[1])] : l[1];
              if (!id) { info.missing++; return null; }
              return ads.loadPicture(id, maxSide).then(function (cv) { if (cv) { assets[key] = cv; } else { info.missing++; } });
            }
            if (key === 'logo') {
              return (brand && brand.logoKey ? DHA.brandStore.loadLogo(brand.logoKey, 600) : Promise.resolve(null)).then(function (cv) { if (cv) { assets.logo = cv; } else { info.missing++; } });
            }
            if (key === 'map') {
              return T.loadAssets(Object.assign({}, raw, { photos: '' }), { maxSide: maxSide }).then(function (l2) {
                if (l2.assets.map) { assets.map = l2.assets.map; info.map = true; } else { info.missing++; }
              });
            }
            return null;
          });
        });
        return p.then(function () {
          var scene = { w: edits.w, h: edits.h, style: edits.style || ad.styleId, format: edits.format || ad.formatId, elements: els, assets: art, bg: null };
          return pack(scene, assets, info, true);
        });
      });
    }
  };
  DHA.ads = ads;
})();
