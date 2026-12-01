/* ==========================================================================
   DHA Estate Studio - layout-engine.js
   The Intelligent Layout Engine (Stage 8).

   Local, plain JavaScript rules. No AI model, no API, no network.
   Given what the dealer entered it works out
     1. what kind of property this is and how upmarket it is (classify),
     2. which of the twelve styles suits it best, with reasons (rank),
     3. which attached photo should lead, with reasons (photoPlan),
     4. what that style does with image, type, price, location, map, contact
        and colour (TRAITS, so the person can see why a style was chosen).

   Every rule is a readable number in RULES below. They are sensible starting
   points for a Lahore dealer, NOT market data: change them in one place.
   The engine only recommends. It never edits a saved property.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var L = {};

  /* ---------------- Rules (adjustable) ---------------- */
  L.RULES = {
    /* "premium" thresholds, Rs. */
    house: { sale: 100000000, rent: 400000, plotSqft: 5445, coveredSqft: 4000 },
    apartment: { sale: 60000000, rent: 250000, coveredSqft: 2200 },
    commercial: { sale: 150000000, rent: 600000 },
    premiumWords: /pool|basement|home theat|cinema|lift|elevator|gym|smart home|lounge|terrace|penthouse|servant|jacuzzi|sauna|lawn/i,
    unitSqft: { sqft: 1, marla: 272.25, kanal: 5445 },
    /* scoring weights */
    w: { family: 40, familyMiss: -30, tone: 26, mapReal: 26, mapSketch: -16, photoMissing: -9, photoNone: -26, photoCollageBonus: 4,
         sparse: 8, dense: 6, noPrice: -9, userDefault: 12, phaseKnown: 5, purposeRent: 6 },
    photoWeights: { category: 40, quality: 18, favorite: 6, landscape: 10 }
  };

  /* What each style does. Descriptive text shown to the person, plus the numbers the rules use.
     photos = how many photos the composition can show (more than the ideal are ignored);
     need   = 0 works fine with only placeholder art, 1 moderate, 2 depends on a real photograph. */
  L.TRAITS = {
    'luxury-gold': { tone: 'luxury', photos: 1, need: 1, dense: 0, priceFocus: 1, group: 'classic',
      image: 'One tall arch-framed hero photograph', typography: 'Playfair Display serif, centred', price: 'Dark plaque with gold figures, below the details',
      location: 'Capitals line under the title', map: 'Not used', contact: 'Centred at the foot', colours: 'Ivory, gold and charcoal' },
    'black-gold': { tone: 'luxury', photos: 1, need: 2, dense: 0, priceFocus: 3, group: 'bold',
      image: 'Full-bleed photograph fading to black', typography: 'Bold serif headline, gold sans labels', price: 'Large gold ribbon over the photo',
      location: 'Beneath the headline', map: 'Not used', contact: 'Bottom bar', colours: 'Black and metallic gold' },
    'white-blue': { tone: 'modern', photos: 1, need: 1, dense: 1, priceFocus: 2, group: 'clean',
      image: 'Rounded photo in a blue panel', typography: 'Clean sans, strong blue headline', price: 'Solid blue price bar',
      location: 'Under the title', map: 'Not used', contact: 'Foot of the card', colours: 'White, royal blue and navy' },
    'corporate': { tone: 'corporate', photos: 3, need: 1, dense: 2, priceFocus: 2, group: 'grid',
      image: 'Photo grid of up to three images', typography: 'Sans serif, table-like facts', price: 'Navy price strip',
      location: 'Header line', map: 'Not used', contact: 'Navy footer', colours: 'White, navy and orange accent' },
    'minimal-luxury': { tone: 'minimal', photos: 1, need: 1, dense: 0, priceFocus: 1, group: 'quiet',
      image: 'One photograph with generous white space', typography: 'Light serif, wide letter-spacing', price: 'Thin-ruled line, no panel',
      location: 'Small caps under the title', map: 'Not used', contact: 'Quiet line at the bottom', colours: 'Off-white, charcoal and one gold line' },
    'premium-apartment': { tone: 'lifestyle', photos: 3, need: 1, dense: 1, priceFocus: 2, group: 'collage',
      image: 'Up to three interior photos in a collage', typography: 'Sans headline, rounded facts', price: 'Floating card over the collage',
      location: 'Chip under the title', map: 'Not used', contact: 'Inside the floating card', colours: 'Teal, cream and warm grey' },
    'modern-house': { tone: 'family', photos: 1, need: 1, dense: 1, priceFocus: 2, group: 'clean',
      image: 'Large rounded exterior photograph', typography: 'Friendly rounded sans', price: 'Overhanging price tag',
      location: 'Pin row under the title', map: 'Not used', contact: 'Foot of the page', colours: 'Warm white, forest green and amber' },
    'commercial': { tone: 'business', photos: 1, need: 1, dense: 2, priceFocus: 2, group: 'grid',
      image: 'Wide photograph with an angled cut', typography: 'Condensed bold sans, KPI cards', price: 'Amber panel',
      location: 'Header', map: 'Not used', contact: 'Dark footer', colours: 'Charcoal and amber' },
    'plot': { tone: 'location', photos: 1, need: 0, dense: 1, priceFocus: 3, group: 'map',
      image: 'The map is the hero; a small photo inset appears on the story size only', typography: 'Giant plot size in Montserrat', price: 'Lime panel under the map',
      location: 'Headline block with phase and block', map: 'Large paper-framed block map (sketch if none saved)', contact: 'Under the price', colours: 'DHA green and lime' },
    'glass': { tone: 'modern', photos: 1, need: 2, dense: 1, priceFocus: 2, group: 'photo',
      image: 'Full-bleed photograph', typography: 'Montserrat in frosted panels', price: 'Frosted info panel',
      location: 'Frosted title panel', map: 'Not used', contact: 'Frosted info panel', colours: 'Photograph tones with navy glass' },
    'dark-elegant': { tone: 'luxury', photos: 1, need: 1, dense: 0, priceFocus: 2, group: 'classic',
      image: 'Glowing arch window photograph', typography: 'Cormorant Garamond, champagne lettering', price: 'Between gold rules',
      location: 'Capitals under the title', map: 'Not used', contact: 'Centred at the foot', colours: 'Midnight blue and champagne' },
    'dha-brand': { tone: 'location', photos: 1, need: 1, dense: 1, priceFocus: 3, group: 'brand',
      image: 'Framed photograph with a gold border', typography: 'Giant DHA wordmark text, Montserrat', price: 'Gold ribbon overlapping the photo',
      location: 'Phase and block as the headline', map: 'Not used', contact: 'Under the facts', colours: 'DHA green and gold' }
  };

  /* ---------------- Helpers ---------------- */
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function sqft(value, unit) { var f = L.RULES.unitSqft[unit]; return num(value) * (f || 1); }

  /* ====================================================================
     1. classify
     ==================================================================== */
  /* content = DHA.adContent.build(raw); raw = the property form data.
     Returns { family, tier: 'premium'|'standard', tone, signals[], density, hasLocation } */
  L.classify = function (content, raw) {
    raw = raw || {};
    var c = content, R = L.RULES, fam = c.family, signals = [], pts = 0;
    var amount = c.price && c.price.amount ? c.price.amount : 0, rent = c.purpose === 'rent';
    var feat = (c.features || []).concat([raw.features || '', raw.specialFeatures || '']).join(' ');
    var plotSq = sqft(raw.plotArea, raw.plotUnit), covSq = sqft(raw.coveredArea, raw.coveredUnit);
    var hits = (feat.match(new RegExp(R.premiumWords.source, 'gi')) || []).length;

    if (fam === 'house') {
      if (amount && amount >= R.house[rent ? 'rent' : 'sale']) { pts += 2; signals.push('The price is in the premium range for a house'); }
      if (plotSq >= R.house.plotSqft) { pts += 2; signals.push('Plot of one kanal or more'); }
      if (covSq >= R.house.coveredSqft) { pts += 1; signals.push('Large covered area'); }
    } else if (fam === 'apartment') {
      if (amount && amount >= R.apartment[rent ? 'rent' : 'sale']) { pts += 2; signals.push('The price is in the premium range for an apartment'); }
      if (covSq >= R.apartment.coveredSqft) { pts += 1; signals.push('Large apartment'); }
      if (/^furnished$/i.test(raw.furnishing || '')) { signals.push('Furnished'); }
    } else if (fam === 'commercial') {
      if (amount && amount >= R.commercial[rent ? 'rent' : 'sale']) { pts += 1; signals.push('High-value commercial property'); }
    } else if (fam === 'plot') {
      if (plotSq >= R.house.plotSqft) { pts += 1; signals.push('Plot of one kanal or more'); }
    }
    if (hits >= 2) { pts += 2; signals.push('Several premium features listed (' + hits + ')'); } else if (hits === 1) { pts += 1; signals.push('A premium feature is listed'); }

    var tier = pts >= 3 ? 'premium' : 'standard';
    var filled = (c.specs || []).length + (c.features || []).length + (c.description ? 1 : 0) + (c.landmark ? 1 : 0) + (c.price ? 1 : 0) + (c.contact ? 1 : 0);
    var density = filled <= 3 ? 'sparse' : filled >= 10 ? 'dense' : 'normal';
    var tone = fam === 'plot' ? 'location' : fam === 'commercial' ? 'business' : tier === 'premium' ? 'luxury' : fam === 'apartment' ? 'lifestyle' : 'family';
    return { family: fam, tier: tier, tone: tone, signals: signals, density: density, filled: filled, hasLocation: !!(c.phaseLabel || c.blockLabel), points: pts };
  };

  /* ====================================================================
     2. rank
     ==================================================================== */
  /* styles = DHA.templates.STYLES (or any list with id, num, suits)
     ctx = { photos: n photos that will be drawn, map: bool, defaultId?: string } */
  L.rank = function (content, raw, styles, ctx) {
    ctx = ctx || {};
    var W = L.RULES.w, cls = L.classify(content, raw), c = content, photos = ctx.photos || 0;
    var rows = styles.map(function (s) {
      var t = L.TRAITS[s.id] || { tone: '', photos: 1, need: 1, dense: 1, priceFocus: 1 };
      var score = 50, why = [], warn = [];
      if (s.suits.families.indexOf(cls.family) > -1) { score += W.family; why.push('Designed for ' + c.typeLabel.toLowerCase() + (/s$/i.test(c.typeLabel) ? '' : 's')); }
      else { score += W.familyMiss; warn.push('Not usually used for this kind of property'); }

      /* tone: how well the style's mood matches the property */
      var match = t.tone === cls.tone ? 1 : (cls.tone === 'luxury' && t.tone === 'minimal') || (cls.tone === 'family' && t.tone === 'modern') || (cls.tone === 'lifestyle' && t.tone === 'modern') || (cls.tone === 'business' && t.tone === 'corporate') ? 0.6 : 0;
      if (match) { score += W.tone * match; why.push(match === 1 ? 'Its mood suits a ' + (cls.tone === 'luxury' ? 'premium property' : cls.tone === 'location' ? 'location-led advertisement' : cls.tone === 'business' ? 'business property' : cls.tone + ' property') : 'A related mood'); }
      if (cls.tier === 'premium' && ['luxury'].indexOf(t.tone) < 0 && t.tone !== 'minimal') { score -= 8; }
      if (cls.tier !== 'premium' && t.tone === 'luxury') { score -= 6; }

      /* photographs */
      if (t.need > 0) {
        if (photos === 0) { score += W.photoNone * (t.need / 2); warn.push('Depends on a real photograph and none is attached'); }
        else if (photos < t.photos && t.photos > 1) { score += W.photoMissing * (t.photos - photos); warn.push('Looks best with ' + t.photos + ' photos (' + photos + ' attached)'); }
      }
      if (photos >= 3 && t.photos >= 3) { score += W.photoCollageBonus; why.push('Shows all ' + Math.min(3, photos) + ' of your photos'); }
      if (photos >= 1 && photos < 3 && t.photos === 1 && t.need === 2) { why.push('Gives one good photograph the whole page'); score += 3; }

      /* map */
      if (cls.family === 'plot' && s.id === 'plot') {
        if (ctx.map) { score += W.mapReal; why.push('Uses your saved block map'); }
        else { score += W.mapSketch; warn.push('No block map saved, so a sketch is shown'); }
      }
      /* how much there is to say */
      if (cls.density === 'sparse' && (t.group === 'quiet' || t.group === 'classic' || t.group === 'photo')) { score += W.sparse; why.push('Works well when there is little text'); }
      if (cls.density === 'sparse' && t.dense === 2) { score -= W.sparse; warn.push('Built for lots of facts'); }
      if (cls.density === 'dense' && t.dense >= 1) { score += W.dense * (t.dense / 2); if (t.dense === 2) { why.push('Has room for many facts'); } }
      if (cls.density === 'dense' && t.dense === 0) { score -= W.dense; warn.push('Little room for many facts'); }
      /* missing price */
      if (!c.price && t.priceFocus >= 3) { score += W.noPrice; warn.push('Built around the price, which is empty'); }
      /* DHA address */
      if (cls.hasLocation && s.id === 'dha-brand') { score += W.phaseKnown; why.push('Puts the phase and block in the headline'); }
      /* rent / furnished apartments */
      if (c.purpose === 'rent' && s.id === 'premium-apartment') { score += W.purposeRent; why.push('Foregrounds the rent'); }
      if (cls.family === 'apartment' && s.id === 'premium-apartment') { why.push('Interior-led collage'); }
      /* the dealer's own favourite */
      if (ctx.defaultId && ctx.defaultId === s.id) { score += W.userDefault; why.push('Your default style'); }

      return { id: s.id, num: s.num, score: Math.round(score * 10) / 10, why: why, warn: warn, tone: t.tone, group: t.group };
    });
    rows.sort(function (a, b) { return b.score - a.score || a.num - b.num; });
    var top = rows[0].score, bottom = rows[rows.length - 1].score, span = Math.max(1, top - bottom);
    rows.forEach(function (r, i) { r.rank = i + 1; r.match = Math.round(35 + 65 * (r.score - bottom) / span); });
    return rows;
  };

  /* ====================================================================
     3. photoPlan
     ==================================================================== */
  var CAT_PRIORITY = {
    house: ['exterior', 'garden', 'living', 'kitchen', 'bedroom', 'bathroom', 'other'],
    apartment: ['living', 'bedroom', 'kitchen', 'bathroom', 'exterior', 'garden', 'other'],
    commercial: ['exterior', 'other', 'living', 'plot'],
    plot: ['plot', 'exterior', 'garden', 'other']
  };
  /* records = [{id, category, width, height, favorite, kind, name}] in the dealer's own order.
     Returns { order: [ids], changed, cover, reasons[], scores{} }.
     Floor plans never lead (they are not photographs). Without any category the dealer's order is kept. */
  L.photoPlan = function (family, records) {
    var W = L.RULES.photoWeights, pri = CAT_PRIORITY[family] || CAT_PRIORITY.house, ids = records.map(function (r) { return r.id; });
    if (records.length < 2) { return { order: ids, changed: false, cover: ids[0] || null, reasons: records.length ? [] : ['No photos attached'], scores: {} }; }
    var anyCat = records.some(function (r) { return r.category && r.category !== 'plan'; });
    var scores = {}, why = {};
    records.forEach(function (r, i) {
      var s = 0, w = [];
      var ci = pri.indexOf(r.category || 'other');
      if (r.category === 'plan') { s -= 60; w.push('floor plan'); }
      else if (ci > -1 && r.category) { s += W.category * (1 - ci / pri.length); w.push(r.category); }
      var px = Math.min(num(r.width), num(r.height) * 4) || 0, longSide = Math.max(num(r.width), num(r.height));
      var q = longSide >= 1600 ? 1 : longSide >= 1000 ? 0.6 : longSide >= 600 ? 0.25 : 0; s += W.quality * q; if (q === 0 && longSide) { w.push('low resolution'); }
      if (r.favorite) { s += W.favorite; w.push('favourite'); }
      var ar = num(r.width) && num(r.height) ? num(r.width) / num(r.height) : 1.3;
      if (ar >= 1.15 && ar <= 2.0) { s += W.landscape; } else if (ar > 2.4 || ar < 0.6) { s -= W.landscape; w.push('extreme shape'); }
      s -= i * 0.01; /* the dealer's order breaks ties */
      scores[r.id] = Math.round(s * 10) / 10; why[r.id] = w;
    });
    var order = ids.slice().sort(function (a, b) { return scores[b] - scores[a]; });
    var changed = order[0] !== ids[0];
    /* never reshuffle on weak evidence: the dealer's first photo stays unless another clearly leads */
    var gap = scores[order[0]] - scores[ids[0]];
    if (changed && gap < 8) { order = ids.slice(); changed = false; }
    else if (changed) { order = [order[0]].concat(ids.filter(function (i) { return i !== order[0]; })); }
    var reasons = [];
    if (changed) {
      var rr = records.filter(function (r) { return r.id === order[0]; })[0];
      reasons.push('Cover changed to ' + (rr.name ? '"' + rr.name + '"' : 'another photo') + (why[order[0]].length ? ' (' + why[order[0]].join(', ') + ')' : '') + (anyCat ? ' because it fits ' + (family === 'apartment' ? 'an apartment advertisement' : family === 'house' ? 'a house advertisement' : 'this advertisement') + ' best' : ' because it is the sharpest and best shaped'));
    } else { reasons.push('Your first photo already makes the best cover'); }
    return { order: order, changed: changed, cover: order[0], reasons: reasons, scores: scores };
  };

  /* ====================================================================
     4. plan: everything in one object
     ==================================================================== */
  L.plan = function (content, raw, styles, ctx) {
    ctx = ctx || {};
    var cls = L.classify(content, raw), ranked = L.rank(content, raw, styles, ctx), best = ranked[0];
    var byTone = {};
    ranked.forEach(function (r) { var g = r.tone; if (!byTone[g]) { byTone[g] = r.id; } });
    /* three clearly different compositions for Stage 9: best of each of the first three distinct groups */
    var picks = [], seen = {};
    ranked.forEach(function (r) { if (picks.length < 3 && !seen[r.group]) { seen[r.group] = 1; picks.push(r.id); } });
    var notes = [];
    notes.push('Classified as ' + (cls.tier === 'premium' ? 'a premium ' : 'a ') + (content.typeLabel || cls.family).toLowerCase() + ' ' + (content.purpose === 'rent' ? 'for rent' : content.purpose === 'sale' ? 'for sale' : '') + '.');
    cls.signals.forEach(function (s) { notes.push(s + '.'); });
    if (cls.density === 'sparse') { notes.push('There is little text, so airy layouts rank higher.'); }
    if (cls.density === 'dense') { notes.push('There is a lot to say, so layouts with room for facts rank higher.'); }
    return { classification: cls, ranked: ranked, best: best.id, traits: L.TRAITS[best.id] || null, byTone: byTone, picks: picks, notes: notes };
  };

  /* ====================================================================
     5. Browser helper: classify + photo plan + ranking for a saved property or draft
     ==================================================================== */
  L.analyse = function (raw, opts) {
    opts = opts || {};
    var content = DHA.adContent.build(raw), ids = DHA.imagesCore.parsePhotoIds(raw.photos);
    var get = opts.getRecord || function (id) { return DHA.images.get(id); };
    return Promise.all(ids.map(function (id) { return Promise.resolve(get(id)).catch(function () { return null; }); })).then(function (recs) {
      recs = recs.filter(Boolean);
      var pp = L.photoPlan(content.family, recs.map(function (r) { return { id: r.id, category: r.category || '', width: r.width, height: r.height, favorite: !!r.favorite, kind: r.kind, name: r.name }; }));
      var map = !!opts.map;
      var plan = L.plan(content, raw, DHA.templates.STYLES, { photos: opts.photos != null ? opts.photos : recs.length, map: map, defaultId: opts.defaultId || '' });
      plan.photos = pp; plan.content = content;
      return plan;
    });
  };


  /* ====================================================================
     6. Variations (Stage 9)
     Three different characters. Each draws from its own pool of styles, and the
     pools hold genuinely different compositions (not recoloured copies).
     ==================================================================== */
  L.VARIATIONS = [
    { slot: 'A', name: 'Premium Luxury', pool: ['luxury-gold', 'black-gold', 'dark-elegant', 'dha-brand'],
      blurb: 'Rich, formal and ornamental: gold, serif lettering and a framed hero photograph.' },
    { slot: 'B', name: 'Modern Professional', pool: ['corporate', 'white-blue', 'premium-apartment', 'commercial', 'plot', 'modern-house'],
      blurb: 'Clear, structured and business-like: panels, facts in a grid and a strong price bar.' },
    { slot: 'C', name: 'Minimal Elegant', pool: ['minimal-luxury', 'glass', 'modern-house', 'white-blue'],
      blurb: 'Airy and quiet: generous space, light type and one idea at a time.' }
  ];

  /* The pool for a slot, best match first, using a ranking from L.rank / L.plan. */
  L.slotPool = function (plan, slot) {
    var v = L.VARIATIONS.filter(function (x) { return x.slot === slot; })[0]; if (!v) { return []; }
    var by = {}; plan.ranked.forEach(function (r) { by[r.id] = r; });
    /* The pool is listed in order of how typical each style is for the slot. That order counts as a small
       bonus, so on a near-tie the most typical style wins (minimal-luxury before white-blue for Minimal Elegant). */
    var n = v.pool.length, aff = {}; v.pool.forEach(function (id, i) { aff[id] = (n - i) * 1.5; });
    return v.pool.filter(function (id) { return by[id]; }).map(function (id) { return by[id]; })
      .sort(function (a, b) { return (b.score + aff[b.id]) - (a.score + aff[a.id]) || a.num - b.num; });
  };

  /* Two designs closer than this (see layoutDistance) count as "the same skeleton in other colours".
     The scale is the mean difference in position and size of the photo, title, price and map. */
  L.RULES.minDistance = 0.15;

  function fits(r) { return !r.warn.some(function (w) { return /Not usually used/.test(w); }); }

  /* The first picks: one style per slot, never the same style twice, and (when `distance` is given)
     never two that share a skeleton. A and C are chosen first because they have the most
     particular character; B then takes the best Modern Professional style that differs from both.
     distance(styleIdA, styleIdB) -> number, supplied by the page, which can draw the designs.
     A style that does not suit the property type is only chosen if nothing in the pool does. */
  L.variations = function (plan, opts) {
    opts = opts || {};
    var dist = opts.distance, MIN = L.RULES.minDistance, chosen = {};
    /* The slot whose best style matches this property most strongly chooses first (ties: A, C, B),
       so a strong specialist match (a plot with a saved map -> the Plot design) is not pushed aside. */
    var top = {}; ['A', 'B', 'C'].forEach(function (slot) { var pl = L.slotPool(plan, slot), gd = pl.filter(fits); top[slot] = (gd.length ? gd : pl)[0].score; });
    var order = ['A', 'C', 'B'].sort(function (x, y) { return top[y] - top[x]; });
    order.forEach(function (slot) {
      var pool = L.slotPool(plan, slot), good = pool.filter(fits), base = (good.length ? good : pool).filter(function (r) {
        return Object.keys(chosen).every(function (k) { return chosen[k].id !== r.id; });
      });
      if (!base.length) { base = pool; }
      var pick = base[0];
      if (dist) {
        var others = Object.keys(chosen).map(function (k) { return chosen[k].id; });
        var mind = function (r) { return others.length ? Math.min.apply(null, others.map(function (o) { return dist(r.id, o); })) : 99; };
        var ok = base.filter(function (r) { return mind(r) >= MIN; });
        pick = ok.length ? ok[0] : base.slice().sort(function (x, y) { return mind(y) - mind(x); })[0];
      }
      chosen[slot] = pick;
    });
    return L.VARIATIONS.map(function (v) {
      var r = chosen[v.slot];
      return { slot: v.slot, name: v.name, blurb: v.blurb, styleId: r.id, match: r.match, why: r.why, warn: r.warn };
    });
  };

  /* "Regenerate" for one slot: the next style in that slot's pool that is not already on screen
     (and, with `distance`, not a recolour of one that is). `current` = the slot's present style,
     `shown` = every style now visible. If nothing else qualifies the same style comes back
     (the caller then rotates the cover photo). */
  L.nextInSlot = function (plan, slot, current, shown, opts) {
    opts = opts || {};
    var pool = L.slotPool(plan, slot), good = pool.filter(fits), list = good.length > 1 ? good : pool;
    var ids = list.map(function (r) { return r.id; }), i = ids.indexOf(current), others = (shown || []).filter(function (x) { return x !== current; });
    var free = [];
    for (var k = 1; k < ids.length; k++) { var cand = ids[(i + k + ids.length) % ids.length]; if ((shown || []).indexOf(cand) < 0) { free.push(cand); } }
    if (!free.length) { return current; }
    if (opts.distance) {
      var far = free.filter(function (c) { return others.every(function (o) { return opts.distance(c, o) >= L.RULES.minDistance; }); });
      if (far.length) { return far[0]; }
    }
    return free[0];
  };

  /* Rotate a photo order so another photo leads (used by Regenerate when only one style is possible). */
  L.rotateCover = function (order, steps) {
    var n = order.length; if (n < 2 || !steps) { return order.slice(); }
    var k = ((steps % n) + n) % n; return order.slice(k).concat(order.slice(0, k));
  };

  /* A small structural fingerprint of a drawn scene: where the main parts sit, as fractions of the page.
     Two designs that differ only in colour have identical fingerprints. */
  L.fingerprint = function (scene) {
    var roles = ['photo', 'title', 'price', 'price-panel', 'contact', 'map'], out = {};
    scene.elements.forEach(function (e) {
      var r = e.role; if (!r || roles.indexOf(r) < 0 || out[r]) { return; }
      var box = e.lay ? { x: e.lay.x, y: e.lay.y, w: e.lay.w, h: e.lay.h } : { x: e.x, y: e.y, w: e.w, h: e.h };
      if (!isFinite(box.x) || !isFinite(box.w)) { return; }
      out[r] = [ (box.x + box.w / 2) / scene.w, (box.y + box.h / 2) / scene.h, box.w / scene.w, box.h / scene.h ];
    });
    return out;
  };
  /* 0 = identical layout, larger = more different. Mean distance over the parts both designs have. */
  L.layoutDistance = function (a, b) {
    var keys = Object.keys(a).filter(function (k) { return b[k]; }), sum = 0;
    if (!keys.length) { return 0; }
    keys.forEach(function (k) { var p = a[k], q = b[k]; sum += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + 0.5 * Math.abs(p[2] - q[2]) + 0.5 * Math.abs(p[3] - q[3]); });
    return sum / keys.length;
  };

  DHA.layout = L;
  if (typeof module !== 'undefined' && module.exports) { module.exports = L; }
})(typeof window !== 'undefined' ? window : globalThis);
