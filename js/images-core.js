/* ==========================================================================
   DHA Estate Studio - images-core.js
   Photo logic with no storage and no screen (Stage 6):

   1. Pure logic (testable in Node): categories, tags, the edit "recipe", how a
      recipe turns into a crop frame, output sizes.
   2. Browser rendering: a recipe is applied to a photo on a Canvas, CPU only.

   The original photo is never modified. An edit is a recipe (a small list of
   settings); a saved edited version is a NEW picture rendered from the original.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var I = {};
  var M = function () { return DHA.mapsCore; };

  /* ---------------- Organisation ---------------- */
  I.CATEGORIES = [
    { id: '', label: 'Not sorted' },
    { id: 'exterior', label: 'Exterior' },
    { id: 'living', label: 'Living room' },
    { id: 'bedroom', label: 'Bedroom' },
    { id: 'kitchen', label: 'Kitchen' },
    { id: 'bathroom', label: 'Bathroom' },
    { id: 'garden', label: 'Garden and lawn' },
    { id: 'plot', label: 'Plot or site' },
    { id: 'plan', label: 'Floor plan' },
    { id: 'other', label: 'Other' }
  ];
  I.categoryLabel = function (id) {
    for (var i = 0; i < I.CATEGORIES.length; i++) { if (I.CATEGORIES[i].id === id) { return I.CATEGORIES[i].label; } }
    return 'Not sorted';
  };
  I.cleanCategory = function (id) {
    id = String(id == null ? '' : id).trim().toLowerCase();
    return I.CATEGORIES.some(function (c) { return c.id === id; }) ? id : '';
  };
  /* "front, Lawn ,front;  corner" -> ["front","lawn","corner"] (max 10, 24 characters each) */
  I.cleanTags = function (input) {
    var parts = Array.isArray(input) ? input : String(input == null ? '' : input).split(/[,;\n]+/);
    var seen = {}, out = [];
    parts.forEach(function (t) {
      t = String(t).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 24);
      if (t && !seen[t] && out.length < 10) { seen[t] = 1; out.push(t); }
    });
    return out;
  };

  /* ---------------- Limits ---------------- */
  I.MAX_BYTES = 60 * 1024 * 1024;       // one photo
  I.MAX_PIXELS = 80 * 1000 * 1000;
  I.THUMB = 480;
  I.ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
  I.MAX_PHOTOS = 12;                    // photos attached to one property

  /* ---------------- The edit recipe ---------------- */
  I.ASPECTS = [
    { id: 'orig', label: 'Original shape', ratio: 0 },
    { id: '1:1', label: 'Square 1:1', ratio: 1 },
    { id: '4:5', label: 'Portrait 4:5', ratio: 4 / 5 },
    { id: '5:4', label: 'Landscape 5:4', ratio: 5 / 4 },
    { id: '4:3', label: 'Landscape 4:3', ratio: 4 / 3 },
    { id: '3:4', label: 'Portrait 3:4', ratio: 3 / 4 },
    { id: '16:9', label: 'Wide 16:9', ratio: 16 / 9 },
    { id: '9:16', label: 'Story 9:16', ratio: 9 / 16 }
  ];
  I.MASKS = [{ id: 'none', label: 'None' }, { id: 'rounded', label: 'Rounded corners' }, { id: 'ellipse', label: 'Circle or oval' }];
  I.OVERLAYS = [{ id: 'none', label: 'None' }, { id: 'solid', label: 'Solid tint' }, { id: 'bottom', label: 'Fade from the bottom' }, { id: 'top', label: 'Fade from the top' }];
  I.FORMATS = [{ id: 'jpeg', label: 'JPG', mime: 'image/jpeg' }, { id: 'webp', label: 'WEBP', mime: 'image/webp' }, { id: 'png', label: 'PNG', mime: 'image/png' }];
  I.SIZES = [800, 1080, 1600, 2400, 3200];
  I.ZOOM_MAX = 6;

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function oneOf(v, list, d) { for (var i = 0; i < list.length; i++) { if (list[i].id === v) { return v; } } return d; }

  I.defaultRecipe = function () {
    return {
      v: 1, rot: 0, flipH: false, flipV: false, aspect: 'orig', zoom: 1, cx: 0.5, cy: 0.5,
      brightness: 0, contrast: 0, saturation: 0, blur: 0,
      overlay: { type: 'none', color: '#000000', opacity: 35 },
      mask: 'none',
      out: { format: 'jpeg', quality: 86, maxSide: 1600 }
    };
  };

  /* Accepts anything (an old or damaged record) and returns a valid recipe. */
  I.cleanRecipe = function (r) {
    var d = I.defaultRecipe();
    if (!r || typeof r !== 'object') { return d; }
    var rot = ((Math.round(num(r.rot, 0) / 90) * 90) % 360 + 360) % 360;
    var ov = r.overlay || {}, out = r.out || {};
    var color = /^#[0-9a-fA-F]{6}$/.test(ov.color) ? ov.color.toLowerCase() : d.overlay.color;
    var size = Math.round(num(out.maxSide, d.out.maxSide));
    return {
      v: 1,
      rot: rot,
      flipH: r.flipH === true, flipV: r.flipV === true,
      aspect: oneOf(r.aspect, I.ASPECTS, 'orig'),
      zoom: clamp(num(r.zoom, 1), 1, I.ZOOM_MAX),
      cx: clamp(num(r.cx, 0.5), 0, 1), cy: clamp(num(r.cy, 0.5), 0, 1),
      brightness: clamp(Math.round(num(r.brightness, 0)), -100, 100),
      contrast: clamp(Math.round(num(r.contrast, 0)), -100, 100),
      saturation: clamp(Math.round(num(r.saturation, 0)), -100, 100),
      blur: clamp(num(r.blur, 0), 0, 10),
      overlay: { type: oneOf(ov.type, I.OVERLAYS, 'none'), color: color, opacity: clamp(Math.round(num(ov.opacity, d.overlay.opacity)), 0, 100) },
      mask: oneOf(r.mask, I.MASKS, 'none'),
      out: { format: oneOf(out.format, I.FORMATS, 'jpeg'), quality: clamp(Math.round(num(out.quality, 86)), 40, 100), maxSide: clamp(size, 200, 6000) }
    };
  };

  I.isEdited = function (r) {
    var d = I.defaultRecipe(), c = I.cleanRecipe(r);
    return ['rot', 'flipH', 'flipV', 'aspect', 'zoom', 'brightness', 'contrast', 'saturation', 'blur', 'mask'].some(function (k) { return c[k] !== d[k]; }) ||
      c.overlay.type !== 'none';
  };

  /* Size of the picture after rotation (a quarter turn swaps width and height). */
  I.rotatedSize = function (w, h, rot) { return rot % 180 ? { w: h, h: w } : { w: w, h: h }; };

  /* The crop frame, in pixels of the rotated picture. zoom 1 means the largest frame of the
     chosen shape that fits; zoom 2 shows half as much, magnified. The frame never leaves the picture. */
  I.frameRect = function (recipe, srcW, srcH) {
    var r = I.cleanRecipe(recipe);
    var rs = I.rotatedSize(srcW, srcH, r.rot), Wr = rs.w, Hr = rs.h;
    var asp = I.ASPECTS.filter(function (a) { return a.id === r.aspect; })[0];
    var A = asp && asp.ratio ? asp.ratio : Wr / Hr;
    var f0w = Math.min(Wr, Hr * A), f0h = f0w / A;
    var fw = f0w / r.zoom, fh = f0h / r.zoom;
    var x = clamp(r.cx * Wr - fw / 2, 0, Wr - fw), y = clamp(r.cy * Hr - fh / 2, 0, Hr - fh);
    return { x: x, y: y, w: fw, h: fh, Wr: Wr, Hr: Hr, aspect: A };
  };

  /* Where the frame centre should be stored so the frame stays inside (0..1 of the rotated picture). */
  I.clampCentre = function (recipe, srcW, srcH) {
    var r = I.cleanRecipe(recipe), f = I.frameRect(r, srcW, srcH);
    return { cx: (f.x + f.w / 2) / f.Wr, cy: (f.y + f.h / 2) / f.Hr };
  };

  /* Output size in pixels. Never larger than the picture itself (no fake enlargement). */
  I.outputSize = function (recipe, srcW, srcH) {
    var r = I.cleanRecipe(recipe), f = I.frameRect(r, srcW, srcH);
    var longest = Math.max(f.w, f.h), target = Math.min(r.out.maxSide, longest), k = target / longest;
    return { w: Math.max(1, Math.round(f.w * k)), h: Math.max(1, Math.round(f.h * k)), k: k, enlarged: false };
  };

  I.filterString = function (recipe, outW) {
    var r = I.cleanRecipe(recipe), parts = [];
    if (r.brightness) { parts.push('brightness(' + (1 + r.brightness / 100).toFixed(3) + ')'); }
    if (r.contrast) { parts.push('contrast(' + (1 + r.contrast / 100).toFixed(3) + ')'); }
    if (r.saturation) { parts.push('saturate(' + (1 + r.saturation / 100).toFixed(3) + ')'); }
    if (r.blur > 0) { parts.push('blur(' + (r.blur * (outW || 1000) / 1000).toFixed(2) + 'px)'); }
    return parts.join(' ') || 'none';
  };

  /* A masked picture needs transparency; JPG cannot hold it. */
  I.maskNeedsAlpha = function (recipe) { var r = I.cleanRecipe(recipe); return r.mask !== 'none' && r.out.format === 'jpeg'; };

  /* "photo.jpg" -> "photo" ; edited-version names */
  I.baseName = function (fileName) { return M() ? M().nameFromFile(fileName) : String(fileName || 'Photo'); };
  I.versionName = function (name) { return (String(name || 'Photo').replace(/ – edited( \d+)?$/, '') + ' – edited').slice(0, 120); };

  /* ---------------- Photos attached to a property ----------------
     Stored in the property form as one comma-separated string of image ids. */
  I.parsePhotoIds = function (s) {
    var seen = {}, out = [];
    String(s == null ? '' : s).split(',').forEach(function (id) {
      id = id.trim();
      if (/^[A-Za-z0-9_\-]{6,64}$/.test(id) && !seen[id] && out.length < I.MAX_PHOTOS) { seen[id] = 1; out.push(id); }
    });
    return out;
  };
  I.joinPhotoIds = function (ids) { return I.parsePhotoIds(Array.isArray(ids) ? ids.join(',') : ids).join(','); };

  /* ====================================================================
     Browser rendering
     ==================================================================== */
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  I.filterSupported = function () {
    try { return typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype; } catch (e) { return false; }
  };

  /* Applies `recipe` to `src` (an ImageBitmap or canvas of srcW x srcH) and returns a canvas.
     `maxSide` overrides the recipe's own output size (used for previews). Transparent
     where a mask cuts the picture, unless `opaque` (JPG) is asked for. */
  I.render = function (src, srcW, srcH, recipe, maxSide, opaque) {
    var r = I.cleanRecipe(recipe);
    if (maxSide) { r.out.maxSide = maxSide; }
    var f = I.frameRect(r, srcW, srcH), o = I.outputSize(r, srcW, srcH);

    // A big photo shown small is first reduced in halving steps, or fine detail turns to noise.
    var k = o.k;
    if (k < 0.5 && M()) {
      var pre = M().scaleToCanvas(src, srcW, srcH, Math.max(8, Math.ceil(Math.max(srcW, srcH) * k * 1.25)));
      src = pre; srcW = pre.width; srcH = pre.height;
      f = I.frameRect(r, srcW, srcH); o = I.outputSize(r, srcW, srcH);
    }

    var out = canvas(o.w, o.h), ctx = out.getContext('2d');
    var keepAlpha = !opaque && r.out.format !== 'jpeg';
    if (!keepAlpha || r.mask === 'none') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height); }

    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    if (I.filterSupported()) { ctx.filter = I.filterString(r, out.width); }
    // blur needs a little extra picture around the frame so its edges do not fade to white
    var grow = r.blur > 0 ? 1 + (4 * r.blur * out.width / 1000) / Math.max(8, Math.min(out.width, out.height)) : 1;
    var sx = out.width / f.w, sy = out.height / f.h;
    ctx.translate(out.width / 2, out.height / 2);
    ctx.scale(grow, grow);
    ctx.translate(-out.width / 2, -out.height / 2);
    ctx.scale(sx, sy);
    ctx.translate(-f.x, -f.y);
    ctx.translate(f.Wr / 2, f.Hr / 2);
    ctx.rotate(r.rot * Math.PI / 180);
    ctx.scale(r.flipH ? -1 : 1, r.flipV ? -1 : 1);
    ctx.drawImage(src, -srcW / 2, -srcH / 2);
    ctx.restore();

    var ov = r.overlay;
    if (ov.type !== 'none' && ov.opacity > 0) {
      ctx.save();
      ctx.globalAlpha = ov.opacity / 100;
      if (ov.type === 'solid') { ctx.fillStyle = ov.color; }
      else {
        var g = ctx.createLinearGradient(0, ov.type === 'bottom' ? out.height : 0, 0, ov.type === 'bottom' ? out.height * 0.35 : out.height * 0.65);
        g.addColorStop(0, ov.color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
      }
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.restore();
    }

    if (r.mask !== 'none') {
      var m = canvas(out.width, out.height), mc = m.getContext('2d');
      mc.fillStyle = '#000';
      mc.beginPath();
      if (r.mask === 'ellipse') { mc.ellipse(out.width / 2, out.height / 2, out.width / 2, out.height / 2, 0, 0, Math.PI * 2); }
      else {
        var rad = Math.min(out.width, out.height) * 0.08, w = out.width, h = out.height;
        mc.moveTo(rad, 0); mc.arcTo(w, 0, w, h, rad); mc.arcTo(w, h, 0, h, rad); mc.arcTo(0, h, 0, 0, rad); mc.arcTo(0, 0, w, 0, rad); mc.closePath();
      }
      mc.fill();
      var cutc = canvas(out.width, out.height), cc = cutc.getContext('2d');
      cc.drawImage(out, 0, 0);
      cc.globalCompositeOperation = 'destination-in';
      cc.drawImage(m, 0, 0);
      if (keepAlpha) { return cutc; }
      var flat = canvas(out.width, out.height), fc = flat.getContext('2d');   // JPG cannot be transparent: corners become white
      fc.fillStyle = '#ffffff'; fc.fillRect(0, 0, flat.width, flat.height); fc.drawImage(cutc, 0, 0);
      return flat;
    }
    return out;
  };

  /* Encodes a canvas using the recipe's output settings. Resolves { blob, mime, format, fellBack }.
     If the browser cannot write the format asked for it falls back to PNG and says so. */
  I.encode = function (cv, recipe) {
    var r = I.cleanRecipe(recipe);
    var fmt = I.FORMATS.filter(function (f) { return f.id === r.out.format; })[0];
    return new Promise(function (resolve, reject) {
      cv.toBlob(function (blob) {
        if (!blob) { reject(new Error('The picture could not be encoded.')); return; }
        resolve({ blob: blob, mime: blob.type, format: blob.type === fmt.mime ? fmt.id : 'png', fellBack: blob.type !== fmt.mime });
      }, fmt.mime, fmt.id === 'png' ? undefined : r.out.quality / 100);
    });
  };

  DHA.imagesCore = I;
  if (typeof module !== 'undefined' && module.exports) { module.exports = I; }
})(typeof window !== 'undefined' ? window : globalThis);
