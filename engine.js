/* مواصلاتي — routing engine over Transport for Cairo GTFS (CC BY 4.0).
   Works in the browser and in node (module.exports) for tests. */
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
    var WALK_NEAR = opts.walkNear || 1300;     // stops within this of a matched stop count as "here"
    var TRANSFER = opts.transfer || 320;      // max walk between two stops to change

    var P = stops.map(function (s) { return [s[2], s[3]]; });
    var N = stops.map(function (s) { return norm(s[0] + ' ' + (s[1] || '')); });

    // per-line stop -> position map
    lines.forEach(function (l) {
      var m = new Map();
      l.stops.forEach(function (si, pos) { if (!m.has(si)) m.set(si, pos); });
      l._pos = m;
    });

    // spatial grid for transfer lookups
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

    // ---------------- place resolution
    function findPlaces(q, limit) {
      limit = limit || 6;
      var n = norm(q);
      if (!n) return [];
      var toks = n.split(' ').filter(Boolean);
      var hits = [];
      for (var i = 0; i < stops.length; i++) {
        var name = N[i], score;
        if (name.indexOf(n) === 0) score = 0;
        else if (name.indexOf(n) > 0) score = 1;
        else {
          var ok = true;
          for (var t = 0; t < toks.length; t++) if (name.indexOf(toks[t]) < 0) { ok = false; break; }
          if (!ok) continue;
          score = 2 + (name.length - n.length) * 0.06;
        }
        hits.push({ i: i, score: score + (name.length > 60 ? 0.5 : 0), name: stops[i][0] });
      }
      hits.sort(function (a, b) { return a.score - b.score; });

      function hub(i) {
        var set = new Set();
        (linesAt.get(i) || []).forEach(function (li) { set.add(li); });
        nearby(i, 350).forEach(function (j) {
          (linesAt.get(j) || []).forEach(function (li) { set.add(li); });
        });
        return set.size;
      }
      hits.slice(0, 16).forEach(function (h) { h.score -= Math.min(hub(h.i), 40) * 0.02; });
      hits.sort(function (a, b) { return a.score - b.score; });

      // collapse duplicates that are the same name within 150 m
      var out = [];
      hits.forEach(function (h) {
        for (var j = 0; j < out.length; j++) {
          if (out[j].name === h.name && dist(P[out[j].i], P[h.i]) < 250) return;
        }
        out.push(h);
      });
      return out.slice(0, limit);
    }

    function nearSet(stopIdxs) {
      var set = new Set(stopIdxs);
      stopIdxs.forEach(function (i) {
        nearby(i, WALK_NEAR).forEach(function (j) { set.add(j); });
      });
      return set;
    }

    // stop -> lines index
    var linesAt = new Map();
    lines.forEach(function (l) {
      l.stops.forEach(function (si) {
        if (!linesAt.has(si)) linesAt.set(si, []);
        linesAt.get(si).push(l.i);
      });
    });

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

    // ---------------- route search
    // Pick, on one line, the stop inside `set` that is nearest to `target`,
    // optionally only before position maxPos.
    function bestPos(l, set, target, maxPos) {
      var best = -1, bestD = Infinity;
      set.forEach(function (si) {
        var p = l._pos.get(si);
        if (p === undefined) return;
        if (maxPos !== undefined && p >= maxPos) return;
        var d = dist(P[si], target);
        if (d < bestD - 80 || (Math.abs(d - bestD) <= 80 && (best < 0 || p < best))) {
          bestD = d; best = p;
        }
      });
      return best < 0 ? null : { pos: best, d: bestD };
    }

    function search(originIdxs, destIdxs, maxOptions) {
      maxOptions = maxOptions || 4;
      var A = nearSet(originIdxs), B = nearSet(destIdxs);
      var oP = P[originIdxs[0]], dP = P[destIdxs[0]];
      var cands = [];
      var seenLine = new Set();

      // ---- direct
      var linesInB = new Set();
      B.forEach(function (si) {
        (linesAt.get(si) || []).forEach(function (li) { linesInB.add(li); });
      });
      linesInB.forEach(function (li) {
        var l = lines[li];
        var b = bestPos(l, B, dP);
        if (!b) return;
        var a = bestPos(l, A, oP, b.pos);
        if (!a) return;
        cands.push({
          kind: 'direct',
          legs: [{ line: l, from: l.stops[a.pos], to: l.stops[b.pos], stops: b.pos - a.pos }],
          walkM: Math.round(a.d + b.d)
        });
      });

      // ---- one change
      var seenA = new Set();
      var bMemo = new Map();
      A.forEach(function (si) {
        (linesAt.get(si) || []).forEach(function (li) {
          if (seenA.has(li)) return;
          seenA.add(li);
          var la = lines[li];
          var a = bestPos(la, A, oP);
          if (!a) return;
          var found = 0;
          for (var k = a.pos + 1; k < la.stops.length && found < 3; k++) {
            var sj = la.stops[k];
            var lb = linesAt.get(sj) || [];
            var bestB = null, bestScore = Infinity;
            for (var q = 0; q < lb.length; q++) {
              var lj = lb[q];
              if (lj === li) continue;
              var lB = lines[lj];
              if ((lB.ref || lB.mode) === (la.ref || la.mode)) continue;
              var b = bMemo.has(lj) ? bMemo.get(lj) : bestPos(lB, B, dP, undefined);
              bMemo.set(lj, b);
              if (!b) continue;
              var pB = lB._pos.get(sj);
              if (pB === undefined || b.pos <= pB) continue;
              var sc = b.d + dist(P[sj], dP) * 0.05;
              if (sc < bestScore) { bestScore = sc; bestB = { line: lB, b: b, pB: pB }; }
            }
            if (bestB) {
              found++;
              cands.push({
                kind: 'change',
                legs: [
                  { line: la, from: la.stops[a.pos], to: sj, stops: k - a.pos },
                  { line: bestB.line, from: sj, to: bestB.line.stops[bestB.b.pos], stops: bestB.b.pos - bestB.pB }
                ],
                walkM: Math.round(a.d + bestB.b.d)
              });
            }
          }
        });
      });

      // ---- score
      cands.forEach(function (c) {
        var mins = 0, fare = 0, unknown = 0, stopsN = 0;
        c.legs.forEach(function (leg) {
          mins += legMinutes(leg);
          stopsN += leg.stops;
          var f = legFare(leg);
          if (f.known) fare += f.egp; else unknown++;
        });
        var metro = c.legs.filter(function (l) { return l.line.mode === 'مترو'; }).length;
        var longLeg = c.legs.reduce(function (m, l) { return Math.max(m, l.stops); }, 0);
        c.minutes = mins + Math.round(c.walkM / 72);
        c.fare = fare; c.unknownFare = unknown; c.stopsN = stopsN; c.metro = metro;
        c.score = c.minutes + (c.kind === 'change' ? 5 : 0) + unknown * 3 - metro * 9 +
          Math.max(0, longLeg - 22) * 1.2 + (c.legs.length > 2 ? 30 : 0) + (c.walkM > 1800 ? 8 : 0);
      });

      cands.sort(function (a, b) { return a.score - b.score; });

      var seen = new Set(), out = [];
      cands.forEach(function (c) {
        var key = c.legs.map(function (l) {
          return (l.line.ref || l.line.mode) + ':' + l.from + '>' + l.to;
        }).join('|');
        if (seen.has(key)) return;
        seen.add(key);
        out.push(c);
      });
      return out.slice(0, maxOptions);
    }

    function stopAt(l, pos) { return l.stops[pos]; }

    return {
      stops: stops, lines: lines, dist: dist, norm: norm, findPlaces: findPlaces,
      search: search, nearby: nearby, metroFare: metroFare, legFare: legFare, legMinutes: legMinutes,
      nearSet: nearSet, linesAt: linesAt
    };
  }

  return { create: create, dist: dist, norm: norm };
});
