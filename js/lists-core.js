/* ==========================================================================
   DHA Estate Studio - lists-core.js  (Stage 12)
   The searching, filtering and sorting behind the Property Inventory and the
   Advertisement History screens. Pure functions: no page, no storage, so they
   are tested in Node. Nothing here changes a record.
   ========================================================================== */
(function (root) {
  'use strict';
  var DHA = (root.DHA = root.DHA || {});
  var L = {};

  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }
  /* Every word typed must appear somewhere in the text (any order). */
  L.matches = function (text, query) {
    var words = norm(query).split(' ').filter(Boolean);
    if (!words.length) { return true; }
    var t = norm(text);
    return words.every(function (w) { return t.indexOf(w) > -1; });
  };
  /* "Block B" / "b" / " B " all name the same block. */
  L.blockKey = function (b) { return String(b == null ? '' : b).toUpperCase().replace(/^BLOCK\s+/, '').replace(/\s+/g, ' ').trim(); };

  function natural(a, b) { return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' }); }

  /* ---------------- Properties ---------------- */
  L.PROPERTY_SORTS = [
    { id: 'updated', label: 'Recently updated' },
    { id: 'created', label: 'Newest added' },
    { id: 'price-asc', label: 'Price: low to high' },
    { id: 'price-desc', label: 'Price: high to low' },
    { id: 'title', label: 'Title A to Z' }
  ];

  /* f: { q, phase, block, type, purpose, status, min, max, sort }  (min / max are rupees or null) */
  L.filterProperties = function (list, f) {
    f = f || {};
    var hasPrice = typeof f.min === 'number' || typeof f.max === 'number', bk = f.block ? L.blockKey(f.block) : '';
    var out = list.filter(function (r) {
      if (f.q && !L.matches(r.searchText || [r.title, r.location].join(' '), f.q)) { return false; }
      if (f.phase && String(r.phase || '') !== String(f.phase)) { return false; }
      if (bk && L.blockKey(r.block) !== bk) { return false; }
      if (f.type && r.type !== f.type) { return false; }
      if (f.purpose && r.purpose !== f.purpose) { return false; }
      if (f.status && (r.status || 'available') !== f.status) { return false; }
      if (hasPrice) {
        if (typeof r.amount !== 'number' || !(r.amount > 0)) { return false; }   // no price: cannot be in a price range
        if (typeof f.min === 'number' && r.amount < f.min) { return false; }
        if (typeof f.max === 'number' && r.amount > f.max) { return false; }
      }
      return true;
    });
    var s = f.sort || 'updated';
    var priced = function (r) { return typeof r.amount === 'number' && r.amount > 0; };
    out.sort(function (a, b) {
      if (s === 'price-asc' || s === 'price-desc') {
        if (priced(a) !== priced(b)) { return priced(a) ? -1 : 1; }   // unpriced ones always last
        var d = priced(a) ? a.amount - b.amount : 0; if (d) { return s === 'price-asc' ? d : -d; }
      } else if (s === 'title') { var t = natural(a.title, b.title); if (t) { return t; } }
      else if (s === 'created') { if (b.createdAt !== a.createdAt) { return b.createdAt - a.createdAt; } }
      return (b.updatedAt - a.updatedAt) || natural(a.title, b.title);
    });
    return out;
  };

  /* The phases and blocks that really exist in the list (for the filter menus). Blocks narrow to one phase if given. */
  L.propertyOptions = function (list, phase) {
    var phases = {}, blocks = {};
    list.forEach(function (r) {
      if (r.phase) { phases[r.phase] = (phases[r.phase] || 0) + 1; }
      if (r.block && (!phase || String(r.phase) === String(phase))) { var k = L.blockKey(r.block); if (k) { blocks[k] = (blocks[k] || 0) + 1; } }
    });
    var keys = function (o) { return Object.keys(o).sort(natural).map(function (k) { return { value: k, count: o[k] }; }); };
    return { phases: keys(phases), blocks: keys(blocks) };
  };

  /* True when a typed price is usable. Returns { ok, value } where value is null for an empty box. */
  L.parsePriceBox = function (text, parseMoney) {
    var v = parseMoney(text);
    if (v === null) { return { ok: true, value: null }; }
    if (typeof v !== 'number' || !isFinite(v)) { return { ok: false, value: null }; }
    return { ok: true, value: v };
  };

  /* ---------------- Advertisement history ---------------- */
  L.AD_SORTS = [
    { id: 'updated', label: 'Recently changed' },
    { id: 'created', label: 'Newest created' },
    { id: 'exported', label: 'Recently exported' },
    { id: 'title', label: 'Title A to Z' }
  ];
  L.lastExport = function (ad) { return Array.isArray(ad.exports) && ad.exports.length ? ad.exports[0] : null; };

  L.adText = function (ad, styleName, propertyTitle) {
    var d = ad.data || {};
    return [ad.title, ad.variationName, styleName, propertyTitle, d.phase ? 'phase ' + d.phase : '', d.block ? 'block ' + d.block : '', d.dealerName, ad.edited ? 'edited' : ''].join(' ');
  };

  /* f: { q, property, format, style, edited:'yes'|'no'|'', exported:'yes'|'no'|'', sort }
     ctx: { styleName(id) -> text, propertyTitle(id) -> text } */
  L.filterAds = function (list, f, ctx) {
    f = f || {}; ctx = ctx || {};
    var out = list.filter(function (a) {
      if (f.property && a.propertyId !== f.property) { return false; }
      if (f.format && a.formatId !== f.format) { return false; }
      if (f.style && a.styleId !== f.style) { return false; }
      if (f.edited === 'yes' && !a.edited) { return false; }
      if (f.edited === 'no' && a.edited) { return false; }
      var n = Array.isArray(a.exports) ? a.exports.length : 0;
      if (f.exported === 'yes' && !n) { return false; }
      if (f.exported === 'no' && n) { return false; }
      if (f.q && !L.matches(L.adText(a, ctx.styleName ? ctx.styleName(a.styleId) : '', ctx.propertyTitle ? ctx.propertyTitle(a.propertyId) : ''), f.q)) { return false; }
      return true;
    });
    var s = f.sort || 'updated';
    out.sort(function (a, b) {
      if (s === 'title') { var t = natural(a.title, b.title); if (t) { return t; } }
      else if (s === 'created') { if (b.createdAt !== a.createdAt) { return b.createdAt - a.createdAt; } }
      else if (s === 'exported') {
        var ea = L.lastExport(a), eb = L.lastExport(b), ta = ea ? ea.at : 0, tb = eb ? eb.at : 0;
        if (ta !== tb) { return tb - ta; }
      }
      return (b.updatedAt - a.updatedAt) || natural(a.title, b.title);
    });
    return out;
  };

  /* Did the property's facts change after this design copied them? Status (available / sold...) is ignored
     because it is not part of what an advertisement shows. sanitize() is DHA.property.sanitizeRaw. */
  L.propertyChanged = function (adData, propData, sanitize) {
    if (!adData || !propData) { return false; }
    var a = sanitize(adData), b = sanitize(propData);
    delete a.status; delete b.status;
    return JSON.stringify(a) !== JSON.stringify(b);
  };

  /* How many designs each property has: { propertyId: n } */
  L.countByProperty = function (ads) {
    var o = {}; ads.forEach(function (a) { o[a.propertyId] = (o[a.propertyId] || 0) + 1; }); return o;
  };

  /* The export entry to start the dialog from, as dialog settings:
     { format, size: 'story'|'square'|'landscape'|'custom', scale, w, h, mode } */
  L.startFrom = function (entry, presets, scales) {
    if (!entry || !/^(png|jpg|pdf)$/.test(entry.format || '')) { return null; }
    var out = { format: entry.format, size: 'custom', scale: 1, w: entry.w, h: entry.h, mode: entry.mode === 'fill' ? 'fill' : 'fit' };
    for (var i = 0; i < presets.length; i++) {
      for (var j = 0; j < scales.length; j++) {
        if (presets[i].w * scales[j] === entry.w && presets[i].h * scales[j] === entry.h) { out.size = presets[i].id; out.scale = scales[j]; return out; }
      }
    }
    return out;
  };

  DHA.listsCore = L;
  if (typeof module !== 'undefined' && module.exports) { module.exports = L; }
})(typeof window !== 'undefined' ? window : globalThis);
