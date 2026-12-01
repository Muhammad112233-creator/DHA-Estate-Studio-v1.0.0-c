/* ==========================================================================
   DHA Estate Studio - brand-core.js  (Stage 13)
   The rules for the dealer's brand identity, with no page and no storage so
   they can be tested in Node:
     - cleaning what was typed or stored into a safe brand object
     - colour checks and a readable text colour for any background
     - the snapshot every new design keeps (so changing the brand later never
       changes a design that was already made)
     - the size of the brand bar added to designs
   Nothing here adds third-party names: with nothing configured the brand is empty
   and designs get no bar at all.
   ========================================================================== */
(function (root) {
  'use strict';
  var DHA = (root.DHA = root.DHA || {});
  var B = {};

  B.APP_NAME = 'DHA Estate Studio';          // shown in the app shell only, never put on a design
  B.DEFAULT_PRIMARY = '#14213d';
  B.DEFAULT_SECONDARY = '#d4a63a';
  B.FONTS = [
    { id: 'sans', label: 'Inter (clean, modern)' },
    { id: 'serif', label: 'Playfair Display (classic serif)' },
    { id: 'mont', label: 'Montserrat (bold, geometric)' },
    { id: 'corm', label: 'Cormorant Garamond (elegant serif)' }
  ];
  B.LIMITS = { estateName: 60, dealerName: 60, contactLine: 120, phone: 30 };
  B.LOGO = { maxBytesIn: 8 * 1024 * 1024, maxSide: 800, types: ['image/png', 'image/jpeg', 'image/webp'] };
  B.STRIP = { story: 112, square: 96, landscape: 84 };   // height reserved at the bottom of a design for the brand bar

  function str(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }

  /* "#abc" -> "#aabbcc"; anything else that is not a colour -> '' */
  B.normColor = function (v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s); if (!m) { return ''; }
    var h = m[1]; if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    return '#' + h;
  };
  B.rgb = function (hex) { var h = B.normColor(hex); return h ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] : null; };
  /* WCAG relative luminance (0 black .. 1 white) */
  B.luminance = function (hex) {
    var c = B.rgb(hex); if (!c) { return 0; }
    var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  };
  B.contrast = function (a, b) { var x = B.luminance(a), y = B.luminance(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); };
  /* White or near-black, whichever is easier to read on `bg`. */
  B.textOn = function (bg) { return B.contrast('#ffffff', bg) >= B.contrast('#111111', bg) ? '#ffffff' : '#111111'; };

  /* What the screen and the store hold. Unknown keys are dropped; bad values become ''. */
  B.clean = function (input) {
    var s = input && typeof input === 'object' ? input : {};
    var font = B.FONTS.some(function (f) { return f.id === s.font; }) ? s.font : 'serif';
    var out = {
      estateName: str(s.estateName, B.LIMITS.estateName),
      dealerName: str(s.dealerName, B.LIMITS.dealerName),
      phone: str(s.phone, B.LIMITS.phone),
      whatsapp: str(s.whatsapp, B.LIMITS.phone),
      waSame: s.waSame === undefined ? true : !!s.waSame,
      primary: B.normColor(s.primary) || '',
      secondary: B.normColor(s.secondary) || '',
      font: font,
      contactLine: str(s.contactLine, B.LIMITS.contactLine),
      bar: s.bar === undefined ? true : !!s.bar,
      logoKey: /^logo:[0-9a-f]{8,64}$/.test(String(s.logoKey || '')) ? String(s.logoKey) : '',
      logo: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{0,60000}$/.test(String(s.logo || '')) ? String(s.logo) : ''   // tiny copy for the app shell
    };
    if (out.waSame) { out.whatsapp = out.phone; }
    return out;
  };

  /* Problems with what was typed. parsePhone is DHA.property.parsePhone (returns null for empty, NaN-like for bad). */
  B.validate = function (input, parsePhone) {
    var s = input || {}, e = {};
    if (s.primary && !B.normColor(s.primary)) { e.primary = 'Use a colour like #14213d.'; }
    if (s.secondary && !B.normColor(s.secondary)) { e.secondary = 'Use a colour like #d4a63a.'; }
    function ph(key, label) {
      var v = String(s[key] || '').trim(); if (!v) { return; }
      var r = parsePhone ? parsePhone(v) : v;
      if (r === null || r === false || (typeof r === 'number' && isNaN(r)) || (r && (r.ok === false || r.valid === false))) { e[key] = label + ' number looks wrong. Example: 0300 1234567.'; }
    }
    ph('phone', 'Phone'); if (!s.waSame) { ph('whatsapp', 'WhatsApp'); }
    return e;
  };

  /* Has the dealer actually set something that belongs on a design? */
  B.isConfigured = function (b) { b = B.clean(b); return !!(b.estateName || b.logoKey); };
  B.shows = function (b) { b = B.clean(b); return b.bar && !!(b.estateName || b.logoKey); };

  /* The brand a design keeps. `show` is decided now and never changes later. */
  B.snapshot = function (b) {
    b = B.clean(b);
    return {
      v: 1, show: B.shows(b), estateName: b.estateName, logoKey: b.logoKey,
      primary: b.primary || B.DEFAULT_PRIMARY, secondary: b.secondary || B.DEFAULT_SECONDARY, font: b.font, contactLine: b.contactLine,
      dealerName: b.dealerName, phone: b.phone, whatsapp: b.waSame ? b.phone : b.whatsapp
    };
  };
  /* A snapshot read back from a saved design: anything damaged is dropped, not trusted. */
  B.validSnapshot = function (s) {
    if (!s || typeof s !== 'object' || s.v !== 1) { return null; }
    var c = B.clean({ estateName: s.estateName, logoKey: s.logoKey, primary: s.primary, secondary: s.secondary, font: s.font, contactLine: s.contactLine, dealerName: s.dealerName, phone: s.phone, whatsapp: s.whatsapp, waSame: false, bar: true });
    var out = B.snapshot(c); out.show = !!s.show && !!(out.estateName || out.logoKey); out.whatsapp = c.whatsapp; return out;
  };

  /* Contact lines for a design: each field comes from the property, and falls back to the brand when the property leaves it empty. */
  B.contactFor = function (propertyContact, snap) {
    var k = propertyContact || {}, b = snap || {};
    var name = k.name || b.dealerName || '', phone = k.phone || b.phone || '', wa = k.whatsapp || (k.phone ? '' : b.whatsapp) || '';
    if (!name && !phone && !wa) { return null; }
    return { name: name, phone: phone, whatsapp: wa };
  };

  B.strip = function (formatId) { return B.STRIP[formatId] || B.STRIP.square; };

  /* The brand bar as plain boxes (no drawing): where the logo and the words go. Pure arithmetic, tested in Node.
     fmt {id,w,h}; snap from B.snapshot; logoSize {w,h} of the real logo or null. Returns
     { y, h, bg, accent, fg, line, logo:{x,y,w,h}|null, name:{x,y,w,h,size}|null, sub:{x,y,w,h,size}|null } */
  B.barLayout = function (fmt, snap, logoSize) {
    var h = B.strip(fmt.id), y = fmt.h - h, pad = Math.round(h * 0.2), M = Math.round(fmt.w * 0.04), accent = Math.max(3, Math.round(h * 0.04));
    var bg = snap.primary || B.DEFAULT_PRIMARY, out = { y: y, h: h, bg: bg, accent: snap.secondary || B.DEFAULT_SECONDARY, accentH: accent, fg: B.textOn(bg), line: B.textOn(bg), logo: null, name: null, sub: null };
    var x = M, boxH = h - accent - pad * 2 + 4, top = y + accent + Math.round((h - accent - boxH) / 2);
    if (logoSize && snap.logoKey) {
      var k = Math.min(boxH / logoSize.h, (h * 2.8) / logoSize.w), lw = Math.round(logoSize.w * k), lh = Math.round(logoSize.h * k);
      out.logo = { x: x, y: top + Math.round((boxH - lh) / 2), w: lw, h: lh }; x += lw + Math.round(h * 0.22);
    }
    var tw = fmt.w - M - x;
    var hasName = !!snap.estateName, hasSub = !!snap.contactLine;
    if (hasName || hasSub) {
      var nameSize = Math.round(h * (hasSub ? 0.3 : 0.38)), subSize = Math.round(h * 0.18);
      var blockH = (hasName ? nameSize * 1.2 : 0) + (hasSub ? subSize * 1.3 + (hasName ? 4 : 0) : 0), ty = top + Math.round((boxH - blockH) / 2);
      if (hasName) { out.name = { x: x, y: ty, w: tw, h: Math.round(nameSize * 1.2), size: nameSize }; ty += Math.round(nameSize * 1.2) + 4; }
      if (hasSub) { out.sub = { x: x, y: ty, w: tw, h: Math.round(subSize * 1.3), size: subSize }; }
    }
    return out;
  };

  DHA.brandCore = B;
  if (typeof module !== 'undefined' && module.exports) { module.exports = B; }
})(typeof window !== 'undefined' ? window : globalThis);
