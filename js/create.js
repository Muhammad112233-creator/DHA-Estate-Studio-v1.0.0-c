/* ==========================================================================
   DHA Estate Studio - create.js
   "Create Advertisement" view (Stage 2): the property information form with
   a live listing preview.

   What is real in Stage 2:
   - every field from the brief, with type-aware visibility
   - Pakistani currency and area handling, phone normalisation, validation
   - live preview showing only the fields that have a value
   - automatic draft saving to this browser (localStorage)
   - copy of a WhatsApp / Facebook caption
   Saving to the property inventory (IndexedDB) arrives in Stage 3, and image
   generation in Stages 7 to 9. Nothing here pretends otherwise.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var P = function () { return DHA.property; };
  var esc = function (s) { return DHA.esc(s); };
  var DRAFT_KEY = 'draft';
  var announcedDraft = false;

  /* ---------------- HTML builders ---------------- */
  function id(name) { return 'f-' + name; }

  function msg(name) { return '<div class="field-msg" id="m-' + name + '"></div>'; }

  function textField(name, label, o) {
    o = o || {};
    return '<div class="field' + (o.cls ? ' ' + o.cls : '') + '" data-field-wrap="' + name + '">' +
      '<label for="' + id(name) + '" data-label="' + name + '">' + esc(label) + '</label>' +
      '<input class="input" id="' + id(name) + '" name="' + name + '" type="' + (o.type || 'text') + '"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') +
      (o.list ? ' list="' + o.list + '"' : '') +
      (o.autocomplete ? ' autocomplete="' + o.autocomplete + '"' : ' autocomplete="off"') +
      ' maxlength="' + (o.max || 60) + '" aria-describedby="m-' + name + '">' + msg(name) + '</div>';
  }

  function areaField(name, unitName, label) {
    var units = P().AREA_UNITS.map(function (u) { return '<option value="' + u.id + '">' + esc(u.label) + '</option>'; }).join('');
    return '<div class="field" data-field-wrap="' + name + '" data-detail="' + name + '">' +
      '<label for="' + id(name) + '" data-label="' + name + '">' + esc(label) + '</label>' +
      '<div class="ig"><input class="input" id="' + id(name) + '" name="' + name + '" inputmode="decimal" placeholder="e.g. 10" autocomplete="off" maxlength="10" aria-describedby="m-' + name + '">' +
      '<select class="input" name="' + unitName + '" aria-label="' + esc(label) + ' unit">' + units + '</select></div>' + msg(name) + '</div>';
  }

  function countField(name) {
    return '<div class="field" data-field-wrap="' + name + '" data-detail="' + name + '">' +
      '<label for="' + id(name) + '" data-label="' + name + '"></label>' +
      '<input class="input" id="' + id(name) + '" name="' + name + '" inputmode="numeric" placeholder="0" autocomplete="off" maxlength="2" aria-describedby="m-' + name + '">' + msg(name) + '</div>';
  }

  function moneyField(name, label, purpose, placeholder) {
    return '<div class="field" data-field-wrap="' + name + '" data-purpose="' + purpose + '">' +
      '<label for="' + id(name) + '">' + esc(label) + '</label>' +
      '<div class="ig"><span class="ig-prefix">Rs.</span>' +
      '<input class="input" id="' + id(name) + '" name="' + name + '" inputmode="text" placeholder="' + esc(placeholder) + '" autocomplete="off" maxlength="20" aria-describedby="m-' + name + '"></div>' + msg(name) + '</div>';
  }

  function selectField(name, label, options, blankLabel, extra) {
    var opts = (blankLabel ? '<option value="">' + esc(blankLabel) + '</option>' : '') +
      options.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.label) + '</option>'; }).join('');
    return '<div class="field"' + (extra || '') + ' data-field-wrap="' + name + '">' +
      '<label for="' + id(name) + '">' + esc(label) + '</label>' +
      '<select class="input" id="' + id(name) + '" name="' + name + '">' + opts + '</select>' + msg(name) + '</div>';
  }

  function textArea(name, label, rows, max, placeholder, hint) {
    return '<div class="field span-all" data-field-wrap="' + name + '">' +
      '<label for="' + id(name) + '">' + esc(label) + '</label>' +
      '<textarea class="input" id="' + id(name) + '" name="' + name + '" rows="' + rows + '" maxlength="' + max + '"' +
      (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + ' aria-describedby="m-' + name + '"></textarea>' +
      '<div class="field-msg" id="m-' + name + '">' + esc(hint || '') + '</div></div>';
  }

  function card(num, title, sub, body, extraAttr) {
    return '<section class="card fcard"' + (extraAttr || '') + ' aria-labelledby="c' + num + 't">' +
      '<div class="fcard-head"><span class="fcard-num" aria-hidden="true">' + num + '</span>' +
      '<div><h2 id="c' + num + 't">' + esc(title) + '</h2><p>' + esc(sub) + '</p></div></div>' + body + '</section>';
  }

  function buildForm(editing) {
    var p = P();
    var purposes = p.PURPOSES.map(function (o) {
      return '<label class="choice big"><input type="radio" name="purpose" value="' + o.id + '"><span>' + esc(o.label) +
        '<small>' + (o.id === 'rent' ? 'Monthly rent' : 'Demand price') + '</small></span></label>';
    }).join('');
    var types = p.TYPES.map(function (o) {
      return '<label class="choice"><input type="radio" name="type" value="' + o.id + '"><span>' + esc(o.label) + '</span></label>';
    }).join('');
    var phases = p.PHASES.map(function (n) { return { id: n, label: 'DHA Phase ' + n }; }).concat([{ id: 'other', label: 'Other DHA extension' }]);
    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function (c) { return '<option value="' + c + '">'; }).join('');

    var s1 = card(1, 'Purpose and type', 'Required. Everything else is optional.',
      '<div class="stack"><div class="field"><span class="field-label" id="purposeLbl">Property purpose <span class="req" aria-hidden="true">*</span></span>' +
      '<div class="choice-grid two" role="radiogroup" aria-labelledby="purposeLbl">' + purposes + '</div></div>' +
      '<div class="field"><span class="field-label" id="typeLbl">Property type <span class="req" aria-hidden="true">*</span></span>' +
      '<div class="choice-grid" role="radiogroup" aria-labelledby="typeLbl">' + types + '</div></div>' +
      '<div class="grid-2">' + selectField('status', 'Listing status', p.STATUSES, '') + '</div></div>');

    var s2 = card(2, 'Location', 'DHA Lahore phase, block and address. Block names are typed freely, so they always match your own maps.',
      '<div class="grid-3">' +
        selectField('phase', 'DHA phase', phases, 'Select phase') +
        textField('phaseOther', 'Extension name', { placeholder: 'Name of the DHA extension', cls: 'is-hidden-field' }) +
        textField('block', 'Block', { placeholder: 'e.g. B', list: 'blockList', max: 20 }) +
        '<datalist id="blockList">' + letters + '</datalist>' +
        textField('sector', 'Sector', { placeholder: 'If applicable', max: 20 }) +
        textField('street', 'Street number', { placeholder: 'e.g. 12', max: 30 }) +
        textField('houseNo', 'House number', { placeholder: 'e.g. 34', max: 20 }) +
      '</div><div class="stack" style="margin-top:16px">' +
        textField('landmark', 'Nearby landmark', { placeholder: 'e.g. near a market, park or mosque', max: 100 }) + '</div>');

    var details =
      '<div class="needs-note" id="detailsNeedType">' + DHA.icon('info', 18) + '<span>Choose a property type above to see the details that apply to it.</span></div>' +
      '<div id="detailsBody" hidden><div class="grid-2">' +
        areaField('plotArea', 'plotUnit', 'Plot area') +
        areaField('coveredArea', 'coveredUnit', 'Covered area') +
        '<div class="field" data-field-wrap="dimensions" data-detail="dimensions"><label for="f-dimensions">Plot dimensions</label>' +
          '<input class="input" id="f-dimensions" name="dimensions" placeholder="e.g. 50 x 90 ft" autocomplete="off" maxlength="40" aria-describedby="m-dimensions">' + msg('dimensions') + '</div>' +
      '</div><div class="grid-4" style="margin-top:16px">' +
        ['bedrooms', 'bathrooms', 'drawingRoom', 'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors'].map(countField).join('') +
        selectField('furnishing', 'Furnishing', P().FURNISHING, 'Not specified', ' data-detail="furnishing"') +
      '</div><div class="stack" style="margin-top:16px">' +
        textArea('features', 'Additional features', 3, 400, 'One per line or separated by commas, e.g. Corner, Solar panels, Lawn, Basement', 'Each feature appears as a tag in the advertisement.') +
      '</div></div>';
    var s3 = card(3, 'Property details', 'Only fields that make sense for the chosen type are shown.', details);

    var s4 = card(4, 'Price', 'Pakistani formats work: 125000, 1,25,000, 85 lakh or 2.5 crore.',
      '<div class="needs-note" id="priceNeedPurpose">' + DHA.icon('info', 18) + '<span>Choose For Rent or For Sale above to enter the price.</span></div>' +
      '<div class="grid-2" id="priceBody" hidden>' +
        moneyField('rent', 'Monthly rent', 'rent', 'e.g. 250000 or 2.5 lakh') +
        moneyField('price', 'Demand price', 'sale', 'e.g. 85000000 or 8.5 crore') +
        selectField('negotiable', 'Negotiation', P().NEGOTIABLE, 'Not specified') +
      '</div>');

    var s5 = card(5, 'Contact', 'Shown on the advertisement. New properties start with the details from Brand Settings; change them here for this property only.',
      '<div class="grid-2">' +
        textField('dealerName', 'Dealer name', { placeholder: 'Your name or estate name', max: 80, autocomplete: 'name' }) +
        textField('phone', 'Phone number', { type: 'tel', inputmode: 'tel', placeholder: '0300-1234567', max: 30, autocomplete: 'tel' }) +
      '</div><div class="grid-2" style="margin-top:16px;align-items:end">' +
        '<div class="field" style="padding-bottom:4px"><label class="check"><input type="checkbox" name="waSame"> WhatsApp number is the same as phone</label></div>' +
        textField('whatsapp', 'WhatsApp number', { type: 'tel', inputmode: 'tel', placeholder: '0300-1234567', max: 30, autocomplete: 'tel' }) +
      '</div>');

    var s6 = card(6, 'Description and notes', 'Optional text for the advertisement.',
      '<div class="stack">' +
        '<div class="field" data-field-wrap="specialFeatures"><label for="f-specialFeatures">Special highlight</label>' +
          '<input class="input" id="f-specialFeatures" name="specialFeatures" placeholder="A single line, e.g. Brand new, never lived in" autocomplete="off" maxlength="160" aria-describedby="m-specialFeatures">' + msg('specialFeatures') + '</div>' +
        textArea('description', 'Property description', 4, 1200, 'Describe the property in a few sentences.', '') +
        textArea('notes', 'Private notes', 3, 1200, 'For your own reference. Never shown in the advertisement.', 'Never shown in the advertisement or the copied text.') +
      '</div>');

    var s7 = card(7, 'Photos', 'Optional. Choose up to ' + DHA.imagesCore.MAX_PHOTOS + ' photos from your Image Library. The first one is the cover photo.',
      '<div class="ph-head"><button type="button" class="btn btn-outline btn-sm" id="btnPhotos">' + DHA.icon('images', 16) + '<span id="btnPhotosText">Choose photos…</span></button>' +
      '<span class="muted" id="phCount"></span></div><div class="ph-list" id="phList" role="list" aria-label="Attached photos"></div>');

    var actions =
      '<section class="card action-bar" aria-label="Form actions"><p class="note">' +
      (editing
        ? 'Changes stay as a draft on this device until you choose Save changes.'
        : 'Your entries are kept as a draft in this browser. Choose Save property to add it to your inventory.') +
      '</p><div class="btns">' +
      (editing ? '' : '<button type="button" class="btn btn-outline" id="btnClear">' + DHA.icon('x', 16) + 'Clear form</button>') +
      '<button type="button" class="btn btn-outline" id="btnCopy">' + DHA.icon('copy', 16) + 'Copy listing text</button>' +
      '<button type="button" class="btn btn-outline" id="btnGen">' + DHA.icon('sparkles', 16) + (editing ? 'Generate designs' : 'Preview designs') + '</button>' +
      '<button type="button" class="btn btn-gold" id="btnSave">' + DHA.icon('circle-check', 16) + (editing ? 'Save changes' : 'Save property') + '</button>' +
      '</div></section>';

    return '<div class="form-col" id="formCol">' + s1 + s2 + s3 + s4 + s5 + s6 + s7 + actions + '</div>';
  }

  /* ---------------- View ---------------- */
  DHA.views.create = function (root) {
    var id = DHA.params().get('id');
    if (!id) { return init(root, null); }
    root.innerHTML = '<div class="muted" style="padding:24px 0">Loading property\u2026</div>';
    return DHA.properties.get(id).then(function (rec) {
      if (!rec) {
        root.innerHTML = '<div class="card card-pad"><h1 class="card-title" id="viewTitle" tabindex="-1">This property was not found</h1>' +
          '<p class="muted" style="margin-top:6px">It may have been deleted. Your other properties are untouched.</p>' +
          '<div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn btn-gold btn-sm" data-go="inventory">Open inventory</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-go="create">Start a new property</button></div></div>';
        return;
      }
      init(root, rec);
    }, function (err) {
      root.innerHTML = '<div class="card card-pad"><h1 class="card-title" id="viewTitle" tabindex="-1">This property could not be loaded</h1>' +
        '<p class="muted" style="margin-top:6px">' + esc((err && err.userMessage) || DHA.dbMessages.unknown) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" id="retryLoad">Try again</button></div>';
      DHA.$('#retryLoad', root).addEventListener('click', function () { DHA.navigate('create', { id: id }); });
    });
  };

  function init(root, record) {
    var p = P();
    var editId = record ? record.id : null;
    var draftKey = editId ? 'draft.' + editId : DRAFT_KEY;
    var savedRaw = record ? p.sanitizeRaw(record.data) : null;
    var draft = DHA.settings.get(draftKey, null);
    var raw, restored = false;
    if (editId) {
      raw = p.sanitizeRaw(savedRaw);
      if (draft) {
        var dr = p.sanitizeRaw(draft);
        if (JSON.stringify(dr) !== JSON.stringify(savedRaw)) { raw = dr; restored = true; }
      }
    } else {
      raw = p.sanitizeRaw(draft);
      restored = p.hasContent(raw);
      if (!restored && DHA.brandStore) {   // a new property starts with the dealer details from Brand Settings
        var bd = DHA.brandStore.get();
        raw.dealerName = bd.dealerName; raw.phone = bd.phone; raw.waSame = !!bd.waSame; raw.whatsapp = bd.waSame ? '' : bd.whatsapp;
      }
    }
    var touched = {};
    var saveTimer = null;
    var saving = false;
    var done = false; // set once a NEW property is saved: this view is finished and must not write a draft again
    var restoredNote = editId && restored;

    function isDirty() { return !!editId && JSON.stringify(raw) !== JSON.stringify(savedRaw); }

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">' + (editId ? 'Editing saved property' : 'Property information') + '</div>' +
      '<h1 id="viewTitle" tabindex="-1">' + (editId ? 'Edit property' : 'Create advertisement') + '</h1>' +
      '<p>' + (editId ? 'Update any detail, then choose Save changes.' : 'Enter what you know. Empty fields are left out of the design automatically.') + '</p></div>' +
      '<div style="display:grid;gap:8px;justify-items:end"><span class="draft-status" id="draftStatus" role="status" aria-live="polite"></span>' +
      '<button type="button" class="btn btn-outline btn-sm jump-preview" id="jumpPreview">' + DHA.icon('arrow-right', 14) + 'Jump to preview</button></div></div>' +
      (editId ? '<div class="banner is-info" id="editBanner">' + DHA.icon('info', 20) + '<div><b>Editing a property saved in your inventory</b>' +
        '<span id="editBannerText"></span><div class="banner-actions">' +
        '<button type="button" class="btn btn-outline btn-sm" id="btnDiscard" hidden>Discard unsaved edits</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-go="inventory">Back to inventory</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-go="create">Add a new property instead</button></div></div></div>' : '') +
      '<div class="create-grid"><form id="propForm" novalidate>' + buildForm(!!editId) + '</form>' +
      '<aside class="preview-col" aria-label="Listing preview"><section class="card preview" id="previewCard">' +
      '<div class="preview-top"><h2>Listing preview</h2><span id="previewMeta"></span></div>' +
      '<div class="preview-body" id="previewBody"></div><div class="ph-strip" id="phStrip" aria-label="Attached photos"></div>' +
      '<div class="lp-foot">Only fields with a value appear here and in the final advertisement.</div></section>' +
      '<section class="card locmap" id="locCard" aria-label="Location map"><div class="preview-top"><h2>Location map</h2><span id="locMeta"></span></div>' +
      '<div class="locmap-body" id="locBody"></div></section></aside></div>';

    var form = DHA.$('#propForm', root);
    form.addEventListener('submit', function (e) { e.preventDefault(); });

    /* --- push raw state into the inputs (properties, never HTML) --- */
    function populate() {
      Object.keys(raw).forEach(function (k) {
        var els = form.elements[k];
        if (!els) { return; }
        if (els.length !== undefined && els.tagName !== 'SELECT' && !els.type) {
          // RadioNodeList
          Array.prototype.forEach.call(els, function (r) { r.checked = r.value === raw[k]; });
        } else if (els.type === 'checkbox') { els.checked = raw[k] === true; }
        else { els.value = raw[k]; }
      });
    }

    /* --- visibility rules --- */
    function applyVisibility() {
      var typeChosen = !!p.typeInfo(raw.type);
      var purposeChosen = !!p.purposeInfo(raw.purpose);

      DHA.$('#detailsNeedType', root).hidden = typeChosen;
      DHA.$('#detailsBody', root).hidden = !typeChosen;
      DHA.$('#priceNeedPurpose', root).hidden = purposeChosen;
      DHA.$('#priceBody', root).hidden = !purposeChosen;

      DHA.$$('[data-detail]', root).forEach(function (el) {
        el.hidden = !(typeChosen && p.isRelevant(raw.type, el.getAttribute('data-detail')));
      });
      DHA.$$('[data-label]', root).forEach(function (el) {
        var name = el.getAttribute('data-label');
        if (name === 'houseNo') { return; }
        var label = p.label(name, raw.type);
        if (label && label !== name) { el.textContent = label; }
      });
      DHA.$$('[data-purpose]', root).forEach(function (el) { el.hidden = el.getAttribute('data-purpose') !== raw.purpose; });

      DHA.$('[data-field-wrap="phaseOther"]', root).hidden = raw.phase !== 'other';
      DHA.$('[data-field-wrap="whatsapp"]', root).hidden = raw.waSame === true;

      var t = p.typeInfo(raw.type);
      var nouns = { house: 'House number', apartment: 'Flat number', plot: 'Plot number', unit: 'Shop / office number', building: 'Building number', other: 'Property number' };
      var houseLabel = DHA.$('label[for="f-houseNo"]', root);
      if (houseLabel) { houseLabel.textContent = t ? (raw.type === 'shop' ? 'Shop number' : raw.type === 'office' ? 'Office number' : nouns[t.kind]) : 'House number'; }
    }

    /* --- messages: errors > warnings > hints --- */
    function setMsg(name, text, cls) {
      var m = DHA.$('#m-' + name, root);
      var input = form.elements[name];
      if (!m) { return; }
      m.textContent = text || '';
      m.className = 'field-msg' + (cls ? ' ' + cls : '');
      var wrap = m.closest('.field');
      if (wrap) { wrap.classList.toggle('is-invalid', cls === 'is-error'); }
      if (input && input.setAttribute) { input.setAttribute('aria-invalid', cls === 'is-error' ? 'true' : 'false'); }
    }

    function showMessages(v) {
      var names = ['rent', 'price', 'plotArea', 'coveredArea', 'bedrooms', 'bathrooms', 'drawingRoom', 'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors', 'phone', 'whatsapp'];
      names.forEach(function (n) {
        var text = '', cls = '';
        if (touched[n] && v.errors[n]) { text = v.errors[n]; cls = 'is-error'; }
        else if (touched[n] && v.warnings[n]) { text = v.warnings[n]; cls = 'is-warn'; }
        else if (n === 'rent' || n === 'price') {
          var amount = p.parseMoney(raw[n]);
          if (typeof amount === 'number' && !isNaN(amount)) {
            var words = p.priceWords(amount);
            text = p.formatPKR(amount) + (words ? '  ·  ' + words : '');
          }
        }
        setMsg(n, text, cls);
      });
    }

    /* --- preview --- */
    function chip(label, cls) { return '<span class="badge ' + (cls || '') + '">' + esc(label) + '</span>'; }

    function renderPreview(s, v) {
      var body = DHA.$('#previewBody', root);
      var meta = DHA.$('#previewMeta', root);
      var filled = s.facts.length + s.features.length + s.location.length + (s.price ? 1 : 0) + (s.contact ? 1 : 0) + (s.description ? 1 : 0);
      meta.textContent = v.ok ? 'Essentials complete' : 'Needs ' + v.missing.join(' and ');

      if (s.isEmpty) {
        body.innerHTML = '<div class="lp-empty"><div class="empty-ic">' + DHA.icon('file-image', 24) + '</div>' +
          '<b>Your listing will take shape here</b><span>Start with the purpose and type. Everything you add appears instantly.</span></div>';
        return;
      }
      var pu = p.purposeInfo(s.record.purpose);
      var html = '';
      if (pu || s.record.type) {
        html += '<div class="lp-chips">' + (pu ? chip(pu.label, 'badge-gold') : '') + (s.record.type ? chip(p.typeInfo(s.record.type).label) : '') + '</div>';
      }
      if (s.headline) { html += '<h3 class="lp-title">' + esc(s.headline.charAt(0).toUpperCase() + s.headline.slice(1)) + '</h3>'; }
      if (s.location.length || s.landmark) {
        html += '<div><div class="lp-loc">' + DHA.icon('map-pin', 16) + '<span>' + (s.location.length ? esc(s.location.join(' · ')) : esc(s.landmark)) + '</span></div>' +
          (s.location.length && s.landmark ? '<div class="lp-landmark">' + esc(s.landmark) + '</div>' : '') + '</div>';
      }
      if (s.highlight) { html += '<div class="lp-highlight">' + esc(s.highlight) + '</div>'; }
      if (s.price) {
        html += '<div class="lp-price"><small>' + esc(s.price.label) + '</small><strong>' + esc(s.price.text) +
          (s.price.suffix ? '<span class="per">' + esc(s.price.suffix) + '</span>' : '') + '</strong>' +
          (s.price.words || s.price.note ? '<div class="tags">' + (s.price.words ? '<span class="tag">' + esc(s.price.words) + '</span>' : '') +
            (s.price.note ? '<span class="tag">' + esc(s.price.note) + '</span>' : '') + '</div>' : '') + '</div>';
      }
      if (s.facts.length) {
        html += '<div class="lp-facts">' + s.facts.map(function (f) {
          return '<div class="lp-fact"><small>' + esc(f.label) + '</small><b>' + esc(f.value) + '</b></div>';
        }).join('') + '</div>';
      }
      if (s.features.length) { html += '<div class="lp-features">' + s.features.map(function (f) { return chip(f, 'badge-accent'); }).join('') + '</div>'; }
      if (s.description) { html += '<p class="lp-desc">' + esc(s.description) + '</p>'; }
      if (s.contact) {
        html += '<div class="lp-contact">' +
          (s.contact.name ? '<div>' + DHA.icon('user', 16) + '<span>' + esc(s.contact.name) + '</span></div>' : '') +
          (s.contact.phone ? '<div>' + DHA.icon('phone', 16) + '<span>' + esc(s.contact.phone) + '</span></div>' : '') +
          (s.contact.whatsapp ? '<div>' + DHA.icon('message-circle', 16) + '<span>WhatsApp ' + esc(s.contact.whatsapp) + '</span></div>' : '') + '</div>';
      }
      body.innerHTML = html;
    }

    /* --- draft saving --- */
    var statusEl = DHA.$('#draftStatus', root);
    function setStatus(text, saved) {
      statusEl.innerHTML = (saved ? DHA.icon('circle-check', 15) : '') + '<span>' + esc(text) + '</span>';
    }
    function withoutContact(r) { var o = Object.assign({}, r); o.dealerName = ''; o.phone = ''; o.whatsapp = ''; return o; }
    function saveNow() {
      clearTimeout(saveTimer);
      saveTimer = null;
      if (done) { return; }
      if (editId) {
        if (isDirty()) {
          var kept = DHA.settings.set(draftKey, raw);
          setStatus(kept ? 'Unsaved changes, kept as a draft on this device' : 'Unsaved changes. Browser storage is unavailable, so they are not kept as a draft', false);
        } else {
          DHA.settings.remove(draftKey);
          setStatus('All changes saved', true);
        }
        syncEditUi();
        return;
      }
      if (p.hasContent(withoutContact(raw))) {   // dealer details alone (the Brand Settings defaults) are not a draft
        var ok = DHA.settings.set(draftKey, raw);
        setStatus(ok ? 'Draft saved on this device' : 'Could not save draft: browser storage is unavailable', ok);
      } else {
        DHA.settings.remove(draftKey);
        setStatus('Nothing to save yet', false);
      }
    }
    function syncEditUi() {
      if (!editId) { return; }
      var dirty = isDirty();
      var text = DHA.$('#editBannerText', root);
      var discard = DHA.$('#btnDiscard', root);
      if (text) {
        text.textContent = (restoredNote ? 'Your unsaved edits from earlier were restored. ' : '') +
          (dirty ? 'You have unsaved changes. They are kept as a draft on this device until you save or discard them.'
                 : 'All changes are saved. Last saved ' + DHA.timeAgo(record.updatedAt) + '.');
      }
      if (discard) { discard.hidden = !dirty; }
    }
    function scheduleSave() {
      if (done) { return; }
      setStatus(editId ? 'Unsaved changes…' : 'Saving…', false);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveNow, 400);
    }

    /* --- location map: the saved region for this phase + block, with an optional marker --- */
    var loc = { key: null, token: 0, timer: null, region: null, frame: null };
    function locKeyNow() {
      var k = DHA.mapsCore ? DHA.mapsCore.blockKey(raw.block) : '';
      return raw.phase && k ? raw.phase + '|' + k : '';
    }
    function locLabel() {
      return (raw.phase === 'other' ? 'Other DHA extension' : 'DHA Phase ' + raw.phase) + ', ' + DHA.mapsCore.blockLabel(raw.block);
    }
    function markerNow() {
      var key = locKeyNow();
      if (!key || raw.markerFor !== key || raw.markerX === '' || raw.markerY === '') { return null; }
      return DHA.mapsCore.cleanMarker(raw.markerX, raw.markerY);
    }
    function setMarker(pt) {
      if (pt) { raw.markerX = String(pt.x); raw.markerY = String(pt.y); raw.markerFor = locKeyNow(); }
      else { raw.markerX = ''; raw.markerY = ''; raw.markerFor = ''; }
      drawMarker();
      refresh();
    }
    function drawMarker() {
      var body = DHA.$('#locBody', root); if (!body) { return; }
      var old = DHA.$('.locmap-pin', body); if (old) { old.parentNode.removeChild(old); }
      var m = markerNow();
      var rm = DHA.$('#locRemove', body); if (rm) { rm.hidden = !m; }
      var note = DHA.$('#locMarkNote', body);
      if (note) { note.textContent = m ? 'Marker placed. Click the map to move it.' : 'Optional: click the map to mark where this property is.'; }
      if (!m || !loc.frame) { return; }
      var pin = document.createElement('span');
      pin.className = 'locmap-pin';
      pin.style.left = (m.x * 100) + '%'; pin.style.top = (m.y * 100) + '%';
      pin.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6" fill="#fff" stroke="none"/></svg>';
      loc.frame.appendChild(pin);
    }
    function locMessage(html) {
      var body = DHA.$('#locBody', root); if (!body) { return; }
      loc.frame = null; body.innerHTML = html;
      DHA.$('#locMeta', root).textContent = '';
    }
    function showRegion(region, canvas, mapName) {
      var body = DHA.$('#locBody', root); if (!body) { return; }
      body.innerHTML = '<div class="locmap-frame can-mark" id="locFrame" tabindex="0" role="application" aria-label="Map of ' + esc(locLabel()) + '. Click to place a location marker, or use the arrow keys."></div>' +
        '<div class="locmap-title">' + esc(region.name) + '</div>' +
        '<p class="locmap-note" id="locMarkNote"></p>' +
        '<div class="locmap-actions"><button type="button" class="btn btn-ghost btn-sm" id="locRemove" hidden>Remove marker</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-go="maps">Open the maps library</button></div>' +
        '<p class="locmap-note">From ' + esc(mapName) + '. The marker is saved with this property.</p>';
      var frame = DHA.$('#locFrame', body);
      canvas.setAttribute('aria-hidden', 'true');
      frame.appendChild(canvas);
      loc.frame = frame;
      DHA.$('#locMeta', root).textContent = 'Saved region';
      frame.addEventListener('click', function (e) {
        var r = frame.getBoundingClientRect();
        if (!r.width || !r.height) { return; }
        setMarker(DHA.mapsCore.cleanMarker((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
      });
      frame.addEventListener('keydown', function (e) {
        var k = e.key, step = e.shiftKey ? 0.1 : 0.02, cur = markerNow() || { x: 0.5, y: 0.5 };
        var d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k];
        if (d) { e.preventDefault(); setMarker(DHA.mapsCore.cleanMarker(Math.min(1, Math.max(0, cur.x + d[0])), Math.min(1, Math.max(0, cur.y + d[1])))); }
        else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); setMarker(null); }
      });
      DHA.$('#locRemove', body).addEventListener('click', function () { setMarker(null); });
      drawMarker();
    }
    function updateLocMap() {
      if (!DHA.regions || !DHA.mapsCore || !DHA.$('#locBody', root)) { return; }
      var key = locKeyNow();
      if (key === loc.key) { return; }
      loc.key = key; loc.region = null;
      var my = ++loc.token;
      clearTimeout(loc.timer);
      if (raw.markerFor && raw.markerFor !== key) { raw.markerX = ''; raw.markerY = ''; raw.markerFor = ''; }   // a marker only means something on its own block
      if (!key) {
        locMessage('<p class="locmap-note">Choose a DHA phase and enter the block. If you have saved that block from one of your maps, it appears here automatically.</p>');
        return;
      }
      locMessage('<p class="locmap-note">Looking for ' + esc(locLabel()) + '…</p>');
      loc.timer = setTimeout(function () {
        DHA.regions.find(raw.phase, raw.block).then(function (region) {
          if (my !== loc.token) { return; }
          if (!region) {
            DHA.maps.count().catch(function () { return 0; }).then(function (n) {
              if (my !== loc.token) { return; }
              locMessage('<p class="locmap-title">No saved map for ' + esc(locLabel()) + '</p>' +
                '<p class="locmap-note">' + (n ? 'Open one of your maps and crop this block once. It will then be found automatically every time.' : 'Add a DHA map to the library, then crop this block from it once.') + '</p>' +
                '<div class="locmap-actions"><button type="button" class="btn btn-outline btn-sm" data-go="maps">' + DHA.icon('map', 16) + (n ? 'Crop this block' : 'Add a map') + '</button></div>' +
                '<p class="locmap-note">Your entries here are saved as a draft, so you can come back.</p>');
            });
            return;
          }
          return DHA.regions.render(region.id, 900).then(function (res) {
            if (my !== loc.token) { return; }
            loc.region = region;
            showRegion(region, res.canvas, res.map.name);
          });
        }).catch(function (err) {
          if (my !== loc.token) { return; }
          locMessage('<p class="locmap-title">The saved map could not be shown</p><p class="locmap-note">' + esc((err && err.userMessage) || 'Something went wrong while drawing it.') + '</p>');
        });
      }, 250);
    }

    /* --- photos attached from the Image Library (stored as a list of ids in raw.photos) --- */
    var ph = { key: null, urls: [], token: 0 };
    function phRevoke() { ph.urls.forEach(function (u) { URL.revokeObjectURL(u); }); ph.urls = []; }
    window.addEventListener('hashchange', phRevoke, { once: true });
    function setPhotos(ids) { raw.photos = DHA.imagesCore.joinPhotoIds(ids); refresh(); }
    function renderPhotos() {
      var ids = DHA.imagesCore.parsePhotoIds(raw.photos), k = ids.join(',');
      if (k === ph.key) { return; }
      ph.key = k;
      var my = ++ph.token, list = DHA.$('#phList', root), strip = DHA.$('#phStrip', root);
      DHA.$('#phCount', root).textContent = ids.length ? ids.length + ' of ' + DHA.imagesCore.MAX_PHOTOS + ' attached' : 'No photos attached';
      DHA.$('#btnPhotosText', root).textContent = ids.length ? 'Change photos…' : 'Choose photos…';
      if (!ids.length) { phRevoke(); list.innerHTML = ''; strip.innerHTML = ''; return; }
      DHA.images.getMany(ids).then(function (recs) {
        if (my !== ph.token) { return; }
        phRevoke();
        list.innerHTML = recs.map(function (r, i) {
          var id = ids[i];
          var body = r ? '<img src="' + (function () { var u = URL.createObjectURL(r.thumb); ph.urls.push(u); return u; })() + '" alt="' + esc(r.name) + '" width="' + (r.thumbWidth || 112) + '" height="' + (r.thumbHeight || 84) + '">'
            : '<div class="ph-missing">Photo missing. It was deleted from the library.</div>';
          return '<div class="ph-item" role="listitem">' + body + (i === 0 ? '<span class="ph-cover">Cover</span>' : '') +
            '<div class="ph-bar"><button type="button" class="icon-btn" data-ph="left" data-id="' + esc(id) + '" aria-label="Move earlier"' + (i === 0 ? ' disabled' : '') + '>' + DHA.icon('chevron-left', 16) + '</button>' +
            '<button type="button" class="icon-btn" data-ph="remove" data-id="' + esc(id) + '" aria-label="Remove ' + esc(r ? r.name : 'missing photo') + '">' + DHA.icon('x', 16) + '</button>' +
            '<button type="button" class="icon-btn" data-ph="right" data-id="' + esc(id) + '" aria-label="Move later"' + (i === ids.length - 1 ? ' disabled' : '') + '>' + DHA.icon('chevron-right', 16) + '</button></div></div>';
        }).join('');
        strip.innerHTML = recs.filter(Boolean).slice(0, 6).map(function (r) {
          var u = URL.createObjectURL(r.thumb); ph.urls.push(u);
          return '<img src="' + u + '" alt="' + esc(r.name) + '">';
        }).join('');
      }, function () { if (my === ph.token) { list.innerHTML = '<p class="muted">Your photos could not be loaded.</p>'; } });
    }

    function refresh(skipSave) {
      var v = p.validate(raw);
      applyVisibility();
      showMessages(v);
      renderPreview(p.summary(raw), v);
      updateLocMap();
      renderPhotos();
      syncEditUi();
      if (!skipSave) { scheduleSave(); }
    }

    /* --- events --- */
    function readInto(t) {
      var name = t.name;
      if (!name || !Object.prototype.hasOwnProperty.call(raw, name)) { return false; }
      raw[name] = t.type === 'checkbox' ? t.checked : t.value;
      return true;
    }
    form.addEventListener('input', function (e) { if (readInto(e.target)) { refresh(); } });
    form.addEventListener('change', function (e) { if (readInto(e.target)) { refresh(); } });

    /* Tidy a value the way a dealer expects to see it: 2.5 lakh -> 250,000, 3001234567 -> 0300-1234567 */
    function tidy(name) {
      var el = form.elements[name];
      if (!el || typeof el.value !== 'string' || !el.value) { return; }
      if (name === 'rent' || name === 'price') {
        var m = p.parseMoney(el.value);
        if (typeof m === 'number' && !isNaN(m)) { el.value = p.groupDigits(m); raw[name] = el.value; }
      } else if (name === 'phone' || name === 'whatsapp') {
        var ph = p.parsePhone(el.value);
        if (ph && ph.valid) { el.value = ph.display; raw[name] = el.value; }
      }
    }

    form.addEventListener('focusout', function (e) {
      var name = e.target.name;
      if (!name || !Object.prototype.hasOwnProperty.call(raw, name)) { return; }
      touched[name] = true;
      tidy(name);
      refresh();
    });

    DHA.$('#btnPhotos', root).addEventListener('click', function () {
      DHA.images.pick({ selected: DHA.imagesCore.parsePhotoIds(raw.photos), max: DHA.imagesCore.MAX_PHOTOS }).then(function (ids) { if (ids) { setPhotos(ids); } });
    });
    DHA.$('#phList', root).addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-ph]') : null; if (!b) { return; }
      var ids = DHA.imagesCore.parsePhotoIds(raw.photos), i = ids.indexOf(b.getAttribute('data-id')), act = b.getAttribute('data-ph');
      if (i < 0) { return; }
      if (act === 'remove') { ids.splice(i, 1); }
      else { var j = act === 'left' ? i - 1 : i + 1; if (j < 0 || j >= ids.length) { return; } var t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
      setPhotos(ids);
    });

    // Pressing an action button must not blur the field being edited first: the blur can show an
    // error message, shift the page, and make the click miss the button.
    var actionBar = DHA.$('.action-bar', root);
    if (actionBar) { actionBar.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('button')) { e.preventDefault(); } }); }

    DHA.$('#btnCopy', root).addEventListener('click', function () {
      var s = p.summary(raw);
      if (s.isEmpty) { DHA.toast('Nothing to copy yet', 'Fill in a few details first.'); return; }
      copyText(p.toText(raw)).then(function (ok) {
        if (ok) { DHA.toast('Listing text copied', 'Paste it into WhatsApp or Facebook.', 'success'); }
        else { DHA.toast('Could not copy', 'Your browser blocked clipboard access.', 'error'); }
      });
    });

    var clearBtn = DHA.$('#btnClear', root);
    if (clearBtn) { clearBtn.addEventListener('click', function () {
      if (!p.hasContent(raw)) { DHA.toast('The form is already empty'); return; }
      DHA.confirm({
        title: 'Clear this form?',
        message: 'Everything you entered, including the saved draft, will be removed. This cannot be undone.',
        confirmText: 'Clear form', cancelText: 'Keep editing', danger: true
      }).then(function (yes) {
        if (!yes) { return; }
        raw = p.blank();
        touched = {};
        populate();
        DHA.settings.remove(draftKey);
        refresh(true);
        setStatus('Form cleared', false);
        DHA.toast('Form cleared', '', 'success');
      });
    }); }

    /* --- discard unsaved edits (edit mode) --- */
    var discardBtn = DHA.$('#btnDiscard', root);
    if (discardBtn) {
      discardBtn.addEventListener('click', function () {
        DHA.confirm({
          title: 'Discard unsaved edits?',
          message: 'The form goes back to the last saved version of this property. Your unsaved changes will be lost.',
          confirmText: 'Discard edits', cancelText: 'Keep editing', danger: true
        }).then(function (yes) {
          if (!yes) { return; }
          clearTimeout(saveTimer);
          saveTimer = null;
          raw = p.sanitizeRaw(savedRaw);
          touched = {};
          restoredNote = false;
          populate();
          DHA.settings.remove(draftKey);
          refresh(true);
          setStatus('All changes saved', true);
          DHA.toast('Edits discarded', '', 'success');
        });
      });
    }

    /* --- save to the inventory (IndexedDB) --- */
    DHA.$('#btnSave', root).addEventListener('click', function () {
      if (saving) { return; }
      ['rent', 'price', 'phone', 'whatsapp'].forEach(tidy);
      var v = p.validate(raw);
      Object.keys(v.errors).concat(Object.keys(v.warnings)).forEach(function (n) { touched[n] = true; });
      refresh(true);
      if (!v.ok) {
        var first = v.missing.length ? DHA.$('input[name="' + v.missing[0] + '"]', root) : form.elements[Object.keys(v.errors)[0]];
        DHA.toast('Cannot save yet', v.missing.length ? 'Choose the ' + v.missing.join(' and ') + ' first.' : 'Fix the highlighted fields first.', 'error');
        if (first) {
          if (first.scrollIntoView) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
          if (first.focus) { first.focus({ preventScroll: true }); }
        }
        return;
      }
      var btn = this;
      saving = true;
      btn.disabled = true;
      setStatus('Saving to your inventory\u2026', false);
      DHA.properties.save(raw, editId).then(function (rec) {
        clearTimeout(saveTimer);
        saveTimer = null;
        DHA.settings.remove(draftKey);
        if (!editId) {
          done = true;
          DHA.toast('Property saved', 'It is now in your inventory.', 'success');
          location.replace('#/create?id=' + encodeURIComponent(rec.id)); // reopen in edit mode
        } else {
          record = rec;
          savedRaw = p.sanitizeRaw(rec.data);
          restoredNote = false;
          setStatus(isDirty() ? 'Unsaved changes…' : 'All changes saved', !isDirty());
          syncEditUi();
          DHA.toast('Changes saved', '', 'success');
        }
      }).catch(function (err) {
        var msg = (err && err.userMessage) || DHA.dbMessages.unknown;
        setStatus('Not saved: ' + msg, false);
        DHA.toast('Could not save', msg, 'error');
      }).then(function () { saving = false; btn.disabled = false; });
    });

    /* --- open the three-design generator --- */
    DHA.$('#btnGen', root).addEventListener('click', function () {
      if (!raw.purpose || !raw.type) { DHA.toast('Choose the purpose and type first', 'The designs need to know whether it is for sale or rent and what kind of property it is.', 'info'); return; }
      if (editId) {
        if (isDirty()) { DHA.toast('Save your changes first', 'The designs are made from the saved property. Choose Save changes, then Generate designs.', 'info'); return; }
        DHA.navigate('generate', { id: editId });
      } else {
        if (saveTimer) { saveNow(); }
        DHA.navigate('generate', { draft: 1 });
      }
    });

    DHA.$('#jumpPreview', root).addEventListener('click', function () {
      var el = DHA.$('#previewCard', root);
      if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });

    // Flush a pending save if the user navigates away straight after typing
    window.addEventListener('hashchange', function flush() {
      window.removeEventListener('hashchange', flush);
      if (saveTimer) { saveNow(); }
    });

    populate();
    refresh(true);
    if (editId) {
      setStatus(restored ? 'Unsaved edits restored, kept as a draft on this device' : 'All changes saved', !restored);
    } else if (restored) {
      setStatus(announcedDraft ? 'Draft saved on this device' : 'Draft restored from your last visit', true);
      announcedDraft = true;
    } else {
      setStatus('Draft saves automatically', false);
    }
  }

  /* ---------------- Clipboard with a fallback for older browsers ---------------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
})();
