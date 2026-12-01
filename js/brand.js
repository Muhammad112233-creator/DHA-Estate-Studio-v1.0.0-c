/* ==========================================================================
   DHA Estate Studio - brand.js  (Stage 13)
   DHA.brandStore : where the dealer's brand lives
       settings (LocalStorage, key "brand") : the text, colours, font and a tiny logo copy for the shell
       settings store (IndexedDB)           : the logo picture itself, one record per logo, keyed by its content
   DHA.views.brand : the Brand Settings screen with a live preview of a real design.

   A logo picture is never deleted when the brand changes, because designs made earlier still use the
   logo they were made with. Logos are small (at most 800 px), so this costs very little space.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  var B = function () { return DHA.brandCore; };
  var esc = function (s) { return DHA.esc(s); };
  var STORE = 'settings';
  DHA.views = DHA.views || {};

  function appError(message, kind) { var e = new Error(message); e.name = 'DHADatabaseError'; e.kind = kind || 'invalid'; e.userMessage = message; return e; }

  /* ---------------- picture helpers ---------------- */
  function sniff(bytes) {
    if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) { return 'image/png'; }
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) { return 'image/jpeg'; }
    if (bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) { return 'image/webp'; }
    return '';
  }
  function readHead(blob) { return blob.slice(0, 16).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

  /* Decodes a picture to a canvas no larger than maxSide, keeping transparency (nothing is flattened to white). */
  function blobToCanvas(blob, maxSide) {
    var make = window.createImageBitmap ? window.createImageBitmap(blob) : Promise.reject(new Error('no decoder'));
    return make.then(function (bmp) {
      var k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) { bmp.close(); }
      return cv;
    });
  }
  function canvasToBlob(cv, type) {
    return new Promise(function (resolve, reject) { cv.toBlob(function (b) { if (b) { resolve(b); } else { reject(appError('The logo could not be prepared.')); } }, type || 'image/png'); });
  }
  function hashBlob(blob) {
    return blob.arrayBuffer().then(function (buf) {
      if (window.crypto && window.crypto.subtle) {
        return window.crypto.subtle.digest('SHA-256', buf).then(function (d) {
          return Array.prototype.map.call(new Uint8Array(d).slice(0, 8), function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
        });
      }
      var h = 2166136261, a = new Uint8Array(buf);   // fallback: FNV-1a, twice with different seeds
      var h2 = 5381; for (var i = 0; i < a.length; i++) { h = Math.imul(h ^ a[i], 16777619) >>> 0; h2 = (Math.imul(h2, 33) + a[i]) >>> 0; }
      return ('00000000' + h.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
    });
  }

  var store = {
    get: function () { return B().clean(DHA.settings.get('brand', {})); },
    /* Cleans and saves. Resolves the saved brand; rejects with a plain message if the browser refused to store it. */
    save: function (input) {
      var c = B().clean(input);
      var ok = DHA.settings.set('brand', c);
      if (!ok) { return Promise.reject(appError('Your browser would not store the brand settings (storage is full or blocked). Nothing was saved.', 'quota')); }
      return Promise.resolve(c);
    },
    /* What a new design keeps. Phone numbers are shown the way properties show them. */
    snapshot: function (b) {
      var c = B().clean(b || store.get()), P = DHA.property;
      function fmt(v) { var r = P && v ? P.parsePhone(v) : null; return r ? r.display : v; }
      c.phone = fmt(c.phone); c.whatsapp = c.waSame ? c.phone : fmt(c.whatsapp);
      return B().snapshot(c);
    },

    /* ---- logo pictures ---- */
    /* Checks and shrinks a chosen file. Resolves { key, blob, w, h, thumb } without storing anything yet. */
    processLogo: function (file) {
      if (!file) { return Promise.reject(appError('No file was chosen.')); }
      if (file.size > B().LOGO.maxBytesIn) { return Promise.reject(appError('That file is larger than 8 MB. Choose a smaller logo.')); }
      return readHead(file).then(function (head) {
        var type = sniff(head);
        if (!type) { throw appError('The logo must be a PNG, JPG or WebP picture. Other formats (including SVG) are not supported.'); }
        return blobToCanvas(file, B().LOGO.maxSide);
      }, function () { throw appError('That file could not be read.'); }).then(function (cv) {
        var side = 96, k = Math.min(1, side / Math.max(cv.width, cv.height)), t = document.createElement('canvas');
        t.width = Math.max(1, Math.round(cv.width * k)); t.height = Math.max(1, Math.round(cv.height * k));
        t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
        var thumb = t.toDataURL('image/png'), w = cv.width, h = cv.height;
        return canvasToBlob(cv, 'image/png').then(function (blob) {
          return hashBlob(blob).then(function (hex) { return { key: 'logo:' + hex, blob: blob, w: w, h: h, thumb: thumb.length <= 60000 ? thumb : '' }; });
        });
      }, function (e) {
        if (e && e.userMessage) { throw e; }
        throw appError('That picture could not be opened. It may be damaged.');
      });
    },
    putLogo: function (p) {
      return DHA.db.put(STORE, { key: p.key, kind: 'logo', blob: p.blob, type: 'image/png', w: p.w, h: p.h, createdAt: Date.now() });
    },
    getLogoRecord: function (key) { return key ? DHA.db.get(STORE, key).then(function (r) { return r && r.blob ? r : null; }, function () { return null; }) : Promise.resolve(null); },
    /* The logo as a drawable canvas (null when it is gone or damaged). A fresh canvas every time. */
    loadLogo: function (key, maxSide) {
      return store.getLogoRecord(key).then(function (r) { return r ? blobToCanvas(r.blob, maxSide || 600) : null; }).catch(function () { return null; });
    },
    canvasFromBlob: blobToCanvas
  };
  DHA.brandStore = store;

  /* ======================================================================
     Brand Settings screen
     ====================================================================== */
  DHA.views.brand = function (root) {
    var T = DHA.templates, P = DHA.property;
    var saved = store.get();
    var form = Object.assign({}, saved);            // what is in the boxes now
    var staged = null;                              // a logo chosen but not saved yet: { key, blob, w, h, thumb }
    var removedLogo = false, token = 0, alive = true, fmtId = DHA.settings.get('brand.previewFormat', 'square'), styleId = DHA.settings.get('brand.previewStyle', 'luxury-gold');
    if (!T.format(fmtId) || T.format(fmtId).id !== fmtId) { fmtId = 'square'; }
    if (!T.style(styleId)) { styleId = 'luxury-gold'; }

    var fontOpts = B().FONTS.map(function (f) { return '<option value="' + f.id + '">' + esc(f.label) + '</option>'; }).join('');
    var styleOpts = T.STYLES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    var fmtBtns = T.FORMATS.map(function (f) { return '<button type="button" class="map-chip" data-fmt="' + f.id + '" aria-pressed="' + (f.id === fmtId) + '">' + esc(f.label) + '</button>'; }).join('');

    root.innerHTML =
      '<div class="brand-page">' +
      '<div class="create-head"><div><div class="eyebrow">Brand settings</div><h1 id="viewTitle" tabindex="-1">Your brand</h1>' +
      '<p>Your estate name, logo, colours and contact details. New designs use them automatically. Designs you already made keep the brand they were made with.</p></div>' +
      '<div class="brand-actions"><span class="badge badge-warning" id="brDirty" hidden>Unsaved changes</span>' +
      '<button type="button" class="btn btn-outline" id="brReset" disabled>Undo changes</button>' +
      '<button type="button" class="btn btn-gold" id="brSave" disabled>' + DHA.icon('save', 16) + 'Save brand</button></div></div>' +

      '<div class="brand-grid"><div class="brand-forms">' +

      '<section class="card card-pad" aria-labelledby="brIdT"><h2 class="card-title" id="brIdT">Identity</h2>' +
      '<div class="grid-2" style="margin-top:14px">' +
        '<div class="field"><label for="brEstate">Estate name</label><input class="input" id="brEstate" maxlength="60" autocomplete="organization" placeholder="e.g. Al Noor Estate"><p class="brand-hint">Shown in the brand bar of every new design.</p></div>' +
        '<div class="field"><label for="brDealer">Dealer name</label><input class="input" id="brDealer" maxlength="60" autocomplete="name" placeholder="e.g. Ali Raza"><p class="brand-hint">Used for new properties and when a property has no dealer name.</p></div>' +
      '</div>' +
      '<div class="field" style="margin-top:16px"><span class="field-label" id="brLogoLbl">Logo</span>' +
      '<div class="brand-logo"><div class="brand-logo-box" id="brLogoBox" aria-live="polite"></div><div class="brand-logo-side">' +
        '<div class="brand-logo-btns"><label class="btn btn-outline btn-sm" for="brLogoFile">' + DHA.icon('upload', 14) + 'Choose logo…</label>' +
        '<input type="file" id="brLogoFile" accept="image/png,image/jpeg,image/webp" class="sr-only" aria-labelledby="brLogoLbl">' +
        '<button type="button" class="btn btn-ghost btn-sm danger-text" id="brLogoRemove" hidden>' + DHA.icon('x', 14) + 'Remove logo</button></div>' +
        '<p class="brand-hint" id="brLogoNote">PNG, JPG or WebP, up to 8 MB. A PNG with a transparent background looks best. It is shrunk to at most 800 px and kept only on this device.</p>' +
        '<p class="field-error" id="brLogoErr" role="alert" hidden></p></div></div></div></section>' +

      '<section class="card card-pad" aria-labelledby="brColT"><h2 class="card-title" id="brColT">Colours and font</h2>' +
      '<div class="grid-2" style="margin-top:14px">' +
        '<div class="field"><label for="brPrimaryHex">Primary colour (bar background)</label><div class="ig"><input type="color" id="brPrimary" class="brand-color" aria-label="Pick primary colour"><input class="input" id="brPrimaryHex" maxlength="7" placeholder="#14213d" spellcheck="false" autocomplete="off"></div><p class="field-error" id="brPrimaryErr" role="alert" hidden></p></div>' +
        '<div class="field"><label for="brSecondaryHex">Secondary colour (accent line)</label><div class="ig"><input type="color" id="brSecondary" class="brand-color" aria-label="Pick secondary colour"><input class="input" id="brSecondaryHex" maxlength="7" placeholder="#d4a63a" spellcheck="false" autocomplete="off"></div><p class="field-error" id="brSecondaryErr" role="alert" hidden></p></div>' +
      '</div><div class="grid-2" style="margin-top:16px">' +
        '<div class="field"><label for="brFont">Preferred font for the estate name</label><select class="input" id="brFont">' + fontOpts + '</select></div>' +
        '<div class="field" style="align-self:end"><p class="brand-hint" id="brContrast" style="margin:0"></p></div>' +
      '</div><p class="brand-hint" style="margin-top:12px">Brand colours are used for the brand bar. The twelve design styles keep their own palettes, so a design never ends up unreadable.</p></section>' +

      '<section class="card card-pad" aria-labelledby="brCtT"><h2 class="card-title" id="brCtT">Contact details</h2>' +
      '<div class="card-sub">Used as defaults for new properties, and filled into a design whenever a property leaves that field empty.</div>' +
      '<div class="grid-2" style="margin-top:14px">' +
        '<div class="field"><label for="brPhone">Phone number</label><input class="input" id="brPhone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" placeholder="0300-1234567"><p class="field-error" id="brPhoneErr" role="alert" hidden></p></div>' +
        '<div class="field" style="align-self:end;padding-bottom:4px"><label class="check"><input type="checkbox" id="brWaSame"> WhatsApp number is the same as phone</label></div>' +
      '</div><div class="grid-2" style="margin-top:16px"><div class="field" id="brWaWrap"><label for="brWa">WhatsApp number</label><input class="input" id="brWa" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" placeholder="0300-1234567"><p class="field-error" id="brWaErr" role="alert" hidden></p></div>' +
        '<div class="field"><label for="brLine">Line under the estate name (optional)</label><input class="input" id="brLine" maxlength="120" placeholder="e.g. DHA Phase 6, Lahore"><p class="brand-hint">Shown small, in the brand bar.</p></div></div></section>' +

      '<section class="card card-pad" aria-labelledby="brOptT"><h2 class="card-title" id="brOptT">Brand bar</h2>' +
      '<div class="setting-row"><div><div class="card-sub">Add a bar with your logo and estate name along the bottom of every new design. It needs an estate name or a logo. Nothing else is ever added to a design: no watermark, no other name.</div></div>' +
      '<label class="switch"><input type="checkbox" id="brBar" aria-labelledby="brOptT"><span class="switch-track"></span></label></div></section>' +

      '</div>' +   // forms

      '<aside class="brand-side"><section class="card card-pad brand-preview" aria-labelledby="brPvT"><h2 class="card-title" id="brPvT">Preview</h2>' +
      '<div class="card-sub">A sample property with your brand, exactly as a new design will look.</div>' +
      '<div class="tpl-seg" role="group" aria-label="Preview size" style="margin:12px 0">' + fmtBtns + '</div>' +
      '<div class="field" style="margin-bottom:12px"><label for="brPvStyle">Design style</label><select class="input" id="brPvStyle">' + styleOpts + '</select></div>' +
      '<div class="brand-pv-stage" id="brPv" aria-live="polite"><p class="muted">Drawing preview…</p></div>' +
      '<p class="brand-hint" id="brPvNote"></p></section></aside></div></div>';

    var $ = function (s) { return DHA.$(s, root); };
    var el = {
      estate: $('#brEstate'), dealer: $('#brDealer'), primary: $('#brPrimary'), primaryHex: $('#brPrimaryHex'), secondary: $('#brSecondary'), secondaryHex: $('#brSecondaryHex'),
      font: $('#brFont'), phone: $('#brPhone'), waSame: $('#brWaSame'), wa: $('#brWa'), waWrap: $('#brWaWrap'), line: $('#brLine'), bar: $('#brBar'),
      save: $('#brSave'), reset: $('#brReset'), dirty: $('#brDirty'), logoBox: $('#brLogoBox'), logoFile: $('#brLogoFile'), logoRemove: $('#brLogoRemove'), logoErr: $('#brLogoErr'),
      pv: $('#brPv'), pvNote: $('#brPvNote'), pvStyle: $('#brPvStyle'), contrast: $('#brContrast')
    };
    el.pvStyle.value = styleId;

    function fillForm() {
      el.estate.value = form.estateName; el.dealer.value = form.dealerName;
      el.primary.value = form.primary || B().DEFAULT_PRIMARY; el.primaryHex.value = form.primary;
      el.secondary.value = form.secondary || B().DEFAULT_SECONDARY; el.secondaryHex.value = form.secondary;
      el.font.value = form.font; el.phone.value = form.phone; el.waSame.checked = !!form.waSame; el.wa.value = form.waSame ? '' : form.whatsapp;
      el.waWrap.hidden = !!form.waSame; el.line.value = form.contactLine; el.bar.checked = !!form.bar;
      drawLogoBox();
    }
    function logoShown() { return removedLogo ? '' : (staged ? staged.thumb : form.logo); }
    function drawLogoBox() {
      var src = logoShown(), has = !!(removedLogo ? '' : (staged ? staged.key : form.logoKey));
      el.logoBox.innerHTML = has && src ? '<img alt="Your logo" src="' + esc(src) + '">' : has ? '<span class="muted">Logo saved</span>' : '<span class="muted">No logo</span>';
      el.logoRemove.hidden = !has;
    }
    function current() {   // the form as a brand object (not yet cleaned)
      var logoKey = removedLogo ? '' : (staged ? staged.key : form.logoKey), logo = removedLogo ? '' : (staged ? staged.thumb : form.logo);
      return { estateName: el.estate.value, dealerName: el.dealer.value, phone: el.phone.value, waSame: el.waSame.checked, whatsapp: el.wa.value, primary: el.primaryHex.value, secondary: el.secondaryHex.value,
        font: el.font.value, contactLine: el.line.value, bar: el.bar.checked, logoKey: logoKey, logo: logo };
    }
    function errors() { return B().validate(current(), P ? P.parsePhone : null); }
    function showErrors(e) {
      [['primary', 'brPrimaryErr'], ['secondary', 'brSecondaryErr'], ['phone', 'brPhoneErr'], ['whatsapp', 'brWaErr']].forEach(function (p) {
        var n = $('#' + p[1]); n.hidden = !e[p[0]]; n.textContent = e[p[0]] || '';
      });
    }
    function isDirty() { return !!staged || removedLogo || JSON.stringify(B().clean(current())) !== JSON.stringify(saved); }
    function updateState() {
      var d = isDirty(); el.dirty.hidden = !d; el.save.disabled = !d; el.reset.disabled = !d;
      var c = B().clean(current()), prim = c.primary || B().DEFAULT_PRIMARY, sec = c.secondary || B().DEFAULT_SECONDARY;
      el.contrast.textContent = 'Text on the bar will be ' + (B().textOn(prim) === '#ffffff' ? 'white' : 'dark') + '. Bar against accent contrast: ' + B().contrast(prim, sec).toFixed(1) + ':1.';
    }

    /* ---------- preview ---------- */
    var pvTimer = null;
    function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(drawPreview, 120); updateState(); }
    function drawPreview() {
      var my = ++token, snap = store.snapshot(B().clean(current())), sample = DHA.adContent.SAMPLES[0].raw;
      var logoP = snap.logoKey ? (staged && staged.key === snap.logoKey ? blobToCanvas(staged.blob, 600) : store.loadLogo(snap.logoKey, 600)) : Promise.resolve(null);
      logoP.then(function (logo) {
        var info = { photos: 0, map: false, marker: null, missing: 0, problems: [], photoIds: [], brand: snap }, assets = {};
        if (logo) { assets.logo = logo; info.logoSize = { w: logo.width, h: logo.height }; }
        var content = DHA.adContent.build(sample, snap);
        return T.make(styleId, fmtId, content, info).then(function (scene) { return { scene: scene, assets: assets, logo: logo, wanted: !!snap.logoKey }; });
      }).then(function (r) {
        if (!alive || my !== token) { return; }
        var f = T.format(fmtId), w = f.id === 'landscape' ? 560 : f.id === 'square' ? 420 : 300;
        var cv = DHA.scene.toCanvas(r.scene, r.assets, w); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Preview of a design with your brand bar');
        el.pv.innerHTML = ''; el.pv.appendChild(cv);
        var shows = B().shows(B().clean(current()));
        el.pvNote.textContent = !shows ? 'No brand bar yet: add an estate name or a logo, and keep the Brand bar switch on.' : (r.wanted && !r.logo ? 'The logo could not be read, so the bar has no logo.' : 'Sample property for illustration only. It is never saved.');
        T.disposeAssets(r.assets);
      }).catch(function () {
        if (!alive || my !== token) { return; }
        el.pv.innerHTML = '<p class="muted">The preview could not be drawn. Your settings are not affected.</p>';
      });
    }

    /* ---------- events ---------- */
    ['estate', 'dealer', 'phone', 'wa', 'line'].forEach(function (k) { el[k].addEventListener('input', schedulePreview); });
    el.font.addEventListener('change', schedulePreview); el.bar.addEventListener('change', schedulePreview);
    el.waSame.addEventListener('change', function () { el.waWrap.hidden = el.waSame.checked; schedulePreview(); });
    function bindColor(picker, hex) {
      picker.addEventListener('input', function () { hex.value = picker.value; schedulePreview(); });
      hex.addEventListener('input', function () { var c = B().normColor(hex.value); if (c) { picker.value = c; } schedulePreview(); });
      hex.addEventListener('blur', function () { var c = B().normColor(hex.value); if (c) { hex.value = c; } });
    }
    bindColor(el.primary, el.primaryHex); bindColor(el.secondary, el.secondaryHex);
    el.pvStyle.addEventListener('change', function () { styleId = el.pvStyle.value; DHA.settings.set('brand.previewStyle', styleId); drawPreview(); });
    DHA.$$('[data-fmt]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        fmtId = b.getAttribute('data-fmt'); DHA.settings.set('brand.previewFormat', fmtId);
        DHA.$$('[data-fmt]', root).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); drawPreview();
      });
    });

    el.logoFile.addEventListener('change', function () {
      var f = el.logoFile.files && el.logoFile.files[0]; el.logoFile.value = '';
      if (!f) { return; }
      el.logoErr.hidden = true;
      store.processLogo(f).then(function (p) {
        if (!alive) { return; }
        staged = p; removedLogo = false; drawLogoBox(); schedulePreview();
      }, function (e) { if (!alive) { return; } el.logoErr.textContent = (e && e.userMessage) || 'That logo could not be used.'; el.logoErr.hidden = false; });
    });
    el.logoRemove.addEventListener('click', function () {
      staged = null; removedLogo = true; el.logoErr.hidden = true; drawLogoBox(); schedulePreview();
    });

    el.reset.addEventListener('click', function () {
      form = Object.assign({}, saved); staged = null; removedLogo = false; el.logoErr.hidden = true; fillForm(); showErrors({}); schedulePreview();
    });

    el.save.addEventListener('click', function () {
      var e = errors(); showErrors(e);
      if (Object.keys(e).length) { var first = e.primary ? el.primaryHex : e.secondary ? el.secondaryHex : e.phone ? el.phone : el.wa; first.focus(); DHA.toast('Check the highlighted fields', 'Nothing was saved yet.', 'error'); return; }
      var next = current();
      if (P) { var ph = P.parsePhone(next.phone), wh = next.waSame ? ph : P.parsePhone(next.whatsapp); if (ph && ph.valid) { next.phone = ph.display; } if (wh && wh.valid && !next.waSame) { next.whatsapp = wh.display; } }
      el.save.disabled = true;
      var pre = staged ? store.putLogo(staged) : Promise.resolve();
      pre.then(function () { return store.save(next); }).then(function (c) {
        saved = c; form = Object.assign({}, c); staged = null; removedLogo = false;
        fillForm(); showErrors({}); updateState(); DHA.applyBrand && DHA.applyBrand();
        DHA.toast('Brand saved', B().shows(c) ? 'New designs will carry your brand bar.' : 'Add an estate name or a logo to get a brand bar on new designs.', 'success');
      }).catch(function (err) {
        el.save.disabled = false;
        DHA.toast('Brand not saved', (err && err.userMessage) || 'Something went wrong while saving. Please try again.', 'error');
      });
    });

    fillForm(); updateState(); drawPreview();
    var obs = new MutationObserver(function () { if (!document.body.contains(root) || !root.querySelector('.brand-page')) { alive = false; obs.disconnect(); clearTimeout(pvTimer); } });
    obs.observe(root, { childList: true });
  };
})();
