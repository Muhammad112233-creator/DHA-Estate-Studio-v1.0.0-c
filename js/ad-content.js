/* ==========================================================================
   DHA Estate Studio - ad-content.js
   Turns a property record into the exact words and numbers an advertisement
   may show (Stage 7). Pure data, no drawing, no storage.

   - Only fields the user filled in appear. Nothing is invented.
   - Private notes never appear (property.js already leaves them out).
   - Facts are ordered by what matters for that kind of property.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var P = function () { return DHA.property; };
  var out = {};

  /* Which facts to show first, per kind of property. */
  var ORDER = {
    house: ['plotArea', 'bedrooms', 'bathrooms', 'coveredArea', 'kitchen', 'parking', 'drawingRoom', 'diningRoom', 'servantQuarter', 'floors'],
    apartment: ['bedrooms', 'bathrooms', 'coveredArea', 'furnishing', 'floors', 'parking', 'kitchen', 'drawingRoom', 'diningRoom'],
    plot: ['plotArea', 'dimensions'],
    commercial: ['coveredArea', 'plotArea', 'floors', 'parking', 'bathrooms', 'dimensions']
  };
  var SHORT = {
    plotArea: 'Plot', coveredArea: 'Covered', dimensions: 'Size', bedrooms: 'Beds', bathrooms: 'Baths', drawingRoom: 'Drawing',
    diningRoom: 'Dining', kitchen: 'Kitchen', servantQuarter: 'Servant', parking: 'Parking', floors: 'Floors', furnishing: 'Furnishing'
  };

  var ONE = { bedrooms: 'Bed', bathrooms: 'Bath', floors: 'Floor' };
  function singular(k, v) { return ONE[k] && String(v).trim() === '1' ? ONE[k] : (SHORT[k] || k); }

  function family(typeId) {
    var t = P().typeInfo(typeId); if (!t) { return ''; }
    if (t.id === 'commercial-plot') { return 'plot'; }
    return t.kind === 'unit' || t.kind === 'building' ? 'commercial' : t.kind === 'other' ? 'house' : t.kind;
  }
  function clip(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (s.length <= n) { return s; }
    var cut = s.slice(0, n).replace(/\s+\S*$/, '');
    return (cut || s.slice(0, n)).replace(/[\s,.;:]+$/, '') + '…';
  }

  /* raw: a property record (as saved or as in the form). brand: an optional brand snapshot (Stage 13) whose dealer
     name and numbers are used for any contact field the property leaves empty. Returns the content object. */
  out.build = function (raw, brand) {
    var S = P().summary(raw), r = S.record;
    var fam = family(r.type), t = P().typeInfo(r.type);
    var pu = P().purposeInfo(r.purpose);
    var c = {
      family: fam,
      kind: t ? t.kind : '',
      commercialPlot: r.type === 'commercial-plot',
      purpose: r.purpose || '',
      purposeLabel: pu ? pu.label.toUpperCase() : '',
      typeLabel: t ? t.label : '',
      title: S.headline ? S.headline.replace(/\s+for (rent|sale)$/i, '') : '',
      phaseLabel: r.phase === 'other' ? (r.phaseOther || '') : r.phase ? 'Phase ' + r.phase : '',
      blockLabel: '',
      location: S.location.slice(),
      landmark: S.landmark,
      price: S.price ? { text: S.price.text, words: S.price.words, label: S.price.label, suffix: S.price.suffix, note: S.price.note, amount: S.price.amount } : null,
      highlight: clip(S.highlight, 120),
      description: clip(S.description, 260),
      features: (S.features || []).slice(0, 8),
      contact: DHA.brandCore ? DHA.brandCore.contactFor(S.contact, brand) : (S.contact ? { name: S.contact.name || '', phone: S.contact.phone || '', whatsapp: S.contact.whatsapp || '' } : null),
      photoIds: root.DHA && DHA.imagesCore ? DHA.imagesCore.parsePhotoIds(raw && raw.photos) : [],
      phase: r.phase || '', block: r.block || '',
      isEmpty: S.isEmpty
    };
    var m = S.location.filter(function (p) { return /^Block /i.test(p); })[0];
    c.blockLabel = m || '';
    c.cityLine = 'DHA Lahore';
    c.locationLine = S.location.length ? S.location.join(', ') : '';
    c.locationShort = [c.phaseLabel ? 'DHA ' + c.phaseLabel : '', c.blockLabel].filter(Boolean).join(', ');

    var byKey = {}; S.facts.forEach(function (f) { byKey[f.key] = f; });
    var order = ORDER[fam] || ORDER.house, specs = [];
    order.forEach(function (k) { if (byKey[k]) { specs.push({ key: k, value: byKey[k].value, label: singular(k, byKey[k].value), full: byKey[k].label }); } });
    S.facts.forEach(function (f) { if (order.indexOf(f.key) < 0) { specs.push({ key: f.key, value: f.value, label: SHORT[f.key] || f.label, full: f.label }); } });
    c.specs = specs;
    c.hasSpecs = specs.length > 0;
    c.score = [c.title, c.locationLine, c.price, c.specs.length, c.contact, c.photoIds.length, c.features.length, c.description].filter(Boolean).length;
    return c;
  };

  /* Clearly labelled sample properties for template previews. They are never saved. */
  out.SAMPLES = [
    { id: 'house', label: 'Sample house for sale', raw: {
      purpose: 'sale', type: 'house', phase: '6', block: 'B', street: '14', houseNo: '212', plotArea: '1', plotUnit: 'kanal', coveredArea: '4500', coveredUnit: 'sqft',
      bedrooms: '5', bathrooms: '6', kitchen: '2', drawingRoom: '2', diningRoom: '1', servantQuarter: '1', parking: '4', floors: '2',
      features: 'Gas, Electricity, Swimming pool, Lawn, Basement, Home theatre', price: '125000000', negotiable: 'negotiable',
      specialFeatures: 'Architect-designed corner house with a basement and lawn.', description: 'Bright, well-planned family home in a quiet street. Imported fittings throughout.',
      dealerName: 'Sample Estate', phone: '03001234567', waSame: true } },
    { id: 'apartment', label: 'Sample furnished apartment for rent', raw: {
      purpose: 'rent', type: 'apartment', phase: '5', block: 'C', coveredArea: '1250', coveredUnit: 'sqft', bedrooms: '2', bathrooms: '2', kitchen: '1', parking: '1', floors: '6',
      furnishing: 'furnished', features: 'Lift, Security, Generator backup, Gym', rent: '185000', negotiable: 'slightly',
      specialFeatures: 'Fully furnished, ready to move in.', dealerName: 'Sample Estate', phone: '03001234567', waSame: true } },
    { id: 'plot', label: 'Sample residential plot for sale', raw: {
      purpose: 'sale', type: 'residential-plot', phase: '7', block: 'Y', plotArea: '10', plotUnit: 'marla', dimensions: '35 x 65', features: 'Corner, Park facing, Possession',
      price: '38500000', negotiable: 'negotiable', specialFeatures: 'Possession plot, balloted and developed.', dealerName: 'Sample Estate', phone: '03001234567', waSame: true } },
    { id: 'commercial', label: 'Sample shop for rent', raw: {
      purpose: 'rent', type: 'shop', phase: '6', block: 'CCA', coveredArea: '800', coveredUnit: 'sqft', floors: '0', bathrooms: '1', parking: '3',
      features: 'Main road, Ground floor, Parking', rent: '450000', negotiable: 'negotiable', specialFeatures: 'Prime main-boulevard frontage.',
      dealerName: 'Sample Estate', phone: '03001234567', waSame: true } }
  ];

  DHA.adContent = out;
  if (typeof module !== 'undefined' && module.exports) { module.exports = out; }
})(typeof window !== 'undefined' ? window : globalThis);
