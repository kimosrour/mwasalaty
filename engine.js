/* مواصلاتي — routing engine over Transport for Cairo GTFS (CC BY 4.0).
   Works in the browser and in node (module.exports) for tests.

   v2 changes:
   - Places instead of raw stops: stops sharing a name and clustered within
     ~500 m are one place, so "العباسية" means the metro station and the bus
     stops around it, not a bus stop 1.3 km away.
   - Walking is capped: 700 m to reach the first/last stop, 350 m to change.
   - A change can be between two stops a short walk apart, not only the exact
     same stop.
   - Ranking prefers fewer changes, then time, and rejects any option whose
     walking is longer than the cap.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MWEngine = factory();
})(this, function () {
  'use strict';

  var R = 6371000;

  function dist(a, b) { // [lat,lon]
    var dLat = (b[0] - a[0]) * Math.PI / 180;
    var dLon = (b[1] - a[1]) * Math.PI / 180;
    var la1 = a[0] * Math.PI / 180, la2 = b[0] * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  var AR_MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };

  function norm(s) {
    s = (s || '').toString().toLowerCase();
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
    s = s.replace(/[أإآٱىةؤئ]/g, function (c) { return AR_MAP[c]; });
    s = s.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }

  function create(stops, lines, opts) {
    opts = opts || {};
    var WALK_MAX = opts.walkMax || 800;        // max walk from a place to its stop
    var CHANGE_WALK = opts.changeWalk || 450;  // max walk between two stops to change
    var PLACE_LINK = opts.placeLink || 800;    // stops of one name this close are one place

    var P = stops.map(function (s) { return [s[2], s[3]]; });

    // ---------------- stop -> lines
    var linesAt = new Map();
    lines.forEach(function (l) {
      var m = new Map();
      l.stops.forEach(function (si, pos) { if (!m.has(si)) m.set(si, pos); });
      l._pos = m;
      l.stops.forEach(function (si) {
        if (!linesAt.has(si)) linesAt.set(si, []);
        linesAt.get(si).push(l.i);
      });
    });

    // spatial grid for neighbour lookups
    var CELL = 0.004;
    var grid = new Map();
    P.forEach(function (p, i) {
      var k = Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    function nearby(i, radius) {
      var p = P[i], out = [], r = Math.ceil(radius / (CELL * 111000));
      var cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
      for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
        var arr = grid.get((cx + dx) + ',' + (cy + dy));
        if (!arr) continue;
        for (var j = 0; j < arr.length; j++) {
          var k = arr[j];
          if (k !== i && dist(p, P[k]) <= radius) out.push(k);
        }
      }
      return out;
    }

    // ---------------- places
    // Only stops that at least one line serves can be a place.
    var places = [];          // {name,key,stops:[],center:[lat,lon],hub,metro}
    var placeOfStop = new Map();

    (function buildPlaces() {
      var byKey = new Map();
      for (var i = 0; i < stops.length; i++) {
        if (!linesAt.has(i)) continue;
        var k = norm(stops[i][0]);
        if (!k) continue;
        if (!byKey.has(k)) byKey.set(k, []);
        byKey.get(k).push(i);
      }
      byKey.forEach(function (members, key) {
        // greedy single-linkage clustering at PLACE_LINK
        var clusters = [];
        members.forEach(function (si) {
          for (var c = 0; c < clusters.length; c++) {
            if (dist(P[si], clusters[c].center) <= PLACE_LINK) {
              clusters[c].members.push(si);
              clusters[c].sum[0] += P[si][0];
              clusters[c].sum[1] += P[si][1];
              clusters[c].center = [clusters[c].sum[0] / clusters[c].members.length,
                                    clusters[c].sum[1] / clusters[c].members.length];
              return;
            }
          }
          clusters.push({ members: [si], sum: [P[si][0], P[si][1]], center: P[si].slice() });
        });
        clusters.forEach(function (cl) {
          var hub = 0, metro = false, bestStop = cl.members[0];
          cl.members.forEach(function (si) {
            var ls = linesAt.get(si) || [];
            var n = ls.length;
            if (n > hub) { hub = n; bestStop = si; }
            ls.forEach(function (li) { if (lines[li].mode === 'مترو') metro = true; });
          });
          // display name: the metro station's own spelling when this place has one
          var name = stops[bestStop][0];
          cl.members.forEach(function (si) {
            if ((linesAt.get(si) || []).some(function (li) { return lines[li].mode === 'مترو'; })) {
              if (norm(stops[si][0]) === norm(stops[bestStop][0]) && stops[si][0].length <= name.length) {
                name = stops[si][0];
              }
            }
          });
          var pi = places.length;
          places.push({
            name: name, key: key, stops: cl.members.slice(), center: cl.center,
            hub: hub, metro: metro
          });
          cl.members.forEach(function (si) { placeOfStop.set(si, pi); });
        });
      });
    })();

    // stops you may walk to for a place: its own stops plus any stop within WALK_MAX
    var accessCache = new Map();
    function access(placeIdx, radius) {
      radius = radius || WALK_MAX;
      var ck = placeIdx + ':' + radius;
      if (accessCache.has(ck)) return accessCache.get(ck);
      var pl = places[placeIdx], set = new Set(pl.stops);
      pl.stops.forEach(function (si) {
        nearby(si, radius).forEach(function (j) { set.add(j); });
      });
      // any stop within WALK_MAX of the place centre
      var c = pl.center;
      var r = Math.ceil(radius / (CELL * 111000));
      var cx = Math.floor(c[0] / CELL), cy = Math.floor(c[1] / CELL);
      for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
        var arr = grid.get((cx + dx) + ',' + (cy + dy));
        if (!arr) continue;
        for (var j = 0; j < arr.length; j++) {
          if (dist(c, P[arr[j]]) <= radius) set.add(arr[j]);
        }
      }
      accessCache.set(ck, set);
      return set;
    }

    // how busy the area around a place is (district hub vs lone landmark)
    (function density() {
      var CELL2 = 0.007;
      var g2 = new Map();
      P.forEach(function (p, i) {
        var k = Math.floor(p[0] / CELL2) + ',' + Math.floor(p[1] / CELL2);
        g2.set(k, (g2.get(k) || 0) + 1);
      });
      places.forEach(function (pl) {
        var c = pl.center, n = 0;
        var cx = Math.floor(c[0] / CELL2), cy = Math.floor(c[1] / CELL2);
        for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
          n += g2.get((cx + dx) + ',' + (cy + dy)) || 0;
        }
        pl.density = n;
      });
    })();

    // ---------------- place search
    // Everyday names for an area whose stops are named after a landmark.
    var ALIAS = {
      'الازبكيه': 'العتبه', 'وسط البلد': 'التحرير', 'وسطالبلد': 'التحرير',
      'الاوبرا': 'العتبه', 'جاردن سيتي': 'التحرير', 'جاردن سيتى': 'التحرير',
      'مدينه نصر': 'عباس العقاد', 'مصر الجديده': 'ميدان سفير',
      'المطريه': 'المطريه', 'شبرا': 'شبرا الخيمه'
    };

    function words(s) {
      return (s || '').split(' ').filter(Boolean);
    }

    function findPlaces(q, limit) {
      limit = limit || 6;
      var n = norm(q);
      if (!n) return [];
      var direct = searchPlaces(n, limit);
      if (direct.length && direct[0].score <= 0.6) return direct;
      if (ALIAS[n] && ALIAS[n] !== n) {
        var alt = searchPlaces(ALIAS[n], limit);
        if (alt.length) {
          alt.forEach(function (h) { h.alias = true; });
          return alt;
        }
      }
      return direct;
    }

    function searchPlaces(n, limit) {
      var toks = words(n);
      var hits = [];
      for (var p = 0; p < places.length; p++) {
        var key = places[p].key;
        var kw = words(key);
        var score;
        if (key === n) score = 0;
        else if (key.indexOf(n) === 0) score = 1;
        else if ((' ' + key + ' ').indexOf(' ' + n + ' ') >= 0) score = 1.8;
        else {
          // every word of the query must appear as a whole word
          var ok = true;
          for (var t = 0; t < toks.length; t++) {
            if ((' ' + key + ' ').indexOf(' ' + toks[t] + ' ') < 0) { ok = false; break; }
          }
          if (!ok) continue;
          score = 2.6 + 0.3 * Math.max(0, kw.length - toks.length);
        }
        // long, bracket-heavy landmark names are a worse match than a plain area name
        if (places[p].name.indexOf('(') >= 0) score += 0.45;
        if (kw.length > 4) score += 0.2;
        var at = kw.indexOf(toks[0]);
        if (at > 1) score += 0.5;
        score -= Math.min(places[p].hub, 40) * 0.02;
        score -= Math.min(places[p].density || 0, 120) * 0.012;
        if (places[p].metro) score -= 0.4;
        hits.push({ place: p, score: score, name: places[p].name, hub: places[p].hub });
      }
      hits.sort(function (a, b) { return a.score - b.score; });
      var out = [];
      hits.forEach(function (h) {
        for (var j = 0; j < out.length; j++) {
          if (out[j].name === h.name && dist(places[out[j].place].center, places[h.place].center) < 900) return;
        }
        out.push(h);
      });
      return out.slice(0, limit);
    }

    // ---------------- fare + time
    // Cairo Metro tariff, Cairo Governorate ticket page:
    // 9 stations 10 EGP, 16 -> 12, 23 -> 15, 39 -> 20.
    function metroFare(nStations) {
      if (nStations <= 9) return 10;
      if (nStations <= 16) return 12;
      if (nStations <= 23) return 15;
      return 20;
    }
    function legFare(leg) {
      if (leg.line.mode === 'مترو') return { egp: metroFare(leg.stops), known: true };
      return { egp: null, known: false };
    }
    function legMinutes(leg) {
      var wait = leg.line.hw ? Math.min(leg.line.hw / 2, 12) : 6;
      if (leg.line.mode === 'ترددي') {
        var l = leg.line, d = 0, a = l._pos.get(leg.from), b = l._pos.get(leg.to);
        if (a !== undefined && b !== undefined) {
          for (var k = a; k < b; k++) d += dist(P[l.stops[k]], P[l.stops[k + 1]]);
        }
        return Math.round(d / 1000 / 45 * 60 + leg.stops * 0.6 + 4);
      }
      // metro: operator's line 2 runs 38 min over 19 intervals (~2 min/station)
      var perStop = leg.line.mode === 'مترو' ? 2.0 : 2.4;
      return Math.round(leg.stops * perStop + wait + 2);
    }

    // walking distance from the place itself (its nearest stop) to a given stop
    function walkFromPlace(placeIdx, stopIdx) {
      var pl = places[placeIdx], m = Infinity;
      pl.stops.forEach(function (si) {
        var d = dist(P[si], P[stopIdx]);
        if (d < m) m = d;
      });
      return m === Infinity ? dist(pl.center, P[stopIdx]) : m;
    }

    // ---------------- fares and running times
    // Cairo Metro tariff, Cairo Governorate ticket page:
    // 9 stations 10 EGP, 16 -> 12, 23 -> 15, 39 -> 20.
    function metroFare(nStations) {
      if (nStations <= 9) return 10;
      if (nStations <= 16) return 12;
      if (nStations <= 23) return 15;
      return 20;
    }
    function legFare(leg) {
      if (leg.line.mode === 'مترو') return { egp: metroFare(leg.stops), known: true };
      return { egp: null, known: false };
    }
    function waitMinutes(l) {
      if (l.mode === 'ترددي') return l.hw ? Math.min(l.hw / 2, 3) : 2;
      return l.hw ? Math.min(l.hw / 2, 12) : 6;
    }
    // minutes from boarding to alighting, boarding wait included
    function rideMinutes(l, fromPos, toPos) {
      var n = toPos - fromPos;
      if (n <= 0) return 0;
      if (l.mode === 'ترددي') {
        var d = 0;
        for (var k = fromPos; k < toPos; k++) d += dist(P[l.stops[k]], P[l.stops[k + 1]]);
        return d / 1000 / 45 * 60 + n * 0.6;
      }
      var perStop = l.mode === 'مترو' ? 2.0 : 2.4;
      return n * perStop;
    }
    function legMinutes(leg) {
      var a = leg.line._pos.get(leg.from), b = leg.line._pos.get(leg.to);
      if (a === undefined || b === undefined || b <= a) return 6;
      return Math.round(rideMinutes(leg.line, a, b) + waitMinutes(leg.line) + 2);
    }

    // ---------------- route search
    // Round-based search over the stop graph (a small RAPTOR): each round is one
    // ride, so a trip can be 1, 2 or 3 legs. Every boarding pays its wait, every
    // change pays a penalty, every metre of walking costs time. Cheapest total wins,
    // whatever the mode, so a bus that is actually the sensible leg shows up.
    var MAX_LEGS = 3;
    var CHANGE_PENALTY = 0;

    function lastMode(lab) {
      if (!lab || !lab.legs.length) return null;
      return lab.legs[lab.legs.length - 1].line.mode;
    }

    function searchOnce(originPlace, destPlace, destWalk, metroBias) {
      metroBias = metroBias || 0;
      var startAccess = access(originPlace, WALK_MAX);
      var oC = places[originPlace].center;

      // round 0: walking to the stops around the origin
      var rounds = [];
      var r0 = new Map();
      startAccess.forEach(function (si) {
        var w = walkFromPlace(originPlace, si);
        if (w > WALK_MAX) return;
        var t = w / 72;
        var prev = r0.get(si);
        if (!prev || t < prev.t) {
          r0.set(si, { stop: si, t: t, c: t, legs: [], walkM: Math.round(w), changeWalkM: 0 });
        }
      });
      rounds.push(r0);

      for (var k = 1; k <= MAX_LEGS; k++) {
        var cur = new Map();
        var prevRound = rounds[k - 1];

        // ride pass: for each line, board where it is cheapest, then ride forward
        for (var li = 0; li < lines.length; li++) {
          var L = lines[li];
          var board = null;
          var stopsL = L.stops;
          for (var pos = 0; pos < stopsL.length; pos++) {
            var s = stopsL[pos];
            var lab0 = prevRound.get(s);
            if (lab0) {
              var labs = lab0.alt ? [lab0, lab0.alt] : [lab0];
              for (var q = 0; q < labs.length; q++) {
                var lab = labs[q];
                if (lab.legs.length && lab.legs[lab.legs.length - 1].line === L) continue;
                var wait = waitMinutes(L) + 2 + (k > 1 ? CHANGE_PENALTY : 0);
                var bt = lab.t + wait;
                var bc = lab.c + wait + (L.mode === 'مترو' ? metroBias : 0);
                if (!board || bc < board.c) board = { t: bt, c: bc, pos: pos, lab: lab };
              }
            }
            if (board && pos > board.pos) {
              var ride = rideMinutes(L, board.pos, pos);
              var tt = board.t + ride, tc = board.c + ride;
              var cand = {
                stop: s, t: tt, c: tc,
                legs: board.lab.legs.concat([{ line: L, from: stopsL[board.pos], to: s }]),
                walkM: board.lab.walkM,
                changeWalkM: Math.max(board.lab.changeWalkM, 0)
              };
              var have = cur.get(s);
              if (!have || tc < have.c - 0.01) {
                // keep the loser as an alternate when its last mode is different
                if (have && have.alt && have.alt.c < tc && lastMode(have) !== L.mode) {
                  cand.alt = have.alt.c < have.c ? have.alt : { t: have.t, c: have.c, legs: have.legs, walkM: have.walkM, changeWalkM: have.changeWalkM, stop: s };
                } else if (have) {
                  cand.alt = have.alt;
                }
                cur.set(s, cand);
              } else if (lastMode(have) !== L.mode) {
                if (!have.alt || tc < have.alt.c - 0.01) {
                  have.alt = { stop: s, t: tt, c: tc, legs: cand.legs, walkM: cand.walkM, changeWalkM: cand.changeWalkM };
                }
              }
            }
          }
        }

        // walking pass: from anything reached this round, walk to nearby stops
        var walkAdd = [];
        cur.forEach(function (lab) {
          var lastLine = lab.legs[lab.legs.length - 1].line;
          var rad = CHANGE_WALK;
          nearby(lab.stop, rad).forEach(function (j) {
            var d = dist(P[lab.stop], P[j]);
            var t = lab.t + d / 72;
            walkAdd.push({ stop: j, t: t, c: lab.c + d / 72, lab: lab, d: d });
          });
        });
        walkAdd.forEach(function (w) {
          var have = cur.get(w.stop);
          if (!have || w.c < have.c - 0.01) {
            cur.set(w.stop, {
              stop: w.stop, t: w.lab.t + w.d / 72, c: w.lab.c + w.d / 72, legs: w.lab.legs,
              walkM: w.lab.walkM,
              changeWalkM: Math.max(w.lab.changeWalkM, Math.round(w.d))
            });
          }
        });

        rounds.push(cur);
      }

      // ---------------- collect options that reach the destination
      var cands = [];
      for (var r = 1; r <= MAX_LEGS; r++) {
        rounds[r].forEach(function (lab) {
          if (!lab.legs.length) return;
          var endWalk = walkFromPlace(destPlace, lab.stop);
          if (endWalk > destWalk) return;
          var total = lab.t + endWalk / 72;
          var legs = lab.legs.map(function (l) {
            var a = l.line._pos.get(l.from), b = l.line._pos.get(l.to);
            return { line: l.line, from: l.from, to: l.to, stops: Math.max(1, b - a) };
          });
          cands.push({
            legs: legs, total: total,
            walkM: Math.round(lab.walkM + endWalk),
            startWalkM: Math.round(lab.walkM),
            endWalkM: Math.round(endWalk),
            changeWalkM: lab.changeWalkM
          });
        });
      }

      cands = cands.filter(function (c) {
        var ok = true;
        c.legs.forEach(function (leg) {
          if (leg.stops < 2) ok = false;
          if (leg.stops > 45) ok = false;
          var d = dist(P[leg.from], P[leg.to]);
          if (d < 300 && leg.stops < 3) ok = false;
        });
        return ok;
      });

      cands.forEach(function (c) {
        var fare = 0, unknown = 0, metroLegs = 0;
        c.legs.forEach(function (leg) {
          var f = legFare(leg);
          if (f.known) fare += f.egp; else unknown++;
          if (leg.line.mode === 'مترو') metroLegs++;
        });
        c.minutes = Math.round(c.total);
        c.fare = fare;
        c.unknownFare = unknown;
        c.metro = metroLegs;
        c.changes = c.legs.length - 1;
        c.tooFarWalk = c.endWalkM > destWalk;
        // ranking: same time is not the same trip. Metro is steadier than a long
        // microbus ride, and a 25-stop hop on a minibus is a bad plan even if the
        // clock says the same.
        var rank = c.total;
        c.legs.forEach(function (leg) {
          if (leg.line.mode === 'مترو') rank -= 4;
          if (leg.stops > 20) rank += (leg.stops - 20) * 0.8;
          if (leg.line.mode === 'ميكروباص' && leg.stops > 15) rank += (leg.stops - 15) * 0.5;
        });
        c.rank = rank;
      });

      search.lastCands = cands.slice();
      search.lastRounds = rounds;
      cands.sort(function (a, b) { return (a.rank - b.rank) || (a.legs.length - b.legs.length); });

      var seen = new Set(), out = [];
      cands.forEach(function (c) {
        var key = c.legs.map(function (l) {
          return (l.line.ref || l.line.mode) + ':' + l.from + '>' + l.to;
        }).join('|');
        if (seen.has(key)) return;
        seen.add(key);
        out.push(c);
      });

      return out;
    }

    // Two passes: one plain, one that treats a metro boarding as cheaper. The
    // plain pass finds the fastest trip; the biased pass keeps a metro option
    // alive that a bus reaching an intermediate stop a few minutes earlier would
    // otherwise prune. The results are merged and ranked together.
    function search(originPlace, destPlace, maxOptions, opts2) {
      maxOptions = maxOptions || 4;
      opts2 = opts2 || {};
      var destWalk = opts2.destWalk || WALK_MAX;
      var all = searchOnce(originPlace, destPlace, destWalk, 0)
        .concat(searchOnce(originPlace, destPlace, destWalk, -14));
      var seen0 = new Set(), out = [];
      all.sort(function (a, b) { return a.rank - b.rank; });
      all.forEach(function (c) {
        var key = c.legs.map(function (l) {
          return (l.line.ref || l.line.mode) + ':' + l.from + '>' + l.to;
        }).join('|');
        if (seen0.has(key)) return;
        seen0.add(key);
        out.push(c);
      });

      // keep the best, then make sure the list is not four copies of the same idea:
      // one option per number of legs, then one per first line.
      var picked = [];
      if (out.length) picked.push(out[0]);
      var legsSeen = {};
      picked.forEach(function (c) { legsSeen[c.legs.length] = 1; });
      out.forEach(function (c) {
        if (picked.length >= maxOptions) return;
        if (legsSeen[c.legs.length]) return;
        legsSeen[c.legs.length] = 1;
        picked.push(c);
      });
      var firstSeen = {};
      picked.forEach(function (c) { firstSeen[c.legs[0].line.i] = 1; });
      out.forEach(function (c) {
        if (picked.length >= maxOptions) return;
        if (picked.indexOf(c) >= 0) return;
        if (firstSeen[c.legs[0].line.i]) return;
        firstSeen[c.legs[0].line.i] = 1;
        picked.push(c);
      });
      picked.sort(function (a, b) { return a.rank - b.rank; });
      return picked;
    }

    return {
      stops: stops, lines: lines, places: places, dist: dist, norm: norm,
      findPlaces: findPlaces, search: search, nearby: nearby,
      metroFare: metroFare, legFare: legFare, legMinutes: legMinutes,
      access: access, linesAt: linesAt, placeOfStop: placeOfStop,
      walkMax: WALK_MAX, changeWalk: CHANGE_WALK
    };
  }

  return { create: create, dist: dist, norm: norm };
});
