/* ==========================================================================
   DHA Estate Studio - export.js  (Stage 11)
   DHA.exporter: turns a chosen design into a PNG, JPG or PDF file on this computer.
     DHA.exporter.make(ad, options, onStep)  -> Promise<{ blob, name, w, h, format, bytes, verified }>
     DHA.exporter.open({ ad, edits?, unsaved? }) -> the export dialog
   The design is drawn again at the exact pixel size asked for (text and shapes are vector,
   so they stay sharp), pictures are decoded at up to 4096 px, and nothing leaves this
   computer. The result is checked by reading the finished file back before it is offered.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  var X = DHA.exportCore;
  var esc = function (s) { return DHA.esc(s); };
  var T = function () { return DHA.templates; };
  var KEY = 'export.prefs';
  var FORMATS = {
    png: { id: 'png', label: 'PNG', ext: 'png', mime: 'image/png', hint: 'Sharpest. Best for WhatsApp and for editing later. Larger files.' },
    jpg: { id: 'jpg', label: 'JPG', ext: 'jpg', mime: 'image/jpeg', hint: 'Smaller files. Good for Facebook, Instagram and sending by message.' },
    pdf: { id: 'pdf', label: 'PDF', ext: 'pdf', mime: 'application/pdf', hint: 'One page, the size of the picture. Good for printing and email.' }
  };
  var JPG_Q = [{ v: 0.98, label: 'Maximum (98%) - biggest file' }, { v: 0.92, label: 'High (92%) - recommended' }, { v: 0.8, label: 'Smaller file (80%)' }];
  var PDF_Q = [{ v: 'standard', label: 'Standard - small file (picture stored as JPG, 95%)' }, { v: 'lossless', label: 'Lossless - exact pixels, much larger file' }];
  var MAX_PICTURE = 4096;   // longest side photos are decoded at

  function fail(msg, cause) { var e = new Error(msg); e.userMessage = msg; e.cause = cause; return e; }
  function nextFrame() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* The size of the design as drawn (a hand-edited design carries its own size). */
  function designSize(ad) {
    var ed = DHA.editorCore.validEdits(ad.edits);
    if (ed) { return { w: ed.w, h: ed.h }; }
    var f = T().format(ad.formatId); return { w: f.w, h: f.h };
  }

  function toBlob(canvas, type, q) {
    return new Promise(function (resolve, reject) {
      try {
        canvas.toBlob(function (b) { if (b) { resolve(b); } else { reject(fail('This computer could not make a picture this large. Choose a smaller size.')); } }, type, q);
      } catch (e) { reject(fail('This computer could not make the picture. Choose a smaller size.', e)); }
    });
  }
  function readBytes(blob) { return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

  /* Raw RGB rows, deflated with the browser's own CompressionStream (zlib format, as PDF wants). */
  function losslessRgb(canvas) {
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    var rgb = new Uint8Array(w * h * 3), band = 256;
    for (var y0 = 0; y0 < h; y0 += band) {
      var rows = Math.min(band, h - y0), px = ctx.getImageData(0, y0, w, rows).data, o = y0 * w * 3;
      for (var i = 0, n = rows * w; i < n; i++) { rgb[o++] = px[i * 4]; rgb[o++] = px[i * 4 + 1]; rgb[o++] = px[i * 4 + 2]; }
    }
    var stream = new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Response(stream).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  /* ---------- the export itself ---------- */
  /* options: { format:'png'|'jpg'|'pdf', w, h, mode:'fit'|'fill', bar:'#rrggbb', jpgQuality:0.92, pdfQuality:'standard'|'lossless', name?, title? } */
  function make(ad, o, onStep) {
    var step = function (t) { if (onStep) { onStep(t); } };
    var fmt = FORMATS[o.format];
    if (!fmt) { return Promise.reject(fail('Choose PNG, JPG or PDF.')); }
    var W = Math.round(Number(o.w)), H = Math.round(Number(o.h)), mode = o.mode === 'fill' ? 'fill' : 'fit';
    var ds = designSize(ad), bad = X.checkJob(ds.w, ds.h, W, H, mode);
    if (bad) { return Promise.reject(fail(bad)); }
    var L = X.layout(ds.w, ds.h, W, H, mode), bar = /^#[0-9a-fA-F]{6}$/.test(o.bar || '') ? o.bar : '#ffffff';
    var pack = null, out = null, design = null;
    function cleanup() {
      if (design) { design.width = 0; design = null; }
      if (out) { out.width = 0; out = null; }
      if (pack) { try { pack.dispose(); } catch (e) { /* nothing to free */ } pack = null; }
    }
    step('Loading the pictures…');
    return DHA.ads.sceneFor(ad, { maxSide: Math.min(MAX_PICTURE, Math.max(L.dw, L.dh)) }).then(function (p) {
      pack = p; step('Drawing the design at ' + W + ' × ' + H + ' px…');
      return nextFrame();
    }).then(function () {
      out = document.createElement('canvas'); out.width = W; out.height = H;
      var ctx = out.getContext('2d');
      if (!ctx) { throw fail('This computer could not make a picture this large. Choose a smaller size.'); }
      if (L.exact && L.dw === W && L.dh === H) {
        DHA.scene.render(pack.scene, pack.assets, out);
      } else {
        if (!L.exact) { ctx.fillStyle = bar; ctx.fillRect(0, 0, W, H); }
        design = DHA.scene.toCanvas(pack.scene, pack.assets, L.dw);
        ctx.drawImage(design, L.dx, L.dy);
        design.width = 0; design = null;
      }
      if (o.format !== 'png') { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }   // JPG and PDF have no see-through
      step('Making the ' + fmt.label + ' file…');
      return nextFrame();
    }).then(function () {
      if (o.format === 'png') { return toBlob(out, 'image/png'); }
      if (o.format === 'jpg') { return toBlob(out, 'image/jpeg', Math.min(1, Math.max(0.5, Number(o.jpgQuality) || 0.92))); }
      var meta = { title: String(o.title || ad.title || 'Advertisement').slice(0, 160) };
      var lossless = o.pdfQuality === 'lossless' && W * H <= X.LIMITS.losslessPixels && typeof CompressionStream === 'function';
      var page = { width: W, height: H };
      var image = lossless
        ? losslessRgb(out).then(function (z) { return { kind: 'flate', w: W, h: H, data: z }; })
        : toBlob(out, 'image/jpeg', 0.95).then(readBytes).then(function (u8) {
          if (!X.isJpeg(u8)) { throw fail('The browser did not produce a JPG picture for the PDF.'); }
          var js = X.jpegSize(u8); if (!js || js.w !== W || js.h !== H || js.comps !== 3) { throw fail('The picture for the PDF has the wrong size.'); }
          return { kind: 'jpeg', w: W, h: H, data: u8 };
        });
      return image.then(function (im) { page.image = im; return new Blob([X.buildPdf([page], meta)], { type: 'application/pdf' }); });
    }).then(function (blob) {
      step('Checking the finished file…');
      return readBytes(blob.slice(0, 65536)).then(function (head) {
        var tail = readBytes(blob.slice(Math.max(0, blob.size - 16)));
        var verified;
        if (o.format === 'png') { var ps = X.pngSize(head); if (!ps || ps.w !== W || ps.h !== H) { throw fail('The PNG file came out the wrong size. Nothing was saved.'); } verified = 'PNG header reads ' + ps.w + ' × ' + ps.h + ' px'; }
        else if (o.format === 'jpg') { var js = X.jpegSize(head); if (!X.isJpeg(head) || !js || js.w !== W || js.h !== H) { throw fail('The JPG file came out the wrong size. Nothing was saved.'); } verified = 'JPG header reads ' + js.w + ' × ' + js.h + ' px'; }
        else { if (String.fromCharCode.apply(null, head.slice(0, 5)) !== '%PDF-') { throw fail('The PDF file is damaged. Nothing was saved.'); } verified = 'PDF page is ' + Math.round(W * X.PX_TO_PT * 100) / 100 + ' × ' + Math.round(H * X.PX_TO_PT * 100) / 100 + ' pt, holding one ' + W + ' × ' + H + ' px picture'; }
        return tail.then(function (t) {
          if (o.format === 'pdf' && String.fromCharCode.apply(null, t).indexOf('%%EOF') < 0) { throw fail('The PDF file is damaged. Nothing was saved.'); }
          if (!blob.size) { throw fail('The file came out empty. Nothing was saved.'); }
          return { blob: blob, w: W, h: H, format: o.format, mode: mode, bytes: blob.size, verified: verified, name: X.cleanFileName(o.name || X.fileName(ad.title, (T().style(ad.styleId) || {}).name, W, H, fmt.ext), fmt.ext), exact: L.exact };
        });
      });
    }).then(function (r) { cleanup(); return r; }, function (e) { cleanup(); throw e; });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
  }

  /* ---------- the dialog ---------- */
  var openNow = null;

  function open(opts) {
    if (openNow) { return openNow; }
    var ad0 = opts.ad;
    if (!ad0 || !ad0.id) { DHA.toast('Choose a design first', 'Select a design for a saved property, then export it.', 'info'); return null; }
    var ad = Object.assign({}, ad0);
    if (opts.edits) { ad.edits = opts.edits; ad.edited = true; }
    var style = T().style(ad.styleId) || { name: 'Design' }, ds = designSize(ad);
    var saved = DHA.settings.get(KEY, {}) || {};
    var st = {
      format: FORMATS[saved.format] ? saved.format : 'png',
      size: ad.formatId,                                  // starts at the design's own size
      scale: X.SCALES.indexOf(saved.scale) > -1 ? saved.scale : 1,
      cw: Number(saved.cw) > 0 ? Number(saved.cw) : 1080, ch: Number(saved.ch) > 0 ? Number(saved.ch) : 1080,
      mode: saved.mode === 'fill' ? 'fill' : 'fit', bar: saved.bar === '#000000' ? '#000000' : '#ffffff',
      jpgQ: JPG_Q.some(function (q) { return q.v === saved.jpgQ; }) ? saved.jpgQ : 0.92, pdfQ: saved.pdfQ === 'lossless' ? 'lossless' : 'standard',
      name: '', touched: false, busy: false, last: null, prev: null, prevToken: 0
    };
    if (opts.start) {   // "Export again": begin with the choices of an earlier export
      var sv = opts.start; st.format = FORMATS[sv.format] ? sv.format : st.format; st.mode = sv.mode === 'fill' ? 'fill' : st.mode;
      if (sv.size === 'custom') { st.size = 'custom'; st.cw = sv.w; st.ch = sv.h; } else if (X.preset(sv.size)) { st.size = sv.size; st.scale = sv.scale; }
    }
    if (!X.preset(st.size) && st.size !== 'custom') { st.size = 'story'; }

    var d = document.createElement('dialog');
    d.className = 'dialog dialog-wide exp-dialog'; d.setAttribute('aria-labelledby', 'exTitle');
    d.innerHTML =
      '<div class="dialog-body exp-dlg">' +
        '<div class="map-prev-head"><div><h2 class="dialog-title" id="exTitle">Export advertisement</h2><p class="card-sub" id="exSub"></p></div>' +
        '<button type="button" class="icon-btn" data-ex="close" aria-label="Close export">' + DHA.icon('x', 18) + '</button></div>' +
        (opts.unsaved ? '<p class="exp-note" id="exUnsaved">' + DHA.icon('info', 16) + '<span>This export includes the changes you have not saved yet. The saved design is not changed.</span></p>' : '') +
        '<div class="exp-grid">' +
          '<div class="exp-prev"><div class="exp-stage" id="exStage"><span class="tpl-ph">Drawing…</span></div><p class="exp-cap" id="exCap"></p></div>' +
          '<div class="exp-form">' +
            '<fieldset class="exp-set"><legend>File type</legend><div class="tpl-seg" id="exFmt" role="group" aria-label="File type"></div><p class="exp-hint" id="exFmtHint"></p></fieldset>' +
            '<fieldset class="exp-set"><legend>Size</legend><div class="tpl-seg" id="exSize" role="group" aria-label="Size"></div>' +
              '<p class="exp-hint" id="exSizeHint"></p>' +
              '<div class="exp-row" id="exScaleRow"><span class="exp-lbl" id="exScaleLbl">Resolution</span><div class="tpl-seg" id="exScale" role="group" aria-labelledby="exScaleLbl"></div></div>' +
              '<div class="exp-row exp-custom" id="exCustom" hidden><div class="field"><label for="exW">Width (px)</label><input class="input" id="exW" type="number" inputmode="numeric" min="' + X.LIMITS.minSide + '" max="' + X.LIMITS.maxSide + '" step="1"></div>' +
              '<span class="exp-x" aria-hidden="true">×</span><div class="field"><label for="exH">Height (px)</label><input class="input" id="exH" type="number" inputmode="numeric" min="' + X.LIMITS.minSide + '" max="' + X.LIMITS.maxSide + '" step="1"></div></div>' +
              '<p class="exp-info" id="exInfo"></p></fieldset>' +
            '<fieldset class="exp-set" id="exFitSet" hidden><legend>This size is a different shape</legend><div class="tpl-seg" id="exMode" role="group" aria-label="How to fit the design"></div>' +
              '<div class="exp-row" id="exBarRow"><span class="exp-lbl" id="exBarLbl">Bars</span><div class="tpl-seg" id="exBar" role="group" aria-labelledby="exBarLbl"></div></div><p class="exp-hint" id="exModeHint"></p></fieldset>' +
            '<div class="field" id="exQRow" hidden><label for="exQ" id="exQLbl">Quality</label><select class="input" id="exQ"></select><p class="exp-hint" id="exQHint"></p></div>' +
            '<div class="field"><label for="exName">File name</label><input class="input" id="exName" type="text" maxlength="120" autocomplete="off" spellcheck="false"></div>' +
          '</div>' +
        '</div>' +
        '<p class="exp-msg" id="exMsg" role="status" aria-live="polite"></p>' +
        '<div class="exp-done" id="exDone" hidden></div>' +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-ex="close" id="exCancel">Close</button>' +
        '<button type="button" class="btn btn-gold" id="exGo">' + DHA.icon('download', 16) + '<span>Export</span></button></div>' +
      '</div>';
    document.body.appendChild(d);
    var $ = function (id) { return DHA.$('#' + id, d); };
    $('exSub').textContent = (ad.title || 'Advertisement') + ' · ' + style.name + (ad.edited ? ' · edited by hand' : '');
    DHA.hydrateIcons && DHA.hydrateIcons(d);

    function chip(attr, val, on, html, title, dis) {
      return '<button type="button" class="map-chip' + (on ? ' is-on' : '') + '" ' + attr + '="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (title ? ' title="' + esc(title) + '"' : '') + (dis ? ' disabled' : '') + '>' + html + '</button>';
    }
    function dims() {
      if (st.size === 'custom') { return { w: Math.round(Number(st.cw)), h: Math.round(Number(st.ch)) }; }
      var p = X.preset(st.size); return X.scaleSize(p.w, p.h, st.scale);
    }
    function pdfLosslessOk(dm) { return dm.w * dm.h <= X.LIMITS.losslessPixels && typeof CompressionStream === 'function'; }

    function currentName(dm) { return X.fileName(ad.title, style.name, dm.w, dm.h, FORMATS[st.format].ext); }

    function problem(dm) { return X.checkJob(ds.w, ds.h, dm.w, dm.h, st.mode); }

    /* Redraws every control from the state. */
    function paint() {
      var dm = dims(), f = FORMATS[st.format], err = problem(dm);
      $('exFmt').innerHTML = Object.keys(FORMATS).map(function (k) { return chip('data-fmt', k, k === st.format, esc(FORMATS[k].label)); }).join('');
      $('exFmtHint').textContent = f.hint;
      $('exSize').innerHTML = X.PRESETS.map(function (p) {
        return chip('data-size', p.id, st.size === p.id, esc(p.label) + ' <span>' + p.w + '×' + p.h + '</span>' + (p.id === ad.formatId ? ' <span class="exp-own">this design</span>' : ''), p.names.join(', '));
      }).join('') + chip('data-size', 'custom', st.size === 'custom', 'Custom size');
      var preset = X.preset(st.size);
      $('exSizeHint').textContent = preset ? 'Fits ' + preset.names.join(', ') + '.' : 'Any size from ' + X.LIMITS.minSide + ' to ' + X.LIMITS.maxSide + ' px on each side.';
      $('exScaleRow').hidden = st.size === 'custom';
      $('exScale').innerHTML = X.SCALES.map(function (k) {
        var sz = preset ? X.scaleSize(preset.w, preset.h, k) : { w: 0, h: 0 };
        return chip('data-scale', k, st.scale === k, k + '×', preset ? sz.w + ' × ' + sz.h + ' px' : '', !!preset && !!X.checkSize(sz.w, sz.h));
      }).join('');
      $('exCustom').hidden = st.size !== 'custom';
      if (st.size === 'custom') { if (document.activeElement !== $('exW')) { $('exW').value = st.cw; } if (document.activeElement !== $('exH')) { $('exH').value = st.ch; } }
      var okSize = !X.checkSize(dm.w, dm.h), L = okSize ? X.layout(ds.w, ds.h, dm.w, dm.h, st.mode) : null;
      $('exInfo').textContent = okSize ? dm.w + ' × ' + dm.h + ' px · ' + X.megapixels(dm.w, dm.h) + ' megapixels' : '';
      var differs = !!L && !L.exact;
      $('exFitSet').hidden = !differs;
      if (differs) {
        var crop = Math.round(X.cropShare(ds.w, ds.h, dm.w, dm.h) * 100);
        $('exMode').innerHTML = chip('data-mode', 'fit', st.mode === 'fit', 'Keep whole design') + chip('data-mode', 'fill', st.mode === 'fill', 'Fill the picture');
        $('exBarRow').hidden = st.mode !== 'fit';
        $('exBar').innerHTML = chip('data-bar', '#ffffff', st.bar === '#ffffff', 'White') + chip('data-bar', '#000000', st.bar === '#000000', 'Black');
        $('exModeHint').textContent = st.mode === 'fit' ? 'The whole design is kept and the spare space becomes ' + (st.bar === '#000000' ? 'black' : 'white') + ' bars.' : 'The design is enlarged to cover the picture, so about ' + crop + '% of it is cropped at the edges. Check that no text is cut off.';
      }
      var qRow = $('exQRow'); qRow.hidden = st.format === 'png';
      if (st.format === 'jpg') {
        $('exQLbl').textContent = 'JPG quality'; $('exQ').innerHTML = JPG_Q.map(function (q) { return '<option value="' + q.v + '"' + (q.v === st.jpgQ ? ' selected' : '') + '>' + esc(q.label) + '</option>'; }).join('');
        $('exQHint').textContent = '';
      } else if (st.format === 'pdf') {
        var ll = pdfLosslessOk(dm), cur = st.pdfQ === 'lossless' && ll ? 'lossless' : 'standard';
        $('exQLbl').textContent = 'PDF quality';
        $('exQ').innerHTML = PDF_Q.map(function (q) { return '<option value="' + q.v + '"' + (q.v === cur ? ' selected' : '') + (q.v === 'lossless' && !ll ? ' disabled' : '') + '>' + esc(q.label) + '</option>'; }).join('');
        $('exQHint').textContent = ll ? '' : 'Lossless is available up to ' + Math.round(X.LIMITS.losslessPixels / 1e6) + ' megapixels.';
      }
      if (!st.touched) { st.name = currentName(dm); }
      if (document.activeElement !== $('exName')) { $('exName').value = st.name; }
      $('exMsg').textContent = err || ''; $('exMsg').className = 'exp-msg' + (err ? ' is-error' : '');
      $('exGo').disabled = !!err || st.busy;
      $('exW').setAttribute('aria-invalid', st.size === 'custom' && !!err ? 'true' : 'false'); $('exH').setAttribute('aria-invalid', st.size === 'custom' && !!err ? 'true' : 'false');
      drawPreview(dm, err);
    }

    /* A small picture of what the file will look like (bars or cropping included). */
    function drawPreview(dm, err) {
      var stage = $('exStage'), cap = $('exCap');
      if (!st.prev || err) { cap.textContent = err ? 'No preview for this size.' : ''; if (err) { var o = stage.querySelector('canvas'); if (o) { o.style.opacity = '0.25'; } } if (!st.prev) { return; } }
      var cv = stage.querySelector('canvas'), box = 300, k = box / Math.max(dm.w, dm.h);
      if (err) { return; }
      var pw = Math.max(1, Math.round(dm.w * k)), ph = Math.max(1, Math.round(dm.h * k));
      if (!cv) { stage.innerHTML = ''; cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); stage.appendChild(cv); }
      cv.style.opacity = ''; cv.width = pw; cv.height = ph;
      var L = X.layout(ds.w, ds.h, dm.w, dm.h, st.mode), ctx = cv.getContext('2d');
      ctx.fillStyle = L.exact ? '#ffffff' : st.bar; ctx.fillRect(0, 0, pw, ph);
      var dwp = Math.max(1, Math.round(L.dw * k));
      var small = DHA.scene.toCanvas(st.prev.scene, st.prev.assets, dwp);
      ctx.drawImage(small, Math.round(L.dx * k), Math.round(L.dy * k)); small.width = 0;
      cv.setAttribute('aria-label', 'Preview of the exported ' + dm.w + ' by ' + dm.h + ' picture');
      cap.textContent = 'Preview of the file: ' + dm.w + ' × ' + dm.h + ' px';
    }

    function loadPreview() {
      var my = ++st.prevToken;
      DHA.ads.sceneFor(ad, { maxSide: 700 }).then(function (p) {
        if (my !== st.prevToken || !openNow) { p.dispose(); return; }
        if (st.prev) { st.prev.dispose(); }
        st.prev = p; paint();
      }).catch(function () { $('exStage').innerHTML = '<span class="tpl-ph">The preview could not be drawn. You can still export.</span>'; });
    }

    function remember() {
      try { DHA.settings.set(KEY, { format: st.format, scale: st.scale, cw: st.cw, ch: st.ch, mode: st.mode, bar: st.bar, jpgQ: st.jpgQ, pdfQ: st.pdfQ }); } catch (e) { /* preferences are a convenience */ }
    }

    function setBusy(b) {
      st.busy = b; d.classList.toggle('is-busy', b);
      DHA.$$('button, input, select', d).forEach(function (el) { if (el.id === 'exGo' || el.getAttribute('data-ex') === 'close') { return; } el.disabled = b || el.hasAttribute('data-keepdis'); });
      $('exGo').disabled = b; $('exCancel').disabled = b; DHA.$$('[data-ex="close"]', d).forEach(function (x) { x.disabled = b; });
      $('exGo').querySelector('span').textContent = b ? 'Exporting…' : 'Export';
      d.setAttribute('aria-busy', b ? 'true' : 'false');
      if (!b) { paint(); }
    }

    function run() {
      var dm = dims(), err = problem(dm); if (err || st.busy) { return; }
      remember(); $('exDone').hidden = true; $('exDone').innerHTML = '';
      var o = { format: st.format, w: dm.w, h: dm.h, mode: st.mode, bar: st.bar, jpgQuality: st.jpgQ, pdfQuality: st.pdfQ, name: st.name, title: ad.title };
      setBusy(true);
      make(ad, o, function (t) { $('exMsg').className = 'exp-msg'; $('exMsg').textContent = t; }).then(function (r) {
        st.last = r; download(r.blob, r.name);
        return DHA.ads.noteExport(ad.id, { format: r.format, w: r.w, h: r.h, mode: r.exact ? '' : r.mode, file: r.name, bytes: r.bytes, unsaved: !!opts.unsaved }).catch(function () { return null; }).then(function () { return r; });
      }).then(function (r) {
        setBusy(false);
        $('exMsg').className = 'exp-msg is-ok'; $('exMsg').textContent = 'Exported ' + r.name;
        $('exDone').hidden = false;
        $('exDone').innerHTML = '<strong>' + DHA.icon('circle-check', 16) + esc(r.name) + '</strong><span>' + r.w + ' × ' + r.h + ' px · ' + X.fmtBytes(r.bytes) + ' · ' + esc(r.verified) + '.</span>' +
          '<span>Your browser saved it where it keeps downloads (or asked you where, if it is set to). Nothing was uploaded anywhere.</span>' +
          '<button type="button" class="btn btn-outline btn-sm" data-ex="again">' + DHA.icon('download', 14) + 'Download again</button>';
        DHA.hydrateIcons && DHA.hydrateIcons($('exDone'));
        if (opts.onDone) { try { opts.onDone(r); } catch (e) { /* the caller's problem */ } }
      }, function (e) {
        setBusy(false);
        $('exMsg').className = 'exp-msg is-error'; $('exMsg').textContent = (e && e.userMessage) || 'The export did not work. Try a smaller size, or a different file type.';
        if (window.console) { console.error('[DHA] export failed', e); }
      });
    }

    d.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) { return; }
      var v;
      if (b.hasAttribute('data-ex')) {
        var a = b.getAttribute('data-ex');
        if (a === 'close') { d.close(); } else if (a === 'again' && st.last) { download(st.last.blob, st.last.name); }
        return;
      }
      if (b.id === 'exGo') { run(); return; }
      if (b.hasAttribute('data-fmt')) { st.format = b.getAttribute('data-fmt'); }
      else if (b.hasAttribute('data-size')) { v = b.getAttribute('data-size'); st.size = v; if (v === 'custom' && st.last) { st.cw = st.last.w; st.ch = st.last.h; } }
      else if (b.hasAttribute('data-scale')) { st.scale = Number(b.getAttribute('data-scale')); }
      else if (b.hasAttribute('data-mode')) { st.mode = b.getAttribute('data-mode'); }
      else if (b.hasAttribute('data-bar')) { st.bar = b.getAttribute('data-bar'); }
      else { return; }
      $('exDone').hidden = true; paint();
      var again = DHA.$('[aria-pressed="true"]', b.parentNode); if (again) { again.focus({ preventScroll: true }); }
    });
    d.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'exW') { st.cw = t.value; paint(); }
      else if (t.id === 'exH') { st.ch = t.value; paint(); }
      else if (t.id === 'exName') { st.name = t.value; st.touched = true; }
    });
    d.addEventListener('change', function (e) {
      if (e.target.id === 'exQ') { if (st.format === 'jpg') { st.jpgQ = Number(e.target.value); } else { st.pdfQ = e.target.value; } paint(); }
      if (e.target.id === 'exName') { st.name = X.cleanFileName(e.target.value, FORMATS[st.format].ext).replace(new RegExp('\\.' + FORMATS[st.format].ext + '$'), ''); st.touched = true; e.target.value = st.name; }
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !st.busy) { e.preventDefault(); run(); } });
    d.addEventListener('cancel', function (e) { if (st.busy) { e.preventDefault(); } });   // Esc does not interrupt a running export
    d.addEventListener('mousedown', function (e) { if (e.target === d && !st.busy) { d.close(); } });
    d.addEventListener('close', function () {
      st.prevToken++; if (st.prev) { st.prev.dispose(); st.prev = null; }
      st.last = null; openNow = null; if (d.parentNode) { d.parentNode.removeChild(d); }
    });

    openNow = d; d.showModal(); paint(); loadPreview();
    var go = $('exGo'); if (go && !go.disabled) { go.focus({ preventScroll: true }); }
    return d;
  }

  DHA.exporter = { make: make, open: open, download: download, designSize: designSize, FORMATS: FORMATS };
})();
