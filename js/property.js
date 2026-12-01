/* ==========================================================================
   DHA Estate Studio - property.js
   Property data model and all pure logic for Stage 2: Pakistani currency,
   area units, phone numbers, validation, the listing summary and the plain
   text export. No DOM access here, so it can be unit-tested on its own and
   reused unchanged by the IndexedDB layer (Stage 3) and the ad generator.

   Rules from the brief:
   - every field is optional except Purpose and Type
   - empty fields are never shown in the final design
   - nothing about DHA geography is invented (block names are free text)
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var P = {};

  P.SCHEMA = 1;

  P.PURPOSES = [
    { id: 'rent', label: 'For Rent' },
    { id: 'sale', label: 'For Sale' }
  ];

  /* kind decides which detail fields make sense for a property type */
  P.TYPES = [
    { id: 'house', label: 'House', kind: 'house' },
    { id: 'apartment', label: 'Apartment', kind: 'apartment' },
    { id: 'flat', label: 'Flat', kind: 'apartment' },
    { id: 'residential-plot', label: 'Residential Plot', kind: 'plot' },
    { id: 'commercial-plot', label: 'Commercial Plot', kind: 'plot' },
    { id: 'shop', label: 'Shop', kind: 'unit' },
    { id: 'office', label: 'Office', kind: 'unit' },
    { id: 'commercial-building', label: 'Commercial Building', kind: 'building' },
    { id: 'other', label: 'Other', kind: 'other' }
  ];

  P.PHASES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  P.AREA_UNITS = [
    { id: 'sqft', label: 'Sq. Ft.' },
    { id: 'marla', label: 'Marla' },
    { id: 'kanal', label: 'Kanal' }
  ];

  P.FURNISHING = [
    { id: 'furnished', label: 'Furnished' },
    { id: 'unfurnished', label: 'Unfurnished' }
  ];

  P.STATUSES = [
    { id: 'available', label: 'Available' },
    { id: 'rented', label: 'Rented' },
    { id: 'sold', label: 'Sold' },
    { id: 'unavailable', label: 'Unavailable' }
  ];

  P.NEGOTIABLE = [
    { id: 'negotiable', label: 'Negotiable' },
    { id: 'fixed', label: 'Non-negotiable' }
  ];

  var ALL_DETAILS = ['plotArea', 'coveredArea', 'dimensions', 'bedrooms', 'bathrooms', 'drawingRoom',
    'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors', 'furnishing'];

  var RELEVANT = {
    house: ['plotArea', 'coveredArea', 'bedrooms', 'bathrooms', 'drawingRoom', 'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors', 'furnishing'],
    apartment: ['coveredArea', 'bedrooms', 'bathrooms', 'drawingRoom', 'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors', 'furnishing'],
    plot: ['plotArea', 'dimensions'],
    unit: ['coveredArea', 'bathrooms', 'parking', 'floors', 'furnishing'],
    building: ['plotArea', 'coveredArea', 'bathrooms', 'parking', 'floors'],
    other: ALL_DETAILS
  };

  var COUNT_FIELDS = ['bedrooms', 'bathrooms', 'drawingRoom', 'diningRoom', 'kitchen', 'servantQuarter', 'parking', 'floors'];

  /* ---------------- Lookups ---------------- */
  function find(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } }
    return null;
  }
  P.typeInfo = function (id) { return find(P.TYPES, id); };
  P.purposeInfo = function (id) { return find(P.PURPOSES, id); };

  /* Which detail fields apply to this property type. Unknown type: none. */
  P.relevantFields = function (typeId) {
    var t = P.typeInfo(typeId);
    return t ? RELEVANT[t.kind].slice() : [];
  };
  P.isRelevant = function (typeId, field) { return P.relevantFields(typeId).indexOf(field) > -1; };

  /* Labels that change with the property kind */
  P.label = function (field, typeId) {
    var t = P.typeInfo(typeId);
    var kind = t ? t.kind : 'other';
    if (field === 'bathrooms') { return (kind === 'unit' || kind === 'building') ? 'Washrooms' : 'Bathrooms'; }
    if (field === 'floors') { return (kind === 'apartment' || kind === 'unit') ? 'Floor' : 'Floors'; }
    var map = {
      plotArea: 'Plot area', coveredArea: 'Covered area', dimensions: 'Plot dimensions', bedrooms: 'Bedrooms',
      drawingRoom: 'Drawing rooms', diningRoom: 'Dining rooms', kitchen: 'Kitchens', servantQuarter: 'Servant quarters',
      parking: 'Parking (cars)', furnishing: 'Furnishing'
    };
    return map[field] || field;
  };

  /* ---------------- Blank record ---------------- */
  P.blank = function () {
    return {
      purpose: '', type: '', status: 'available',
      phase: '', phaseOther: '', block: '', street: '', houseNo: '', sector: '', landmark: '',
      plotArea: '', plotUnit: 'marla', coveredArea: '', coveredUnit: 'sqft', dimensions: '',
      bedrooms: '', bathrooms: '', drawingRoom: '', diningRoom: '', kitchen: '', servantQuarter: '',
      parking: '', floors: '', furnishing: '', features: '',
      rent: '', price: '', negotiable: '',
      dealerName: '', phone: '', waSame: false, whatsapp: '',
      description: '', specialFeatures: '', notes: '',
      // location marker on the saved map region (Stage 5): fractions 0..1 of the region, valid only for markerFor = 'phase|BLOCK'
      markerX: '', markerY: '', markerFor: '',
      // photos from the Image Library (Stage 6): comma-separated image ids, first = cover
      photos: ''
    };
  };

  /* Merge saved/untrusted data into a blank record, keeping only known keys. */
  P.sanitizeRaw = function (input) {
    var out = P.blank();
    if (!input || typeof input !== 'object') { return out; }
    Object.keys(out).forEach(function (k) {
      var v = input[k];
      if (typeof out[k] === 'boolean') { out[k] = v === true; }
      else if (typeof v === 'string') { out[k] = v.slice(0, 2000); }
      else if (typeof v === 'number' && isFinite(v)) { out[k] = String(v); }
    });
    // enumerated fields must hold a known value, otherwise they are reset
    if (!P.purposeInfo(out.purpose)) { out.purpose = ''; }
    if (!P.typeInfo(out.type)) { out.type = ''; }
    if (!find(P.STATUSES, out.status)) { out.status = 'available'; }
    if (out.phase !== 'other' && P.PHASES.indexOf(out.phase) === -1) { out.phase = ''; }
    if (!find(P.FURNISHING, out.furnishing)) { out.furnishing = ''; }
    if (!find(P.NEGOTIABLE, out.negotiable)) { out.negotiable = ''; }
    if (!find(P.AREA_UNITS, out.plotUnit)) { out.plotUnit = 'marla'; }
    if (!find(P.AREA_UNITS, out.coveredUnit)) { out.coveredUnit = 'sqft'; }
    return out;
  };

  /* True when the user has typed or chosen anything at all. Units and the
     default checkbox state do not count. */
  P.hasContent = function (raw) {
    var skip = { plotUnit: 1, coveredUnit: 1, waSame: 1, status: 1, markerX: 1, markerY: 1, markerFor: 1 };
    return Object.keys(raw).some(function (k) {
      return !skip[k] && typeof raw[k] === 'string' && raw[k].trim() !== '';
    });
  };

  /* ---------------- Money (PKR) ---------------- */
  var MULT = {
    crore: 1e7, cr: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5,
    million: 1e6, mn: 1e6, m: 1e6, thousand: 1e3, k: 1e3
  };

  /* Accepts 125000, 1,25,000, Rs. 125,000, 85 lakh, 2.5 crore, 50k.
     Returns null (empty or zero), NaN (cannot read it) or a whole number. */
  P.parseMoney = function (input) {
    if (input == null) { return null; }
    var s = String(input).toLowerCase().replace(/pkr|rs\.?|₨/g, '').replace(/,/g, '').trim();
    if (!s) { return null; }
    var m = s.match(/^(\d+(?:\.\d+)?)\s*(crore|cr|lakhs?|lacs?|million|mn|m|thousand|k)?$/);
    if (!m) { return NaN; }
    var v = Math.round(parseFloat(m[1]) * (m[2] ? MULT[m[2]] : 1));
    if (v === 0) { return null; }
    if (!isFinite(v) || v > 1e13) { return NaN; }
    return v;
  };

  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  P.groupDigits = group;

  P.formatPKR = function (n) {
    return typeof n === 'number' && isFinite(n) && n > 0 ? 'Rs. ' + group(Math.round(n)) : '';
  };

  /* 8500000 -> "85 Lakh"; 12345678 -> "≈ 1.23 Crore"; below 1 lakh -> "" */
  P.priceWords = function (n) {
    if (typeof n !== 'number' || !isFinite(n) || n < 1e5) { return ''; }
    var unit = n >= 1e7 ? 1e7 : 1e5;
    var name = n >= 1e7 ? 'Crore' : 'Lakh';
    var scaled = Math.round((n / unit) * 100) / 100;
    var text = String(scaled);
    var approx = Math.abs(scaled * unit - n) > 0.5;
    return (approx ? '≈ ' : '') + text + ' ' + name;
  };

  /* ---------------- Area and counts ---------------- */
  P.parseArea = function (input) {
    var s = String(input == null ? '' : input).replace(/,/g, '').trim();
    if (!s) { return null; }
    if (!/^\d+(\.\d+)?$/.test(s)) { return NaN; }
    var v = Math.round(parseFloat(s) * 100) / 100;
    return v > 0 && v <= 1e6 ? v : NaN;
  };

  P.formatArea = function (area) {
    if (!area || !isFinite(area.value)) { return ''; }
    var u = find(P.AREA_UNITS, area.unit) || P.AREA_UNITS[0];
    return String(area.value) + ' ' + u.label;
  };

  P.parseCount = function (input) {
    var s = String(input == null ? '' : input).trim();
    if (!s) { return null; }
    return /^\d{1,2}$/.test(s) ? parseInt(s, 10) : NaN;
  };

  /* ---------------- Phone numbers (Pakistan) ---------------- */
  /* Returns null for empty input, otherwise { valid, kind, display, intl, digits } */
  P.parsePhone = function (input) {
    var raw = String(input == null ? '' : input).trim();
    if (!raw) { return null; }
    var d = raw.replace(/\D/g, '');
    if (d.indexOf('0092') === 0) { d = '0' + d.slice(4); }
    else if (d.indexOf('92') === 0 && d.length >= 12) { d = '0' + d.slice(2); }
    else if (d.length === 10 && d.charAt(0) === '3') { d = '0' + d; }

    if (/^03\d{9}$/.test(d)) {
      return { valid: true, kind: 'mobile', digits: d, display: d.slice(0, 4) + '-' + d.slice(4), intl: '+92' + d.slice(1) };
    }
    if (/^0[2-9]\d{8,9}$/.test(d) && d.indexOf('03') !== 0) {
      return { valid: true, kind: 'landline', digits: d, display: d.slice(0, 3) + '-' + d.slice(3), intl: '+92' + d.slice(1) };
    }
    return { valid: false, kind: 'unknown', digits: d, display: raw, intl: '' };
  };

  /* ---------------- Text helpers ---------------- */
  function trim(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function splitList(s, maxItems, maxLen) {
    var seen = {};
    var out = [];
    String(s || '').split(/[\n,;]+/).forEach(function (part) {
      var t = trim(part).slice(0, maxLen);
      var key = t.toLowerCase();
      if (t && !seen[key] && out.length < maxItems) { seen[key] = true; out.push(t); }
    });
    return out;
  }

  /* ---------------- clean(): raw form strings -> typed record ----------------
     Invalid numbers become null here; validate() reports them separately. */
  P.clean = function (rawIn) {
    var raw = P.sanitizeRaw(rawIn);
    var rec = {
      schema: P.SCHEMA,
      purpose: P.purposeInfo(raw.purpose) ? raw.purpose : '',
      type: P.typeInfo(raw.type) ? raw.type : '',
      status: find(P.STATUSES, raw.status) ? raw.status : 'available',
      phase: raw.phase === 'other' || P.PHASES.indexOf(raw.phase) > -1 ? raw.phase : '',
      phaseOther: trim(raw.phaseOther).slice(0, 60),
      block: trim(raw.block).slice(0, 30),
      street: trim(raw.street).slice(0, 40),
      houseNo: trim(raw.houseNo).slice(0, 30),
      sector: trim(raw.sector).slice(0, 30),
      landmark: trim(raw.landmark).slice(0, 100),
      plotArea: null, coveredArea: null,
      dimensions: trim(raw.dimensions).slice(0, 40),
      furnishing: find(P.FURNISHING, raw.furnishing) ? raw.furnishing : '',
      features: splitList(raw.features, 30, 60),
      rent: null, price: null,
      negotiable: find(P.NEGOTIABLE, raw.negotiable) ? raw.negotiable : '',
      dealerName: trim(raw.dealerName).slice(0, 80),
      phone: trim(raw.phone).slice(0, 30),
      waSame: raw.waSame === true,
      whatsapp: trim(raw.whatsapp).slice(0, 30),
      description: String(raw.description).trim().slice(0, 1200),
      specialFeatures: trim(raw.specialFeatures).slice(0, 160),
      notes: String(raw.notes).trim().slice(0, 1200)
    };

    var pa = P.parseArea(raw.plotArea);
    if (typeof pa === 'number' && !isNaN(pa)) { rec.plotArea = { value: pa, unit: raw.plotUnit }; }
    var ca = P.parseArea(raw.coveredArea);
    if (typeof ca === 'number' && !isNaN(ca)) { rec.coveredArea = { value: ca, unit: raw.coveredUnit }; }

    COUNT_FIELDS.forEach(function (f) {
      var c = P.parseCount(raw[f]);
      rec[f] = typeof c === 'number' && !isNaN(c) ? c : null;
    });

    var rent = P.parseMoney(raw.rent);
    var price = P.parseMoney(raw.price);
    rec.rent = typeof rent === 'number' && !isNaN(rent) ? rent : null;
    rec.price = typeof price === 'number' && !isNaN(price) ? price : null;
    return rec;
  };

  /* ---------------- validate() ---------------- */
  /* errors block a clean value; warnings only inform. Both keyed by field. */
  P.validate = function (rawIn) {
    var raw = P.sanitizeRaw(rawIn);
    var errors = {};
    var warnings = {};
    var missing = [];

    if (!raw.purpose) { missing.push('purpose'); }
    if (!raw.type) { missing.push('type'); }

    ['rent', 'price'].forEach(function (f) {
      var v = P.parseMoney(raw[f]);
      if (typeof v === 'number' && isNaN(v)) { errors[f] = 'Enter an amount such as 125000, 85 lakh or 2.5 crore.'; }
    });
    ['plotArea', 'coveredArea'].forEach(function (f) {
      var v = P.parseArea(raw[f]);
      if (typeof v === 'number' && isNaN(v)) { errors[f] = 'Enter a number greater than zero.'; }
    });
    COUNT_FIELDS.forEach(function (f) {
      var v = P.parseCount(raw[f]);
      if (typeof v === 'number' && isNaN(v)) { errors[f] = 'Enter a whole number from 0 to 99.'; }
    });
    ['phone', 'whatsapp'].forEach(function (f) {
      var p = P.parsePhone(raw[f]);
      if (p && !p.valid) { warnings[f] = 'This does not look like a Pakistani number, for example 0300-1234567. You can still use it.'; }
    });
    return { errors: errors, warnings: warnings, missing: missing, ok: missing.length === 0 && Object.keys(errors).length === 0 };
  };

  /* ---------------- summary(): what the design will show ---------------- */
  /* "b" -> "Block B", "block c" -> "Block C", "Block K" -> "Block K" */
  function numericLabel(value, prefix) {
    var v = trim(value).replace(new RegExp('^' + prefix + '\\b\\s*', 'i'), '');
    if (!v) { return ''; }
    if (/^[a-z]$/i.test(v)) { v = v.toUpperCase(); }
    return prefix + ' ' + v;
  }

  P.locationParts = function (rec) {
    var parts = [];
    if (rec.phase === 'other') { if (rec.phaseOther) { parts.push(rec.phaseOther); } }
    else if (rec.phase) { parts.push('DHA Phase ' + rec.phase); }
    var block = numericLabel(rec.block, 'Block');
    if (block) { parts.push(block); }
    var sector = numericLabel(rec.sector, 'Sector');
    if (sector) { parts.push(sector); }
    if (rec.street) { parts.push(/^\d+[a-z]?$/i.test(rec.street) ? 'Street ' + rec.street : rec.street); }
    if (rec.houseNo) {
      var t = P.typeInfo(rec.type);
      var kind = t ? t.kind : 'other';
      var noun = kind === 'house' ? 'House' : kind === 'apartment' ? 'Flat' : kind === 'plot' ? 'Plot'
        : t && t.id === 'shop' ? 'Shop' : t && t.id === 'office' ? 'Office' : 'No.';
      parts.push(/^\d+[a-z]?$/i.test(rec.houseNo) ? noun + ' ' + rec.houseNo : rec.houseNo);
    }
    return parts;
  };

  P.headline = function (rec) {
    var t = P.typeInfo(rec.type);
    var pu = P.purposeInfo(rec.purpose);
    if (!t && !pu) { return ''; }
    var kind = t ? t.kind : 'other';
    var size = (kind === 'apartment' || kind === 'unit')
      ? (rec.coveredArea || rec.plotArea) : (rec.plotArea || rec.coveredArea);
    var left = [size ? P.formatArea(size) : '', t ? t.label : 'Property'].filter(Boolean).join(' ');
    return left + (pu ? ' ' + pu.label.toLowerCase() : '');
  };

  /* Short title for lists: "1 Kanal House for rent", or a neutral fallback. */
  P.displayTitle = function (rawIn) {
    var h = P.headline(P.clean(rawIn));
    return h ? h.charAt(0).toUpperCase() + h.slice(1) : 'Untitled property';
  };

  P.summary = function (rawIn) {
    var rec = P.clean(rawIn);
    var rel = P.relevantFields(rec.type);
    var facts = [];

    function area(field) {
      if (rel.indexOf(field) > -1 && rec[field]) { facts.push({ key: field, label: P.label(field, rec.type), value: P.formatArea(rec[field]) }); }
    }
    area('plotArea');
    area('coveredArea');
    if (rel.indexOf('dimensions') > -1 && rec.dimensions) { facts.push({ key: 'dimensions', label: P.label('dimensions', rec.type), value: rec.dimensions }); }
    COUNT_FIELDS.forEach(function (f) {
      if (rel.indexOf(f) > -1 && rec[f] != null && rec[f] > 0) { facts.push({ key: f, label: P.label(f, rec.type), value: String(rec[f]) }); }
    });
    if (rel.indexOf('furnishing') > -1 && rec.furnishing) { facts.push({ key: 'furnishing', label: 'Furnishing', value: find(P.FURNISHING, rec.furnishing).label }); }

    var price = null;
    var amount = rec.purpose === 'rent' ? rec.rent : rec.purpose === 'sale' ? rec.price : null;
    if (amount) {
      price = {
        label: rec.purpose === 'rent' ? 'Monthly rent' : 'Demand price',
        amount: amount,
        text: P.formatPKR(amount),
        words: P.priceWords(amount),
        suffix: rec.purpose === 'rent' ? 'per month' : '',
        note: rec.negotiable ? find(P.NEGOTIABLE, rec.negotiable).label : ''
      };
    }

    var phone = P.parsePhone(rec.phone);
    var wa = rec.waSame ? phone : P.parsePhone(rec.whatsapp);
    var contact = {
      name: rec.dealerName,
      phone: phone ? phone.display : '',
      whatsapp: wa ? wa.display : '',
      whatsappIntl: wa && wa.valid ? wa.intl : ''
    };
    var hasContact = !!(contact.name || contact.phone || contact.whatsapp);

    var sum = {
      record: rec,
      headline: P.headline(rec),
      location: P.locationParts(rec),
      landmark: rec.landmark ? 'Near ' + rec.landmark.replace(/^near\s+/i, '') : '',
      highlight: rec.specialFeatures,
      facts: facts,
      features: rec.features,
      description: rec.description,
      price: price,
      contact: hasContact ? contact : null
    };
    sum.isEmpty = !sum.headline && !sum.location.length && !sum.landmark && !sum.highlight && !facts.length &&
      !rec.features.length && !sum.description && !price && !sum.contact;
    return sum;
  };

  /* ---------------- Plain-text listing (WhatsApp / Facebook caption) ---------------- */
  P.toText = function (rawIn) {
    var s = P.summary(rawIn);
    var L = [];
    var pu = P.purposeInfo(s.record.purpose);
    if (pu) { L.push(pu.label.toUpperCase()); }
    if (s.headline) { L.push(s.headline.replace(/ for (rent|sale)$/i, '')); }
    if (s.location.length) { L.push(s.location.join(', ')); }
    if (s.landmark) { L.push(s.landmark); }
    if (s.highlight) { L.push('', s.highlight); }
    if (s.facts.length) { L.push(''); s.facts.forEach(function (f) { L.push(f.label + ': ' + f.value); }); }
    if (s.features.length) { L.push('', 'Features: ' + s.features.join(', ')); }
    if (s.description) { L.push('', s.description); }
    if (s.price) {
      L.push('', s.price.label + ': ' + s.price.text + (s.price.suffix ? ' ' + s.price.suffix : '') +
        (s.price.words ? ' (' + s.price.words + ')' : '') + (s.price.note ? ' - ' + s.price.note : ''));
    }
    if (s.contact) {
      L.push('');
      if (s.contact.name) { L.push('Contact: ' + s.contact.name); }
      if (s.contact.phone) { L.push('Phone: ' + s.contact.phone); }
      if (s.contact.whatsapp) { L.push('WhatsApp: ' + s.contact.whatsapp); }
    }
    return L.join('\n').replace(/^\n+/, '').trim();
  };

  DHA.property = P;
  if (typeof module !== 'undefined' && module.exports) { module.exports = P; }
})(typeof window !== 'undefined' ? window : globalThis);
