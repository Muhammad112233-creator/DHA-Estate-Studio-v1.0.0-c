/* ==========================================================================
   DHA Estate Studio - image-editor.js
   The photo editor (Stage 6): crop (by shape + drag + zoom), rotate, flip,
   brightness, contrast, saturation, blur, colour overlay, mask, and the
   output format, quality and size.

   - The original is never touched. Saving always writes a NEW edited picture.
   - What you see in the big preview is what will be saved.
   - While you edit, a reduced working copy (up to WORK_SIDE pixels) is used so
     the page stays quick. The full-size original is decoded only once, when you
     save, and released straight after.
   - CPU only: Canvas 2D, no WebGL.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var C = function () { return DHA.mapsCore; };
  var I = function () { return DHA.imagesCore; };
  var esc = function (s) { return DHA.esc(s); };
  var WORK_SIDE = 2000;

  var active = null;
  function disposeActive() { if (active) { var a = active; active = null; a.dispose(); } }
  window.addEventListener('hashchange', function () {
    setTimeout(function () { if (active && !document.body.contains(active.root)) { disposeActive(); } }, 60);
  });
  function errText(err, fallback) { return (err && err.userMessage) || fallback || DHA.dbMessages.unknown; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  DHA.views.imageEditor = function (root, imageId) {
    disposeActive();
    var S = {
      rec: null, parent: null, blob: null, work: null, recipe: I().defaultRecipe(), baseline: '',
      saving: false, queued: false, last: null, ovKey: '', ovBase: null, estTimer: 0, estToken: 0
    };
    var el = {};
    var ro = null;
    function guard(e) { if (isDirty()) { e.preventDefault(); e.returnValue = ''; return ''; } }
    var me = {
      root: root,
      dispose: function () {
        if (ro) { ro.disconnect(); }
        clearTimeout(S.estTimer);
        window.removeEventListener('beforeunload', guard);
        window.removeEventListener('keydown', onWinKey);
        if (S.work) { S.work.width = 0; S.work.height = 0; S.work = null; }
        if (S.ovBase) { S.ovBase.width = 0; S.ovBase = null; }
        S.last = null;
      }
    };
    active = me;

    function key(r) { return JSON.stringify(I().cleanRecipe(r)); }
    function isDirty() { return !!S.work && key(S.recipe) !== S.baseline; }

    root.innerHTML = '<div class="muted" style="padding:24px 0">Opening photo…</div>';
    function fail(err) {
      if (window.console && !(err && err.userMessage)) { console.error('[DHA] Image editor failed:', err); }
      root.innerHTML = '<div class="card card-pad"><h1 class="card-title" id="viewTitle" tabindex="-1">This photo could not be opened</h1>' +
        '<p class="muted" style="margin-top:6px">' + esc(errText(err, 'Something went wrong while opening the photo.')) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" data-go="images">Back to the library</button></div>';
    }

    function start() {
      return DHA.images.get(imageId).then(function (rec) {
        if (!rec) { throw { userMessage: 'That photo no longer exists. It may have been deleted.' }; }
        S.rec = rec;
        return rec.kind === 'edited' ? DHA.images.get(rec.parentId) : rec;
      }).then(function (parent) {
        if (!parent) { throw { userMessage: 'The original photo this edited version was made from has been deleted, so it cannot be edited again. You can still use it as it is.' }; }
        S.parent = parent;
        return DHA.images.getFile(parent.id);
      }).then(function (blob) {
        if (!blob) { throw { userMessage: 'The stored file for this photo is missing. Delete the entry and add the photo again.' }; }
        S.blob = blob;
        return C().decodeImage(blob);
      }).then(function (bmp) {
        S.work = C().scaleToCanvas(bmp, bmp.width, bmp.height, WORK_SIDE);
        S.srcW = bmp.width; S.srcH = bmp.height;
        if (bmp.close) { bmp.close(); }
        S.recipe = S.rec.kind === 'edited' ? I().cleanRecipe(S.rec.recipe) : I().defaultRecipe();
        S.baseline = S.rec.kind === 'edited' ? key(S.recipe) : key(I().defaultRecipe());
        build();
        syncControls();
        schedule();
        estimateSoon();
      }).catch(fail);
    }

    /* ---------------- layout ---------------- */
    function slider(id, label, min, max, step) {
      return '<div class="ed-row"><label for="' + id + '">' + label + '</label><output id="' + id + 'V" for="' + id + '"></output>' +
        '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"></div>';
    }
    function opts(list, withLabel) {
      return list.map(function (o) { return '<option value="' + o.id + '">' + esc(o.label) + '</option>'; }).join('');
    }

    function build() {
      var edited = S.rec.kind === 'edited';
      root.innerHTML =
        '<div class="create-head"><div><div class="eyebrow">Photo editor</div>' +
        '<h1 id="viewTitle" tabindex="-1">' + esc(S.rec.name) + '</h1>' +
        '<p>' + (edited ? 'Editing an edited version. The original photo “' + esc(S.parent.name) + '” stays exactly as it is.' : 'Edits are saved as a new picture. “' + esc(S.parent.name) + '” stays exactly as you uploaded it.') + '</p></div>' +
        '<button type="button" class="btn btn-outline" id="edBack">' + DHA.icon('chevron-left', 18) + 'Back to the library</button></div>' +

        '<div class="crop-layout ed-layout">' +
        '<section class="card crop-stage-card" aria-label="Preview">' +
          '<div class="crop-toolbar" role="toolbar" aria-label="Position and zoom">' +
            '<div class="seg" role="group" aria-label="Zoom">' +
              '<button type="button" class="seg-btn" id="edZOut" aria-label="Zoom out">' + DHA.icon('minus', 16) + '</button>' +
              '<span class="seg-label" id="edZLabel">100%</span>' +
              '<button type="button" class="seg-btn" id="edZIn" aria-label="Zoom in">' + DHA.icon('plus', 16) + '</button>' +
              '<button type="button" class="seg-btn" id="edZFit">Whole photo</button></div>' +
            '<span class="ed-size" id="edSize" role="status" aria-live="polite"></span>' +
          '</div>' +
          '<div class="crop-stage ed-stage" id="edStage"><canvas id="edCanvas" tabindex="0" role="application" aria-label="Photo preview. Drag to move the picture inside the frame. Arrow keys move it, plus and minus zoom."></canvas>' +
            '<div class="crop-loading" id="edLoading" hidden>Drawing…</div></div>' +
          '<p class="crop-hint">This is exactly what will be saved. Drag the picture to move it inside the frame. Scroll or pinch to zoom. With the preview focused: arrow keys move it, <kbd>+</kbd> <kbd>&minus;</kbd> zoom.</p>' +
          '<div class="ed-over"><canvas id="edOver" width="10" height="10" aria-hidden="true"></canvas><p class="crop-hint" id="edOverText"></p></div>' +
        '</section>' +

        '<aside class="crop-side ed-side">' +
          '<section class="card card-pad ed-card" aria-labelledby="edT1"><h2 class="card-title" id="edT1">Shape and position</h2>' +
            '<div class="field"><label for="edAspect">Crop shape</label><select class="input" id="edAspect">' + opts(I().ASPECTS) + '</select></div>' +
            slider('edZoom', 'Zoom', 1, I().ZOOM_MAX, 0.02) +
            '<div class="ed-btns" role="group" aria-label="Rotate and flip">' +
              '<button type="button" class="btn btn-outline btn-sm" id="edRotL">' + DHA.icon('rotate-ccw', 16) + 'Rotate left</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="edRotR">' + DHA.icon('rotate-cw', 16) + 'Rotate right</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="edFlipH" aria-pressed="false">' + DHA.icon('flip-horizontal', 16) + 'Flip across</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="edFlipV" aria-pressed="false">' + DHA.icon('flip-vertical', 16) + 'Flip upside down</button></div></section>' +
          '<section class="card card-pad ed-card" aria-labelledby="edT2"><h2 class="card-title" id="edT2">Look</h2>' +
            slider('edBright', 'Brightness', -100, 100, 1) + slider('edContrast', 'Contrast', -100, 100, 1) +
            slider('edSat', 'Colour strength', -100, 100, 1) + slider('edBlur', 'Blur', 0, 10, 0.5) +
            '<p class="field-msg" id="edFilterWarn" hidden>This browser cannot apply brightness, contrast, colour or blur, so those sliders have no effect. Use a current Chrome or Edge.</p></section>' +
          '<section class="card card-pad ed-card" aria-labelledby="edT3"><h2 class="card-title" id="edT3">Overlay and mask</h2>' +
            '<div class="field"><label for="edOv">Overlay</label><select class="input" id="edOv">' + opts(I().OVERLAYS) + '</select></div>' +
            '<div id="edOvMore"><div class="ed-row ed-colour"><label for="edOvColor">Overlay colour</label><input type="color" id="edOvColor" aria-label="Overlay colour"></div>' + slider('edOvOp', 'Overlay strength', 0, 100, 1) + '</div>' +
            '<div class="field" style="margin-top:12px"><label for="edMask">Mask</label><select class="input" id="edMask">' + opts(I().MASKS) + '</select>' +
            '<div class="field-msg" id="edMaskNote"></div></div></section>' +
          '<section class="card card-pad ed-card" aria-labelledby="edT4"><h2 class="card-title" id="edT4">Save as</h2>' +
            '<div class="field"><label for="edFormat">File type</label><select class="input" id="edFormat">' + opts(I().FORMATS) + '</select><div class="field-msg" id="edFmtNote"></div></div>' +
            '<div id="edQRow">' + slider('edQuality', 'Quality (smaller file ← → sharper)', 40, 100, 1) + '</div>' +
            '<div class="field" style="margin-top:12px"><label for="edMax">Longest side</label><select class="input" id="edMax">' +
              I().SIZES.map(function (n) { return '<option value="' + n + '">' + n + ' px</option>'; }).join('') + '</select>' +
              '<div class="field-msg">A photo is never enlarged beyond its real size.</div></div>' +
            '<div class="field" style="margin-top:12px"><label for="edName">Name</label><input class="input" id="edName" maxlength="120" autocomplete="off"><div class="field-msg" id="edNameMsg"></div></div>' +
            '<div class="ed-actions"><button type="button" class="btn btn-gold" id="edSaveNew">' + DHA.icon('circle-check', 18) + '<span>Save as new version</span></button>' +
              (edited ? '<button type="button" class="btn btn-outline" id="edUpdate">Update this version</button>' : '') +
              '<button type="button" class="btn btn-ghost" id="edReset">' + DHA.icon('rotate-ccw', 16) + 'Reset all</button></div>' +
            '<p class="field-msg ed-status" id="edStatus" role="status" aria-live="polite"></p></section>' +
        '</aside></div>';

      ['edStage', 'edCanvas', 'edLoading', 'edZLabel', 'edSize', 'edOver', 'edOverText', 'edAspect', 'edZoom', 'edBright', 'edContrast', 'edSat', 'edBlur',
        'edOv', 'edOvColor', 'edOvOp', 'edOvMore', 'edMask', 'edMaskNote', 'edFormat', 'edFmtNote', 'edQuality', 'edQRow', 'edMax', 'edName', 'edNameMsg',
        'edSaveNew', 'edUpdate', 'edReset', 'edStatus', 'edFilterWarn', 'edFlipH', 'edFlipV'].forEach(function (k) { el[k] = DHA.$('#' + k, root); });
      el.ctx = el.edCanvas.getContext('2d');
      el.edName.value = S.rec.kind === 'edited' ? S.rec.name : I().versionName(S.parent.name);
      if (!I().filterSupported()) { el.edFilterWarn.hidden = false; }
      wire();
      ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { resizeCanvas(); }) : null;
      if (ro) { ro.observe(el.edStage); }
      resizeCanvas();
      window.addEventListener('beforeunload', guard);
      window.addEventListener('keydown', onWinKey);
    }

    /* ---------------- recipe <-> controls ---------------- */
    function out(id, text) { var o = DHA.$('#' + id + 'V', root); if (o) { o.textContent = text; } }
    function syncControls() {
      var r = S.recipe = I().cleanRecipe(S.recipe);
      el.edAspect.value = r.aspect;
      el.edZoom.value = r.zoom; out('edZoom', Math.round(r.zoom * 100) + '%');
      el.edBright.value = r.brightness; out('edBright', (r.brightness > 0 ? '+' : '') + r.brightness);
      el.edContrast.value = r.contrast; out('edContrast', (r.contrast > 0 ? '+' : '') + r.contrast);
      el.edSat.value = r.saturation; out('edSat', (r.saturation > 0 ? '+' : '') + r.saturation);
      el.edBlur.value = r.blur; out('edBlur', r.blur ? String(r.blur) : 'Off');
      el.edOv.value = r.overlay.type; el.edOvColor.value = r.overlay.color; el.edOvOp.value = r.overlay.opacity; out('edOvOp', r.overlay.opacity + '%');
      el.edOvMore.hidden = r.overlay.type === 'none';
      el.edMask.value = r.mask;
      el.edFormat.value = r.out.format; el.edQuality.value = r.out.quality; out('edQuality', String(r.out.quality));
      el.edQRow.hidden = r.out.format === 'png';
      el.edMax.value = String(r.out.maxSide);
      if (!DHA.$('#edMax option[value="' + r.out.maxSide + '"]', root)) {
        var o = document.createElement('option'); o.value = String(r.out.maxSide); o.textContent = r.out.maxSide + ' px'; el.edMax.appendChild(o); el.edMax.value = String(r.out.maxSide);
      }
      el.edFlipH.setAttribute('aria-pressed', r.flipH ? 'true' : 'false'); el.edFlipH.classList.toggle('is-on', r.flipH);
      el.edFlipV.setAttribute('aria-pressed', r.flipV ? 'true' : 'false'); el.edFlipV.classList.toggle('is-on', r.flipV);
      el.edMaskNote.textContent = r.mask !== 'none' && r.out.format === 'jpeg' ? 'JPG cannot be transparent, so the cut-away corners become white. Choose PNG or WEBP to keep them transparent.' : '';
      el.edFmtNote.textContent = r.out.format === 'png' ? 'PNG keeps every detail and transparency, but photos become large files.' : r.out.format === 'webp' ? 'WEBP is smaller than JPG. Very old programs may not open it.' : 'JPG is the most compatible choice for photos.';
      var z = r.zoom;
      el.edZLabel.textContent = Math.round(z * 100) + '%';
    }

    function change(patch) {
      var r = S.recipe;
      Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
      var c = I().clampCentre(r, S.work.width, S.work.height);
      r.cx = c.cx; r.cy = c.cy;
      syncControls();
      schedule();
      estimateSoon();
    }
    function changeOut(patch) { var o = S.recipe.out; Object.keys(patch).forEach(function (k) { o[k] = patch[k]; }); syncControls(); schedule(); estimateSoon(); }
    function changeOv(patch) { var o = S.recipe.overlay; Object.keys(patch).forEach(function (k) { o[k] = patch[k]; }); syncControls(); schedule(); estimateSoon(); }

    function wire() {
      DHA.$('#edBack', root).addEventListener('click', goBack);
      el.edAspect.addEventListener('change', function () { change({ aspect: el.edAspect.value }); });
      el.edZoom.addEventListener('input', function () { change({ zoom: Number(el.edZoom.value) }); });
      el.edBright.addEventListener('input', function () { change({ brightness: Number(el.edBright.value) }); });
      el.edContrast.addEventListener('input', function () { change({ contrast: Number(el.edContrast.value) }); });
      el.edSat.addEventListener('input', function () { change({ saturation: Number(el.edSat.value) }); });
      el.edBlur.addEventListener('input', function () { change({ blur: Number(el.edBlur.value) }); });
      el.edOv.addEventListener('change', function () { changeOv({ type: el.edOv.value }); });
      el.edOvColor.addEventListener('input', function () { changeOv({ color: el.edOvColor.value }); });
      el.edOvOp.addEventListener('input', function () { changeOv({ opacity: Number(el.edOvOp.value) }); });
      el.edMask.addEventListener('change', function () { change({ mask: el.edMask.value }); });
      el.edFormat.addEventListener('change', function () { changeOut({ format: el.edFormat.value }); });
      el.edQuality.addEventListener('input', function () { changeOut({ quality: Number(el.edQuality.value) }); });
      el.edMax.addEventListener('change', function () { changeOut({ maxSide: Number(el.edMax.value) }); });
      DHA.$('#edRotL', root).addEventListener('click', function () { change({ rot: (S.recipe.rot + 270) % 360 }); });
      DHA.$('#edRotR', root).addEventListener('click', function () { change({ rot: (S.recipe.rot + 90) % 360 }); });
      el.edFlipH.addEventListener('click', function () { change({ flipH: !S.recipe.flipH }); });
      el.edFlipV.addEventListener('click', function () { change({ flipV: !S.recipe.flipV }); });
      DHA.$('#edZIn', root).addEventListener('click', function () { change({ zoom: S.recipe.zoom * 1.25 }); });
      DHA.$('#edZOut', root).addEventListener('click', function () { change({ zoom: S.recipe.zoom / 1.25 }); });
      DHA.$('#edZFit', root).addEventListener('click', function () { change({ zoom: 1, cx: 0.5, cy: 0.5 }); });
      el.edReset.addEventListener('click', reset);
      el.edSaveNew.addEventListener('click', function () { save(false); });
      if (el.edUpdate) { el.edUpdate.addEventListener('click', function () { save(true); }); }
      el.edName.addEventListener('input', function () { el.edNameMsg.textContent = ''; el.edNameMsg.className = 'field-msg'; });

      // dragging and pinching the picture
      var pts = {}, drag = null, pinch = null;
      function count() { return Object.keys(pts).length; }
      el.edCanvas.addEventListener('pointerdown', function (e) {
        if (e.button > 0) { return; }
        el.edCanvas.focus({ preventScroll: true });
        try { el.edCanvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (count() === 1) { drag = { x: e.clientX, y: e.clientY, cx: S.recipe.cx, cy: S.recipe.cy }; pinch = null; el.edCanvas.classList.add('is-drag'); }
        else if (count() === 2) { var p = Object.keys(pts).map(function (k) { return pts[k]; }); pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z: S.recipe.zoom }; drag = null; }
      });
      el.edCanvas.addEventListener('pointermove', function (e) {
        if (!pts[e.pointerId]) { return; }
        pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (pinch && count() === 2) {
          var p = Object.keys(pts).map(function (k) { return pts[k]; });
          var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          if (pinch.d > 10) { change({ zoom: pinch.z * d / pinch.d }); }
        } else if (drag && S.shown) {
          var f = I().frameRect(S.recipe, S.work.width, S.work.height);
          var k = f.w / S.shown.w;                        // working-copy pixels per screen pixel
          change({ cx: drag.cx - (e.clientX - drag.x) * k / f.Wr, cy: drag.cy - (e.clientY - drag.y) * k / f.Hr });
        }
      });
      function up(e) {
        delete pts[e.pointerId];
        if (count() < 2) { pinch = null; }
        if (count() === 0) { drag = null; el.edCanvas.classList.remove('is-drag'); }
        else if (count() === 1) { var k = Object.keys(pts)[0]; drag = { x: pts[k].x, y: pts[k].y, cx: S.recipe.cx, cy: S.recipe.cy }; }
      }
      el.edCanvas.addEventListener('pointerup', up);
      el.edCanvas.addEventListener('pointercancel', up);
      el.edCanvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        change({ zoom: S.recipe.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1) });
      }, { passive: false });
      el.edCanvas.addEventListener('keydown', function (e) {
        var f = I().frameRect(S.recipe, S.work.width, S.work.height), step = 0.1;
        var handled = true;
        if (e.key === 'ArrowLeft') { change({ cx: S.recipe.cx - f.w * step / f.Wr }); }
        else if (e.key === 'ArrowRight') { change({ cx: S.recipe.cx + f.w * step / f.Wr }); }
        else if (e.key === 'ArrowUp') { change({ cy: S.recipe.cy - f.h * step / f.Hr }); }
        else if (e.key === 'ArrowDown') { change({ cy: S.recipe.cy + f.h * step / f.Hr }); }
        else if (e.key === '+' || e.key === '=') { change({ zoom: S.recipe.zoom * 1.1 }); }
        else if (e.key === '-' || e.key === '_') { change({ zoom: S.recipe.zoom / 1.1 }); }
        else if (e.key === '0') { change({ zoom: 1, cx: 0.5, cy: 0.5 }); }
        else { handled = false; }
        if (handled) { e.preventDefault(); }
      });
    }
    function onWinKey() { /* reserved: no global shortcuts, so typing in fields is never hijacked */ }

    function reset() {
      var d = I().defaultRecipe();
      d.out = S.recipe.out;     // keep the chosen file type and size
      DHA.confirm({ title: 'Reset all changes?', message: 'Crop, rotation, colour, overlay and mask go back to the original look. Nothing is saved or deleted.', confirmText: 'Reset', cancelText: 'Keep editing' }).then(function (ok) {
        if (!ok) { return; }
        S.recipe = d; syncControls(); schedule(); estimateSoon();
      });
    }

    function goBack() {
      if (!isDirty()) { DHA.navigate('images'); return; }
      DHA.confirm({ title: 'Leave without saving?', message: 'You have changes that are not saved. They will be lost.', confirmText: 'Leave', cancelText: 'Keep editing', danger: true }).then(function (ok) {
        if (ok) { S.baseline = key(S.recipe); DHA.navigate('images'); }
      });
    }

    /* ---------------- drawing ---------------- */
    var dpr = 1, cw = 0, ch = 0;
    function resizeCanvas() {
      var r = el.edStage.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cw = Math.max(200, Math.floor(r.width)); ch = Math.max(200, Math.floor(r.height));
      el.edCanvas.width = Math.round(cw * dpr); el.edCanvas.height = Math.round(ch * dpr);
      el.edCanvas.style.width = cw + 'px'; el.edCanvas.style.height = ch + 'px';
      schedule();
    }
    function schedule() {
      if (S.queued) { return; }
      S.queued = true;
      requestAnimationFrame(function () { S.queued = false; draw(); });
    }

    function draw() {
      if (!S.work || !cw || !el.ctx) { return; }
      var r = I().cleanRecipe(S.recipe);
      var ctx = el.ctx;
      var f = I().frameRect(r, S.work.width, S.work.height);
      // show the result as large as the stage allows (never past what the working copy holds)
      var scale = Math.min((cw - 24) / f.w, (ch - 24) / f.h);
      var dw = Math.max(1, Math.round(f.w * scale)), dh = Math.max(1, Math.round(f.h * scale));
      var res;
      try { res = I().render(S.work, S.work.width, S.work.height, r, Math.max(dw, dh) * dpr, false); }
      catch (err) { el.edStatus.textContent = 'The preview could not be drawn: ' + errText(err, 'not enough memory.'); el.edStatus.className = 'field-msg ed-status is-error'; return; }
      S.last = res;
      var x = Math.round((cw - dw) / 2), y = Math.round((ch - dh) / 2);
      S.shown = { x: x, y: y, w: dw, h: dh };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      // checkerboard so transparent corners are visible
      var t = 10;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, dw, dh); ctx.clip();
      for (var yy = 0; yy < dh; yy += t) { for (var xx = 0; xx < dw; xx += t) { ctx.fillStyle = ((xx / t + yy / t) % 2) ? '#d9dde3' : '#f3f4f6'; ctx.fillRect(x + xx, y + yy, t, t); } }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(res, 0, 0, res.width, res.height, x, y, dw, dh);
      ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, dw + 1, dh + 1);
      drawOverview(r, f);
      var o = I().outputSize(r, S.srcW, S.srcH);
      el.edOverText.textContent = 'Showing ' + Math.round(100 / r.zoom) + '% of the width. The gold box marks the part you are keeping.';
      S.out = o;
    }

    function drawOverview(r, f) {
      var cv = el.edOver, side = 150;
      var rs = I().rotatedSize(S.work.width, S.work.height, r.rot);
      var k = Math.min(side / rs.w, side / rs.h);
      var w = Math.max(1, Math.round(rs.w * k)), h = Math.max(1, Math.round(rs.h * k));
      var okey = r.rot + '|' + r.flipH + '|' + r.flipV;
      if (S.ovKey !== okey || !S.ovBase) {
        var base = I().defaultRecipe(); base.rot = r.rot; base.flipH = r.flipH; base.flipV = r.flipV;
        S.ovBase = I().render(S.work, S.work.width, S.work.height, base, Math.max(w, h), true); S.ovKey = okey;
      }
      cv.width = S.ovBase.width; cv.height = S.ovBase.height;
      var c = cv.getContext('2d'); c.drawImage(S.ovBase, 0, 0);
      var sx = cv.width / f.Wr, sy = cv.height / f.Hr;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.rect(0, 0, cv.width, cv.height); c.rect(f.x * sx, f.y * sy, f.w * sx, f.h * sy); c.fill('evenodd');
      c.strokeStyle = '#d9a73a'; c.lineWidth = 2; c.strokeRect(f.x * sx + 1, f.y * sy + 1, Math.max(2, f.w * sx - 2), Math.max(2, f.h * sy - 2));
    }

    /* ---------------- size estimate ---------------- */
    function estimateSoon() {
      clearTimeout(S.estTimer);
      var token = ++S.estToken;
      el.edSize.textContent = 'Calculating size…';
      S.estTimer = setTimeout(function () {
        if (!S.work || token !== S.estToken) { return; }
        var r = I().cleanRecipe(S.recipe), o = I().outputSize(r, S.srcW, S.srcH);
        var f = I().frameRect(r, S.work.width, S.work.height);
        var pk = Math.min(1, 1200 / Math.max(f.w, f.h));        // estimate from at most ~1200 px, then scale up
        var tw = Math.min(o.w, Math.round(1200 * o.w / Math.max(o.w, o.h)));
        var cvs;
        try { cvs = I().render(S.work, S.work.width, S.work.height, r, Math.min(Math.max(o.w, o.h), 1200), false); } catch (e) { el.edSize.textContent = ''; return; }
        I().encode(cvs, r).then(function (enc) {
          if (token !== S.estToken) { return; }
          var ratio = (o.w * o.h) / (cvs.width * cvs.height);
          var bytes = enc.blob.size * Math.max(1, ratio);
          var exact = ratio <= 1.001;
          el.edSize.textContent = o.w + ' × ' + o.h + ' px · ' + (exact ? '' : 'about ') + DHA.formatBytes(Math.round(bytes)) + (enc.fellBack ? ' · saved as PNG' : '');
          cvs.width = 0;
        }, function () { el.edSize.textContent = o.w + ' × ' + o.h + ' px'; });
      }, 450);
    }

    /* ---------------- saving ---------------- */
    function setBusy(b, text) {
      S.saving = b;
      [el.edSaveNew, el.edUpdate, el.edReset].forEach(function (x) { if (x) { x.disabled = b; } });
      el.edStatus.textContent = text || ''; el.edStatus.className = 'field-msg ed-status';
    }

    function save(update) {
      if (S.saving) { return; }
      var name = C().cleanName(el.edName.value);
      if (!name) { el.edNameMsg.textContent = 'Give the edited photo a name.'; el.edNameMsg.className = 'field-msg is-error'; el.edName.focus(); return; }
      var recipe = I().cleanRecipe(S.recipe);
      setBusy(true, 'Rendering the full-size photo…');
      var full = null, cvs = null;
      DHA.images.getFile(S.parent.id).then(function (blob) {
        if (!blob) { throw { userMessage: 'The original photo file is missing, so nothing could be saved.' }; }
        return C().decodeImage(blob);
      }).then(function (bmp) {
        full = bmp;
        cvs = I().render(bmp, bmp.width, bmp.height, recipe, null, false);
        if (bmp.close) { bmp.close(); } full = null;
        setBusy(true, 'Compressing…');
        return I().encode(cvs, recipe);
      }).then(function (enc) {
        var th = C().scaleToCanvas(cvs, cvs.width, cvs.height, I().THUMB);
        return C().canvasToBlob(th, 'image/jpeg', 0.86).then(function (thumb) {
          var rec = { blob: enc.blob, mime: enc.mime, width: cvs.width, height: cvs.height, thumb: thumb, thumbWidth: th.width, thumbHeight: th.height, recipe: recipe };
          cvs.width = 0; cvs = null;
          if (enc.fellBack) { recipe.out.format = 'png'; rec.recipe = recipe; DHA.toast('Saved as PNG', 'This browser cannot write ' + el.edFormat.options[el.edFormat.selectedIndex].text + ', so PNG was used instead.'); }
          setBusy(true, 'Saving…');
          return update ? DHA.images.updateVersion(S.rec.id, rec, name) : DHA.images.saveVersion(S.parent.id, name, rec);
        });
      }).then(function (saved) {
        S.baseline = key(S.recipe);
        setBusy(false);
        DHA.toast(update ? 'Version updated' : 'New version saved', '“' + saved.name + '” · ' + saved.width + ' × ' + saved.height + ' px · ' + DHA.formatBytes(saved.bytes), 'success');
        DHA.navigate('images');
      }).catch(function (err) {
        if (full && full.close) { full.close(); }
        if (cvs) { cvs.width = 0; }
        var msg = errText(err, 'The photo could not be saved.');
        if (err && err.name === 'RangeError') { msg = 'There is not enough memory to render this size. Choose a smaller longest side and try again.'; }
        setBusy(false);
        el.edStatus.textContent = msg; el.edStatus.className = 'field-msg ed-status is-error';
        DHA.toast('Not saved', msg, 'error');
      });
    }

    return start();
  };
})();
