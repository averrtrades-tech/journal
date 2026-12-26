/* X cards, part 2 (Dec 2026): trade replay video, model stats card, weekly levels card.
   Loaded by index.html the first time one of them is opened (XP.run "replay" | "model" | "levels").
   Everything is drawn on one 1600x1200 canvas in the look of the open trade card.

   Replay reads t.plan:
     entry, sl (always the ORIGINAL stop, 1R is measured from it), tp:[..], opened (ms), symbol (optional)
     partials:[{price,pct,ts}]   pct = share of the original position
     slMoves:[{price,ts}]        every stop move, breakeven included
     closed:{price,ts}           final exit
   Anything missing is worked out from Bybit candles and the logged R, and can be corrected in the window.

   Weekly levels are read from data/levels.json:
     {"week":"2026-12-28","coins":{"BTC":{"tf":"240","levels":[{"p":49590,"t":"Tuesday's high"},{"p":47270,"to":47840,"t":"Naked POC"}]}}} */
var XC = (function () {
  "use strict";
  var W = 1600, H = 1200, M = 72, CW = W - 2 * M, BL = "#54a8ff", GR = "#8f98a6", HANDLE = "@averrcapital";
  var x = null, logo = null, bgc = null;
  var TFM = { "1": 6e4, "3": 18e4, "5": 3e5, "15": 9e5, "30": 18e5, "60": 36e5, "120": 72e5, "240": 144e5, "720": 432e5, "D": 864e5 };
  var TFN = { "1": "1m", "3": "3m", "5": "5m", "15": "15m", "30": "30m", "60": "1h", "120": "2h", "240": "4h", "720": "12h", "D": "1D" };
  var ORDER = ["1", "3", "5", "15", "30", "60", "120", "240", "720", "D"];

  /* ---------- small helpers ---------- */
  function clamp(v, a, b) { a = a == null ? 0 : a; b = b == null ? 1 : b; return Math.max(a, Math.min(b, v)); }
  function ease(t) { t = clamp(t); return 1 - Math.pow(1 - t, 3); }
  function io(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function dd(ms) { return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
  function hm(ms) { var d = new Date(ms); return p2(d.getHours()) + ":" + p2(d.getMinutes()); }
  function decs(v) { v = Math.abs(v); return v >= 1000 ? 0 : v >= 100 ? 1 : v >= 10 ? 2 : v >= 1 ? 3 : 5; }
  function fmt(v, d) { return (+v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sR(v, d) { var s = Math.abs(v).toFixed(d); return (+s === 0 ? "" : v < 0 ? "−" : "+") + s; }
  function r2(v) { return sR(v, 2).replace(/(\.\d)0$/, "$1"); }
  function dur(m) { m = Math.floor(m + .001); var d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; return d ? d + "d " + h + "h" : (h ? h + "h " : "") + (m % 60) + "m"; }
  function isL(t) { return !/short/i.test(t.dir || ""); }
  function bsym(s) { s = String(s || "").toUpperCase(); if (s === "GOLD") s = "XAU"; if (s === "SILVER") s = "XAG"; return /USDT$/.test(s) ? s : s + "USDT"; }

  function ready() {
    if (!logo) { logo = new Image(); logo.src = "icons/logo.png"; }
    var f = document.fonts ? Promise.all(['400 60px "Instrument Serif"', "400 30px Inter", "500 30px Inter", "600 30px Inter"].map(function (q) { return document.fonts.load(q); })).catch(function () {}) : null;
    return Promise.all([f, logo.decode().catch(function () {})]).then(function () { if (!bgc) mkBg(); });
  }
  function canvas() { var c = document.createElement("canvas"); c.width = W; c.height = H; return c; }

  /* ---------- Bybit candles: [t, o, h, l, c], oldest first ---------- */
  function candles(sym, tf, from, to) {
    var out = {};
    function page(end, left) {
      return fetch("https://api.bybit.com/v5/market/kline?category=linear&symbol=" + sym + "&interval=" + tf + "&start=" + Math.floor(from) + "&end=" + Math.floor(end) + "&limit=1000")
        .then(function (r) { return r.json(); }).then(function (j) {
          var L = j && j.retCode === 0 && j.result && j.result.list;
          if (!L) throw new Error("No Bybit chart for " + sym + " right now. Try again in a moment.");
          L.forEach(function (c) { out[c[0]] = [+c[0], +c[1], +c[2], +c[3], +c[4]]; });
          var first = L.length ? +L[L.length - 1][0] : 0;
          if (L.length === 1000 && first > from && left > 1) return page(first - 1, left - 1);
        });
    }
    return page(to, 4).then(function () { return Object.keys(out).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return out[k]; }); });
  }

  /* ---------- drawing basics ---------- */
  function T(s, X, y, px, col, al, wt) {
    x.textAlign = al || "left"; x.font = px >= 46 ? "400 " + px + 'px "Instrument Serif", Georgia, serif' : (wt || 400) + " " + px + "px Inter, system-ui, sans-serif";
    x.fillStyle = col || "#fff"; x.fillText(s, X, y); var w = x.measureText(s).width; x.textAlign = "left"; return w;
  }
  function tw(s, px, wt) { x.font = (wt || 400) + " " + px + "px Inter, system-ui, sans-serif"; return x.measureText(s).width; }
  /* text on top of candles: dark outline so it stays readable */
  function TH(s, X, y, px, col, al, wt) { x.save(); x.textAlign = al || "left"; x.font = (wt || 500) + " " + px + "px Inter, system-ui, sans-serif"; x.lineJoin = "round"; x.lineWidth = 8; x.strokeStyle = "rgba(5,9,15,.85)"; x.strokeText(s, X, y); x.restore(); return T(s, X, y, px, col, al, wt || 500); }
  function rr(X, Y, w, h, r) {
    var q = typeof r === "number" ? [r, r, r, r] : r; w = Math.max(0, w);
    q = q.map(function (v) { return Math.min(v, w / 2, h / 2); });
    x.beginPath(); x.moveTo(X + q[0], Y); x.arcTo(X + w, Y, X + w, Y + h, q[1]); x.arcTo(X + w, Y + h, X, Y + h, q[2]); x.arcTo(X, Y + h, X, Y, q[3]); x.arcTo(X, Y, X + w, Y, q[0]); x.closePath();
  }
  function mkBg() {
    bgc = canvas(); var c = bgc.getContext("2d"); c.fillStyle = "#090d14"; c.fillRect(0, 0, W, H);
    var g = c.createRadialGradient(W * .8, 0, 0, W * .8, 0, 1000); g.addColorStop(0, "rgba(84,168,255,.2)"); g.addColorStop(1, "rgba(84,168,255,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    var id = c.getImageData(0, 0, W, H), d = id.data; for (var i = 0; i < d.length; i += 4) { var q = (Math.random() - .5) * 12; d[i] += q; d[i + 1] += q; d[i + 2] += q; } c.putImageData(id, 0, 0);
  }
  function begin(cv) { x = cv.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.shadowBlur = 0; x.textBaseline = "alphabetic"; x.drawImage(bgc, 0, 0); }
  /* right aligned number; with fixed=true digits sit in equal cells so it does not wobble while counting */
  function bigNum(s, X, y, px, col, glow, blur, fixed) {
    var w; x.save(); x.shadowColor = "rgba(84,168,255," + glow + ")"; x.shadowBlur = blur; x.font = "400 " + px + 'px "Instrument Serif", Georgia, serif';
    if (!fixed) w = T(s, X, y, px, col, "right");
    else { var dw = x.measureText("0").width, p = X; x.fillStyle = col; x.textAlign = "center"; s.split("").reverse().forEach(function (c) { var cw = /\d/.test(c) ? dw : x.measureText(c).width; x.fillText(c, p - cw / 2, y); p -= cw; }); w = X - p; }
    x.restore(); return w;
  }
  function header(title, sub, big, unit, lab, o) {
    o = o || {}; var tx = M;
    if (logo && logo.naturalWidth) { var lh = 170, lw = logo.naturalWidth / logo.naturalHeight * lh; x.drawImage(logo, M - 12, 34, lw, lh); tx = M + lw + 22; }
    T(title, tx, 128, 88); T(sub, tx, 176, 27, "rgba(255,255,255,.6)");
    var r = W - M; if (unit) r -= T(unit, r, 128, 60, o.neg ? "#8b95a5" : BL, "right") + 6;
    bigNum(big, r, 128, 104, o.neg ? "#c3cad4" : "#fff", o.neg ? .15 : o.glow == null ? .55 : o.glow, o.blur || 56, o.fixed);
    T(lab, W - M, 176, 27, "rgba(255,255,255,.6)", "right");
  }
  function footer(l) { T(l, M, H - 36, 25, "rgba(255,255,255,.5)"); T(HANDLE, W - M, H - 36, 26, "rgba(255,255,255,.65)", "right", 500); }
  function panel(X, Y, w, h, title) { rr(X, Y, w, h, 18); x.fillStyle = "rgba(4,7,12,.6)"; x.fill(); x.strokeStyle = "rgba(84,168,255,.2)"; x.lineWidth = 2; x.stroke(); if (title) T(title, X + 28, Y + 46, 25, "rgba(255,255,255,.65)", "left", 500); }

  var TAG = { en: { k: "Entry", bg: "#e8edf5", c: "#090d14" }, sl: { k: "SL", bg: "#59626f", c: "#fff" }, tp: { k: "TP", bg: BL, c: "#04101f" }, px: { k: "", bg: "#1d62c4", c: "#fff" }, dim: { k: "", bg: "#12233a", c: "#a9d3ff" } };
  function tag(b, o) { return Object.assign({}, TAG[b], o); }
  /* o: A candles, TF, from, to (candle index), mn, mx, d decimals, name, CH height, tags, under(q), over(q) */
  function chart(o) {
    var X = M, Y = 232, CH = o.CH || 628, ax = 196, pw = CW - ax, ph = CH - 48, A = o.A, bw = pw / (o.to - o.from), mn = o.mn, mx = o.mx, rg = (mx - mn) || 1; mn -= rg * .07; mx += rg * .07;
    var cx = function (i) { return X + (i - o.from) * bw; }, cy = function (v) { return Y + (mx - v) / (mx - mn) * ph; }, q = { cx: cx, cy: cy, X: X, Y: Y, pw: pw, ph: ph, R: X + pw, B: Y + ph };
    panel(X, Y, CW, CH);
    x.save(); x.beginPath(); x.rect(X, Y, pw, ph); x.clip(); if (o.under) o.under(q);
    var w = Math.max(2, Math.round(Math.max(3, Math.min(26, bw * .66)) / 2) * 2);
    for (var i = Math.max(0, Math.floor(o.from) - 1); i < A.length && i <= o.to + 1; i++) {
      var c = A[i], up = c[4] >= c[1], m = o.smooth ? cx(i) : Math.round(cx(i)), a = cy(Math.max(c[1], c[4])), b = cy(Math.min(c[1], c[4])), h = Math.max(2, b - a), col = up ? BL : GR;
      x.fillStyle = col; x.fillRect(m - 1, cy(c[2]), 2, Math.max(0, a - cy(c[2]))); x.fillRect(m - 1, b, 2, Math.max(0, cy(c[3]) - b));
      if (up || w < 6) x.fillRect(m - w / 2, a, w, h); else { x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(m - w / 2 + 1, a + 1, w - 2, Math.max(1, h - 2)); }
    }
    if (o.over) o.over(q); x.restore();
    rr(X + 12, Y + 14, tw(o.name, 25, 500) + 24, 42, 9); x.fillStyle = "rgba(4,7,12,.8)"; x.fill(); T(o.name, X + 24, Y + 44, 25, "rgba(255,255,255,.7)", "left", 500);
    /* price labels: spread so they never overlap. The live price floats and fades out next to a fixed label. */
    var th = 38, gp = 42, L = o.tags.filter(function (t) { return !t.free && t.v >= mn && t.v <= mx; }).sort(function (a, b) { return b.v - a.v; });
    L.forEach(function (t, i) { t.y = Math.max(cy(t.v) - th / 2, i ? L[i - 1].y + gp : Y + 6); });
    for (i = L.length - 1; i >= 0; i--) L[i].y = Math.min(L[i].y, i < L.length - 1 ? L[i + 1].y - gp : Y + ph - th);
    o.tags.filter(function (t) { return t.free; }).forEach(function (t) { t.y = clamp(cy(t.v) - th / 2, Y + 6, Y + ph - th); var dm = Math.min.apply(null, L.map(function (s) { return Math.abs(s.y - t.y); })); t.a = (t.a == null ? 1 : t.a) * clamp((dm - 36) / 9); if (t.a > 0) L.push(t); });
    L.forEach(function (t) {
      x.save(); x.globalAlpha = t.a == null ? 1 : t.a; rr(X + pw + 4, t.y, ax - 14, th, 7); x.fillStyle = t.bg; if (t.glow) { x.shadowColor = "rgba(84,168,255,.9)"; x.shadowBlur = t.glow * 30; } x.fill(); x.shadowBlur = 0;
      if (t.k) T(t.k, X + pw + 14, t.y + 27, 21, t.c, "left", 500); T(fmt(t.v, o.d), X + CW - 20, t.y + 27, 22, t.c, "right", 600); x.restore();
    });
    var st = [.25, .5, 1, 2, 4, 6, 12, 24, 48, 96, 168, 336, 720].filter(function (h) { return h * 36e5 / o.TF * bw >= 172; })[0] || 1440, hq = function (ms) { return Math.floor((ms / 6e4 - new Date(ms).getTimezoneOffset()) / 60 / st); };
    A.forEach(function (c, i) {
      if (!i || hq(c[0]) === hq(A[i - 1][0])) return; var m = cx(i), al = clamp((m - X - 50) / 30) * clamp((X + pw - 50 - m) / 30); if (al <= .02) return;
      T(st >= 24 || dd(c[0]) !== dd(A[i - 1][0]) ? dd(c[0]) : hm(c[0]), m, Y + CH - 18, 22, "rgba(255,255,255," + .45 * al + ")", "center");
    });
    return q;
  }
  function hline(q, v, a, b, col, dash) { x.save(); if (dash) x.setLineDash(dash); x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.moveTo(a == null ? q.X : Math.max(q.X, q.cx(a)), q.cy(v)); x.lineTo(b == null ? q.R : Math.min(q.R, q.cx(b)), q.cy(v)); x.stroke(); x.restore(); }
  function arrow(X, y, up, k) { var s = up ? 1 : -1; x.save(); x.translate(X, y); x.scale(k, k); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(0, 0); x.lineTo(-13, s * 18); x.lineTo(13, s * 18); x.fill(); x.fillRect(-4, s > 0 ? 18 : -32, 8, 14); x.restore(); }

  /* ---------- 1. trade replay ---------- */
  function rOf(P, L, p) { var u = Math.abs(P.entry - P.sl); return u ? (L ? p - P.entry : P.entry - p) / u : 0; }
  function touch(A, price, from) { for (var i = 0; i < A.length; i++) if (A[i][0] >= from && A[i][2] >= price && A[i][3] <= price) return A[i][0]; return null; }

  /* fill in what the journal does not say: exit price from the logged R, times from the candles */
  function plan(t) {
    var P = t.plan && t.plan.entry && t.plan.sl ? t.plan : XP.planOf(t); if (!P) return Promise.reject(new Error("This trade needs an entry and a stop loss first."));
    var L = isL(t), en = +P.entry, sl = +P.sl, u = Math.abs(en - sl), sg = L ? 1 : -1, open = +P.opened || t.date, sym = bsym(P.symbol || t.sym), isDone = t.result !== "Still open", now = Date.now();
    var E = { sym: sym, coin: t.sym, dir: L ? "long" : "short", L: L, entry: en, sl: sl, tps: (P.tp || []).map(Number).filter(Boolean), open: open, done: isDone, r: t.r, partials: (P.partials || []).map(function (q) { return { price: +q.price, pct: +q.pct || 0, ts: +q.ts || null }; }), moves: (P.slMoves || []).map(function (q) { return { price: +q.price, ts: +q.ts || null }; }).filter(function (q) { return q.price; }), guess: [] };
    var left = 1 - sum(E.partials.map(function (q) { return q.pct; })) / 100, bank = sum(E.partials.map(function (q) { return q.pct / 100 * rOf(E, L, q.price); }));
    if (isDone) {
      var c = P.closed || {}; E.exit = +c.price || null; E.close = +c.ts || null;
      if (!E.exit) { var rr1 = left > .001 ? ((t.r || 0) - bank) / left : 0; E.exit = en + sg * rr1 * u; [en, sl].concat(E.tps).forEach(function (v) { if (Math.abs(v - E.exit) <= u * .06) E.exit = v; }); }
    } else { E.close = now; E.exit = null; }
    var need = !E.close || E.partials.concat(E.moves).some(function (q) { return !q.ts; }); if (!need) return Promise.resolve(sorted(E));
    /* 5 minute candles cover about 14 days in 4 pages, 1 hour candles the rest */
    return candles(sym, "5", open, Math.min(now, open + 13 * 864e5)).then(function (A) { return now - open > 13 * 864e5 && !(E.close && E.close < open + 13 * 864e5) ? candles(sym, "60", open + 13 * 864e5, Math.min(now, open + 120 * 864e5)).then(function (B) { return A.concat(B); }) : A; }).then(function (A) {
      var at = open;
      E.partials.forEach(function (q) { if (!q.ts) { q.ts = touch(A, q.price, at) || at; E.guess.push("partial"); } at = Math.max(at, q.ts); });
      E.moves.forEach(function (q) { if (!q.ts) { q.ts = at; E.guess.push("stop move"); } at = Math.max(at, q.ts); });
      if (!E.close) {
        /* a breakeven exit: only look once price has moved away from the entry */
        if (Math.abs(E.exit - en) < u * .1 && at === open) { var far = A.filter(function (c) { return Math.max(rOf(E, L, L ? c[2] : c[3]), 0) >= .5; })[0]; at = far ? far[0] : open; }
        E.close = touch(A, E.exit, at + 1); E.guess.push("exit time");
        if (!E.close) { E.lost = true; E.close = Math.max(at + 36e5, A.length ? Math.min(A[A.length - 1][0], open + 864e5) : open + 36e5); }
      }
      return sorted(E);
    });
  }
  function sorted(E) { var f = function (a, b) { return a.ts - b.ts; }; E.partials.sort(f); E.moves.sort(f); if (E.close <= E.open) E.close = E.open + 6e4; return E; }
  function totalR(E, p) { var left = 1, r = 0; E.partials.forEach(function (q) { var w = Math.min(left, q.pct / 100); left -= w; r += w * rOf(E, E.L, q.price); }); return r + left * rOf(E, E.L, p); }

  /* candles + clock for a plan. Returns {draw(cv, seconds), dur} */
  function build(E) {
    var mins = (E.close - E.open) / 6e4, tf = ORDER.filter(function (k) { return mins * 6e4 / TFM[k] <= 130; })[0] || "D", F = TFM[tf];
    var sub = ORDER.filter(function (k) { return mins * 6e4 / TFM[k] <= 1500 && F % TFM[k] === 0; })[0] || tf, SF = TFM[sub];
    var bar0 = Math.floor(E.open / F) * F;
    return Promise.all([candles(E.sym, tf, bar0 - 80 * F, E.close), sub === tf ? null : candles(E.sym, sub, bar0, E.close).catch(function () { return null; }), ready()]).then(function (z) {
      var A = z[0], fine = z[1] && z[1].length && z[1][0][0] <= bar0 + F, S = fine ? z[1] : A.filter(function (c) { return c[0] >= bar0; }); if (!A.length || !S.length) throw new Error("No Bybit candles for " + E.sym + " at that time.");
      return replay(E, A, S, tf, F, fine ? SF : F);
    });
  }
  function replay(E, A, S, tf, F, SF) {
    var T0 = 1.5, SPAN = 10.1, T1 = T0 + SPAN, HOLD = 1.2, HW = 1.8, L = E.L, sg = L ? 1 : -1, u = Math.abs(E.entry - E.sl), MIN = 6e4, END = (E.close - E.open) / MIN;
    var pre = A.filter(function (c) { return c[0] + F <= E.open; }), mk = pre.length, exit = E.done ? E.exit : S[S.length - 1][4], i0 = Math.max(0, S.findIndex(function (c) { return c[0] + SF > E.open; }));
    /* price inside a candle: open, one end, the other end, close */
    function raw(m) {
      var ms = E.open + m * MIN, i = i0; if (ms >= S[S.length - 1][0]) i = S.length - 1; else { var a = i0, b = S.length - 1; while (a < b) { var c = (a + b + 1) >> 1; if (S[c][0] <= ms) a = c; else b = c - 1; } i = a; }
      var k = S[i], pt = k[4] >= k[1] ? [k[1], k[3], k[2], k[4]] : [k[1], k[2], k[3], k[4]], f = clamp((ms - k[0]) / SF) * 3, j = Math.min(2, Math.floor(f)); return mix(pt[j], pt[j + 1], f - j);
    }
    var step = Math.max(END / 320, .02);
    function price(m) {
      if (m >= END) return exit; var w = Math.min(step, m, END - m), s = 0; for (var k = -4; k <= 4; k++) s += raw(clamp(m + k / 4 * w, 0, END)); s /= 9;
      var a = clamp(m / (4 * step)), b = clamp((END - m) / (2 * step)); return mix(exit, mix(E.entry, s, a), b); /* meet the real entry and exit price */
    }
    function bars(m) {
      var now = E.open + m * MIN, bt = Math.floor(now / F) * F, out = A.filter(function (c) { return c[0] + F <= now && c[0] < bt; }), ms = S.filter(function (c) { return c[0] >= bt && c[0] <= now; }), p = price(m); if (!ms.length) return out;
      var hi = Math.max(ms[0][1], p), lo = Math.min(ms[0][1], p); ms.slice(0, -1).forEach(function (c) { hi = Math.max(hi, c[2]); lo = Math.min(lo, c[3]); }); out.push([bt, ms[0][1], hi, lo, p]); return out;
    }
    /* video time -> minutes in the trade: slower at the start and the end, with a short stop at every event */
    var KN = [[0, 0], [.22, .1 * END], [.8, .865 * END], [1, END]], D = [], SL = [], i;
    for (i = 0; i < 3; i++) D.push((KN[i + 1][1] - KN[i][1]) / (KN[i + 1][0] - KN[i][0])); SL = [D[0], 2 * D[0] * D[1] / (D[0] + D[1]), 2 * D[1] * D[2] / (D[1] + D[2]), D[2] * .8];
    function minsAt(s) { var v = clamp((s - T0) / SPAN); if (v >= 1) return END; var i = 0; while (i < 2 && v > KN[i + 1][0]) i++; var h = KN[i + 1][0] - KN[i][0], q = (v - KN[i][0]) / h, a = q * q * q, b = q * q; return (2 * a - 3 * b + 1) * KN[i][1] + (a - 2 * b + q) * h * SL[i] + (3 * b - 2 * a) * KN[i + 1][1] + (a - b) * h * SL[i + 1]; }
    function inv(m) { var a = T0, b = T1; for (var i = 0; i < 40; i++) { var c = (a + b) / 2; if (minsAt(c) < m) a = c; else b = c; } return a; }
    var ev = E.partials.map(function (q) { return { p: q, ts: q.ts }; }).concat(E.moves.map(function (q) { return { s: q, ts: q.ts }; })).filter(function (e) { return e.ts >= E.open && e.ts <= E.close; }).sort(function (a, b) { return a.ts - b.ts; }), H0 = [];
    ev.forEach(function (e) { e.m = (e.ts - E.open) / MIN; e.at = inv(e.m); var h = H0[H0.length - 1]; if (h && e.at - h.at < .7) e.h = h; else { e.h = { at: e.at }; H0.push(e.h); } });
    H0.forEach(function (h, i) { h.t = h.at + HOLD * i + HOLD / 2; }); ev.forEach(function (e) { e.t = e.h.t + (e.at - e.h.at); });
    function clock(t) { H0.forEach(function (h) { h.k = HOLD * io((t - h.t) / HW + .5); }); return t - sum(H0.map(function (h) { return h.k; })); }
    var DUR = T1 + HOLD * H0.length + 3.4;
    /* levels and range */
    var rs = E.partials.map(function (q) { return rOf(E, L, q.price); }).concat(E.done ? rOf(E, L, exit) : []), rmx = Math.max.apply(null, rs.concat(0)), tps = E.tps.slice().sort(function (a, b) { return (a - b) * sg; }), tpB = tps.filter(function (v) { return rOf(E, L, v) >= rmx - .06; })[0] || (tps.length ? tps[tps.length - 1] : null);
    if (tpB && rOf(E, L, tpB) < rmx - .06) tpB = null;
    var tr = A.filter(function (c) { return c[0] + F > E.open; }).concat(pre.slice(-20)), lv = [E.entry, E.sl, exit].concat(E.partials.map(function (q) { return q.price; }), tpB ? [tpB] : []), mn = Math.min.apply(null, lv.concat(tr.map(function (c) { return c[3]; }))), mx = Math.max.apply(null, lv.concat(tr.map(function (c) { return c[2]; })));
    var far = tpB || E.entry + sg * u * Math.max(1, rmx, .2), d = decs(E.entry), n = END * MIN / F, finalR = E.done ? (E.r == null ? totalR(E, exit) : E.r) : totalR(E, exit);
    var endLab = !E.done ? "Current R" : E.tps.some(function (v) { return Math.abs(v - exit) <= u * .06; }) ? "Closed at TP" : Math.abs(E.entry - exit) <= u * .06 ? "Closed at breakeven" : Math.abs(E.sl - exit) <= u * .06 ? "Stopped out" : E.moves.some(function (q) { return Math.abs(q.price - exit) <= u * .04; }) ? "Stopped in profit" : "Closed";
    if (endLab === "Stopped in profit" && rOf(E, L, exit) < 0) endLab = "Stopped out";
    var same = dd(E.open) === dd(E.close), span = (same ? dd(E.open) + ", " + hm(E.open) + " to " + hm(E.close) : dd(E.open) + " to " + dd(E.close)) + "  ·  " + dur(END) + " in trade", yr = new Date(E.close).getFullYear();

    function draw(cv, t) {
      begin(cv); t = Math.min(t, DUR);
      var s = clock(t), m = minsAt(s), on = s >= T0, fin = s >= T1, k = fin ? s - T1 : 0, p = price(m), ap = ease((s - .5) / .7), AA = on ? bars(m) : pre;
      var sl = E.sl, last = null, slK = 1, left = 1, bank = 0, pulse = fin && finalR > 0 ? Math.exp(-k * 2.2) : 0;
      ev.forEach(function (e) { if (t < e.t) return; e.a = ease((t - e.t) / .6); if (e.s) { last = e; slK = e.a; e.from = sl; sl = mix(sl, e.s.price, e.a); } else { var w = Math.min(left, e.p.pct / 100); left -= w; bank += w * rOf(E, L, e.p.price); pulse = Math.max(pulse, Math.exp(-(t - e.t) * 2.5) * .6); } });
      var r = !on ? 0 : fin ? finalR : bank + left * rOf(E, L, p), be = !!last && Math.abs(last.s.price - E.entry) <= u * .04, lab = fin ? endLab : left < 1 ? "Total R, " + sR(bank, 1) + "R banked" : "Current R";
      var now = E.open + m * MIN;
      header(E.coin + " " + E.dir, fin ? span : dd(now) + ", " + hm(now) + (on ? "  ·  " + dur(m) + " in trade" : ""), fin ? r2(r) : Math.abs(r) < .05 ? "0.0" : sR(r, 1), "R", lab, { neg: r < -.05, fixed: true, glow: Math.min(1, .55 + pulse * .4), blur: 56 + pulse * 50 });
      var X1 = m * MIN / F + (E.open - bar0(E, F)) / F, sm = function (a, b, s) { return (a + b + Math.sqrt((a - b) * (a - b) + s * s)) / 2; };
      var to = sm(mk + 30, mk + X1 + 15, 8), from = mix(mk - 62, mk - 38, io(m / END)), e0 = mk, e1 = Math.max(mk + 22, mk + X1 + 6), R0 = mix(e0, e1, ap), labels = [];
      function label(s, X, y, al, a, dirY) { /* keep event labels apart */ var w = tw(s, 24, 600), x0 = al === "right" ? X - w : X, g = 0; while (g++ < 8 && labels.some(function (b) { return x0 < b[1] && x0 + w > b[0] && Math.abs(y - b[2]) < 30; })) y += dirY * 30; labels.push([x0, x0 + w, y]); x.globalAlpha = a; TH(s, X, y, 24, "#fff", al, 600); x.globalAlpha = 1; }
      var tags = [];
      if (be) tags.push(tag("en", { v: E.entry, a: ap, k: "SL = BE" })); else tags.push(tag("en", { v: E.entry, a: ap }), tag("sl", { v: sl, a: ap }));
      if (be && slK < 1) tags.push(tag("sl", { v: sl, a: 1 - slK, free: 1 }));
      if (tpB) tags.push(tag("tp", { v: tpB, a: ap, k: fin && endLab === "Closed at TP" ? "TP hit" : tps.length > 1 ? "TP" + (tps.indexOf(tpB) + 1) : "TP", glow: fin && endLab === "Closed at TP" ? pulse + .35 : 0 }));
      if (on) tags.push(tag("px", { v: p, free: 1 }));
      chart({ A: AA, TF: F, from: from, to: to, mn: mn, mx: mx, d: d, name: E.sym + " · " + TFN[tf], smooth: true, tags: tags,
        under: function (q) {
          if (!ap) return; var l = Math.max(q.X, q.cx(e0)), w = Math.min(q.R, q.cx(R0)) - l; if (w <= 0) return; var ye = q.cy(E.entry), yt = mix(ye, q.cy(far), ap), ys = mix(ye, q.cy(sl), ap), g = x.createLinearGradient(0, ye, 0, q.cy(far)); g.addColorStop(0, "rgba(84,168,255,.05)"); g.addColorStop(1, "rgba(84,168,255,.26)");
          x.fillStyle = g; x.fillRect(l, Math.min(ye, yt), w, Math.abs(yt - ye)); x.fillStyle = (sl - E.entry) * sg > 0 ? "rgba(84,168,255,.10)" : "rgba(143,152,166,.17)"; x.fillRect(l, Math.min(ye, ys), w, Math.abs(ys - ye));
        },
        over: function (q) {
          var PX = function (m) { return q.cx(mk + (E.open - bar0(E, F)) / F + m * MIN / F); };
          if (ap) { hline(q, E.entry, e0, R0, "#fff"); var c = AA[Math.min(mk, AA.length - 1)] || pre[mk - 1]; if (c) arrow(q.cx(e0), L ? q.cy(Math.min(c[3], E.entry)) + 14 : q.cy(Math.max(c[2], E.entry)) - 14, L, ap); }
          ev.forEach(function (e) {
            if (t < e.t) return; var X = PX(e.m);
            if (e.p) {
              var Y = q.cy(e.p.price); x.globalAlpha = e.a; hline(q, e.p.price, mk + (E.open - bar0(E, F)) / F + e.m * MIN / F, e1, "rgba(124,192,255,.7)", [3, 6]); x.fillStyle = "#090d14"; x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, 8, 0, 7); x.fill(); x.stroke(); x.globalAlpha = 1;
              label(e.p.pct + "% closed", X - 18, L ? Y - 16 : Y + 34, "right", e.a, L ? -1 : 1); ring(X, Y, t - e.t);
            } else {
              var y0 = q.cy(e.from), y1 = q.cy(e.s.price), dy = y1 > y0 ? 1 : -1, ye = mix(y0, y1 - dy * 6, e.a), nm = Math.abs(e.s.price - E.entry) <= u * .04 ? "SL to breakeven" : "SL moved", w = tw(nm, 24, 600);
              x.globalAlpha = e.a; hline(q, e.from, e0, e1, "rgba(143,152,166,.55)", [6, 8]); x.fillStyle = "#fff"; if (Math.abs(ye - y0) > 16) { x.fillRect(X - 1.5, Math.min(y0 + dy * 6, ye - dy * 13), 3, Math.max(0, Math.abs(ye - y0) - 19)); } x.beginPath(); x.moveTo(X, ye); x.lineTo(X - 9, ye - dy * 14); x.lineTo(X + 9, ye - dy * 14); x.fill(); x.globalAlpha = 1;
              var x0 = X - 20 - w, ea = q.cx(e0), rgt = x0 < q.X + 10 || (x0 < ea + 22 && X > ea - 22); /* keep clear of the entry arrow */ label(nm, rgt ? X + 20 : X - 20, (y0 + y1) / 2 + 9, rgt ? "left" : "right", e.a, 1);
            }
          });
          hline(q, p, null, null, "rgba(124,192,255,.75)", [4, 7]);
          if (on) { var XX = PX(m), YY = q.cy(p); x.save(); if (!fin || finalR > 0) { x.shadowColor = BL; x.shadowBlur = 20; } x.fillStyle = "#fff"; x.beginPath(); x.arc(XX, YY, fin ? 5 + 4 * ease(k / .6) : 5, 0, 7); x.fill(); x.restore(); if (fin && E.done) ring(XX, YY, k, finalR < 0); }
        } });
      progress(p, sl, be, last, fin, pulse, t); footer(fin ? dd(E.close) + " " + yr : dd(E.open) + " " + yr + "  ·  Trade replay");
    }
    function ring(X, Y, k, gray) { [0, .25].forEach(function (dl) { var v = clamp((k - dl) / 1.1); if (v > 0 && v < 1) { x.strokeStyle = "rgba(" + (gray ? "190,198,208" : "124,192,255") + "," + .9 * (1 - v) + ")"; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, 8 + ease(v) * 70, 0, 7); x.stroke(); } }); }
    /* stop - entry - target bar, low price left */
    function progress(p, sl, be, last, fin, pulse, t) {
      var by = 946, bh = 18, lo = Math.min(E.sl, far), hi = Math.max(E.sl, far), px = function (v) { return M + clamp((v - lo) / (hi - lo)) * CW; }, e = px(E.entry), n = px(p), s = px(E.sl), f = px(far), win = (p - E.entry) * sg >= 0, a = Math.min(e, s), b = Math.abs(e - s), i;
      if (be) { rr(a + 1, by + 1, b - 2, bh - 2, 8); x.save(); x.setLineDash([5, 7]); x.strokeStyle = "rgba(143,152,166,.4)"; x.lineWidth = 2; x.stroke(); x.restore(); }
      x.save(); rr(M, by, CW, bh, 9); x.clip(); if (!be) { x.fillStyle = "rgba(143,152,166,.24)"; x.fillRect(a, by, b, bh); x.save(); x.beginPath(); x.rect(a, by, b, bh); x.clip(); x.strokeStyle = "rgba(255,255,255,.1)"; x.lineWidth = 2; for (i = a - bh; i < a + b; i += 12) { x.beginPath(); x.moveTo(i, by + bh); x.lineTo(i + bh, by); x.stroke(); } x.restore(); }
      var g = x.createLinearGradient(e, 0, f, 0); g.addColorStop(0, "rgba(84,168,255,.14)"); g.addColorStop(1, "rgba(84,168,255,.4)"); x.fillStyle = g; x.fillRect(Math.min(e, f), by, Math.abs(f - e), bh); x.restore();
      x.save(); if (win) { x.shadowColor = BL; x.shadowBlur = 26 + pulse * 40; } x.fillStyle = win ? BL : "rgba(200,206,214,.6)"; rr(Math.min(e, n), by, Math.abs(n - e), bh, n >= W - M - 1 ? [0, 9, 9, 0] : n <= M + 1 ? [9, 0, 0, 9] : 0); x.fill(); x.restore();
      x.fillStyle = "#fff"; x.fillRect(e - 1.5, by - 9, 3, bh + 18); ev.forEach(function (q) { if (q.p && t >= q.t) { x.globalAlpha = q.a; x.fillRect(px(q.p.price) - 1.5, by - 5, 3, bh + 10); x.globalAlpha = 1; } });
      x.save(); x.shadowColor = "rgba(150,205,255,.95)"; x.shadowBlur = 30; x.fillStyle = "#fff"; x.beginPath(); x.arc(n, by + 9, 16, 0, 7); x.fill(); x.restore();
      var pt = fmt(p, d), w = tw(pt.replace(/\d/g, "0"), 25, 600) + 28, b0 = clamp(n - w / 2, M, W - M - w); rr(b0, by - 60, w, 40, 9); x.fillStyle = "#fff"; x.fill(); T(pt, b0 + w / 2, by - 31, 25, "#090d14", "center", 600);
      function lev(k, v, r, al, X, lim) { var w = tw(v, 42, 600), w2 = r ? tw(r, 27, 500) + 14 : 0, X0 = al === "right" ? X - w - w2 : al === "center" ? clamp(X - w / 2, lim[0], Math.max(lim[0], lim[1] - w)) : X; T(k, al === "center" ? X0 + w / 2 : X, by + 66, 25, "rgba(255,255,255,.6)", al); T(v, X0, by + 114, 42, "#fff", "left", 600); if (r) T(r, X0 + w + 14, by + 114, 27, r[0] === "+" ? "#7cc0ff" : "#a3adba", "left", 500); return [X0, X0 + w + w2]; }
      var sv = last ? last.s.price : E.sl, sr = be ? "breakeven" : last ? sR(rOf(E, L, sv), 2).replace(/\.?0+$/, "") + "R" : "−1R", S0 = [last ? "Stop loss, was " + fmt(E.sl, d) : "Stop loss", fmt(sv, d), sr], P0 = tpB ? [tps.length > 1 ? "Take profit " + (tps.indexOf(tpB) + 1) : "Take profit", fmt(tpB, d), sR(rOf(E, L, tpB), 1).replace(/\.0$/, "") + "R"] : null;
      var A0 = L ? S0 : P0, B0 = L ? P0 : S0, l = M, r = W - M; if (A0) l = lev(A0[0], A0[1], A0[2], "left", M)[1] + 44; if (B0) r = lev(B0[0], B0[1], B0[2], "right", W - M)[0] - 44; if (!be) lev("Entry", fmt(E.entry, d), "", "center", e, [l, r]);
    }
    return { draw: draw, dur: DUR, calc: totalR(E, exit), endLab: endLab };
  }
  function bar0(E, F) { return Math.floor(E.open / F) * F; }

  /* ---------- 2. model stats ---------- */
  function modelCard(name, all) {
    return ready().then(function () {
      var cv = canvas(); begin(cv);
      var D = all.slice().sort(function (a, b) { return a.date - b.date; }), n = D.length, rs = D.map(function (t) { return t.r || 0; }), w = D.filter(function (t) { return t.result === "Win"; }), l = D.filter(function (t) { return t.result === "Loss"; }), be = n - w.length - l.length, tot = sum(rs), R = function (a) { return sum(a.map(function (t) { return t.r || 0; })); }, gw = R(w), gl = -R(l), wr = w.length + l.length ? Math.round(w.length / (w.length + l.length) * 100) : null;
      var ys = {}; D.forEach(function (t) { ys[new Date(t.date).getFullYear()] = 1; }); ys = Object.keys(ys);
      header(name, (S.page === "backtest" ? "Backtest  ·  " : "Setup performance  ·  ") + n + " closed trade" + (n === 1 ? "" : "s") + (ys.length === 1 ? " in " + ys[0] : ""), sR(tot, 1), "R", "Total R", { neg: tot < 0 });
      var G = 24, LW = 940, Y1 = 232, H1 = 420, RX = M + LW + G, RW = CW - LW - G, eq = [0]; rs.forEach(function (v) { eq.push(eq[eq.length - 1] + v); });
      panel(M, Y1, LW, H1, "Equity curve in R");
      var mn = Math.min.apply(null, eq), mx = Math.max.apply(null, eq); if (mx - mn < 1) mx = mn + 1; var x0 = M + 28, x1 = M + LW - 90, y0 = Y1 + H1 - 60, y1 = Y1 + 80, ex = function (i) { return x0 + (x1 - x0) * i / n; }, ey = function (v) { return y0 - (v - mn) / (mx - mn) * (y0 - y1); };
      x.save(); x.setLineDash([4, 7]); x.strokeStyle = "rgba(255,255,255,.22)"; x.lineWidth = 2; x.beginPath(); x.moveTo(x0, ey(0)); x.lineTo(x1, ey(0)); x.stroke(); x.restore(); T("0R", M + LW - 28, ey(0) + 8, 22, "rgba(255,255,255,.45)", "right");
      function line() { x.beginPath(); eq.forEach(function (v, i) { if (i) x.lineTo(ex(i), ey(v)); else x.moveTo(ex(i), ey(v)); }); }
      line(); x.lineTo(ex(n), y0 + 10); x.lineTo(x0, y0 + 10); var g = x.createLinearGradient(0, y1, 0, y0 + 10); g.addColorStop(0, "rgba(84,168,255,.30)"); g.addColorStop(1, "rgba(84,168,255,0)"); x.fillStyle = g; x.fill();
      x.save(); line(); x.strokeStyle = BL; x.lineWidth = 5; x.lineJoin = "round"; x.shadowColor = BL; x.shadowBlur = 24; x.stroke(); x.fillStyle = "#fff"; x.beginPath(); x.arc(ex(n), ey(eq[n]), 9, 0, 7); x.fill(); x.restore();
      var pm = "", lx = -999; D.forEach(function (t, i) { var o = new Date(t.date), k = o.getFullYear() + "-" + o.getMonth(); if (k !== pm) { pm = k; if (ex(i) - lx > 54) { T(o.toLocaleDateString("en-GB", { month: "short" }), ex(i), Y1 + H1 - 20, 21, "rgba(255,255,255,.45)"); lx = ex(i); } } });
      panel(RX, Y1, RW, H1, "Win rate" + (be ? ", without breakevens" : "")); var cx = RX + RW / 2, cy = Y1 + 212, a = -Math.PI / 2;
      [[w.length, BL], [l.length, "#59626f"], [be, "#dfe5ee"]].forEach(function (q, i) { if (!q[0]) return; var s = q[0] / n * Math.PI * 2, gap = q[0] === n ? 0 : .03; x.save(); if (!i) { x.shadowColor = BL; x.shadowBlur = 26; } x.strokeStyle = q[1]; x.lineWidth = 24; x.beginPath(); x.arc(cx, cy, 112, a + gap, a + s - gap); x.stroke(); x.restore(); a += s; });
      T(wr == null ? "–" : wr + "%", cx, cy + 24, 84, "#fff", "center");
      var lg = [[w.length + " win" + (w.length === 1 ? "" : "s"), BL], [l.length + " loss" + (l.length === 1 ? "" : "es"), "#7a8494"], [be + " BE", "#dfe5ee"]], lw = sum(lg.map(function (q) { return tw(q[0], 24, 500) + 22; })) + 52, X = cx - lw / 2; lg.forEach(function (q) { x.fillStyle = q[1]; x.beginPath(); x.arc(X + 7, Y1 + H1 - 37, 7, 0, 7); x.fill(); X += 22 + T(q[0], X + 22, Y1 + H1 - 28, 24, "rgba(255,255,255,.85)", "left", 500) + 26; });
      var Y2 = Y1 + H1 + G, H2 = 150, t5 = (CW - G * 4) / 5;
      [["Average win", w.length ? sR(gw / w.length, 1) + "R" : "–"], ["Average loss", l.length ? sR(-gl / l.length, 1) + "R" : "–"], ["Average per trade", sR(tot / n, 2) + "R"], ["Profit factor", gl > 0 ? (gw / gl).toFixed(2) : "–"], ["Best trade", sR(Math.max.apply(null, rs), 1) + "R"]].forEach(function (q, i) { var X = M + i * (t5 + G); panel(X, Y2, t5, H2); T(q[0], X + 24, Y2 + 48, 24, "rgba(255,255,255,.6)"); T(q[1], X + 24, Y2 + 112, 60); });
      var Y3 = Y2 + H2 + G, H3 = 240; panel(M, Y3, LW, H3, "Every trade");
      var up = Math.max(.5, Math.max.apply(null, rs)), dn = Math.max(.5, -Math.min.apply(null, rs)), u = 136 / (up + dn), b0 = Y3 + 76 + up * u, gp = n > 60 ? 3 : 6, bw = Math.min(60, (LW - 56 - gp * (n - 1)) / n); x.fillStyle = "rgba(255,255,255,.14)"; x.fillRect(M + 28, b0, LW - 56, 1);
      rs.forEach(function (v, i) { var X = M + 28 + i * (bw + gp), r = Math.min(4, bw / 2); if (v > 0) { x.save(); x.shadowColor = BL; x.shadowBlur = 14; x.fillStyle = BL; var h = Math.max(4, v * u); rr(X, b0 - h, bw, h, [r, r, 0, 0]); x.fill(); x.restore(); } else if (v < 0) { x.fillStyle = "rgba(143,152,166,.6)"; rr(X, b0 + 2, bw, Math.max(4, -v * u), [0, 0, r, r]); x.fill(); } else { x.fillStyle = "rgba(255,255,255,.55)"; x.fillRect(X, b0 - 1, bw, 3); } });
      panel(RX, Y3, RW, H3, "Long and short"); var sd = ["Long", "Short"].map(function (k) { var q = D.filter(function (t) { return isL(t) === (k === "Long"); }); return { k: k, n: q.length, w: q.filter(function (t) { return t.result === "Win"; }).length, l: q.filter(function (t) { return t.result === "Loss"; }).length, r: R(q) }; }), sm = Math.max(Math.abs(sd[0].r), Math.abs(sd[1].r), .01);
      sd.forEach(function (q, i) { var y = Y3 + 100 + i * 74, dl = q.w + q.l; T(q.k, RX + 28, y + 4, 27, "#fff", "left", 600); T(q.n + " trade" + (q.n === 1 ? "" : "s") + (dl ? ", " + Math.round(q.w / dl * 100) + "% wins" : ""), RX + 120, y + 4, 23, "rgba(255,255,255,.55)"); T(sR(q.r, 1) + "R", RX + RW - 28, y + 4, 27, q.r < 0 ? "#a3adba" : "#7cc0ff", "right", 600); rr(RX + 28, y + 20, RW - 56, 10, 5); x.fillStyle = "rgba(143,152,166,.24)"; x.fill(); if (q.r) { rr(RX + 28, y + 20, Math.max(10, (RW - 56) * Math.abs(q.r) / sm), 10, 5); x.fillStyle = q.r < 0 ? GR : BL; x.fill(); } });
      footer(dd(Date.now()) + " " + new Date().getFullYear()); return cv;
    });
  }

  /* ---------- 3. weekly levels ---------- */
  function levelsCard(o) { /* o: coin, week (ms), tf, levels [{p,to,t}] */
    var sym = bsym(o.coin), TF = TFM[o.tf] || TFM["240"], now = Date.now();
    return Promise.all([candles(sym, o.tf, now - 66 * TF, now), ready()]).then(function (z) {
      var A = z[0], cv = canvas(); if (!A.length) throw new Error("No Bybit chart for " + sym + "."); begin(cv);
      var n = A.length, p = A[n - 1][4], d = decs(p), Z = o.levels.filter(function (l) { return l.to; }).map(function (l) { return { p: Math.min(l.p, l.to), to: Math.max(l.p, l.to), t: l.t }; }), L = o.levels.filter(function (l) { return !l.to; });
      header(o.coin + " key levels", "Week of " + dd(o.week), fmt(p, d), "", "Price now", { glow: .4 });
      var ps = [p]; o.levels.forEach(function (l) { ps.push(l.p); if (l.to) ps.push(l.to); }); var hi = Math.max.apply(null, ps), lo = Math.min.apply(null, ps), pad = (hi - lo) * .35 || p * .02, mn = Math.max(lo - pad, Math.min(lo, Math.min.apply(null, A.map(function (c) { return c[3]; })))), mx = Math.min(hi + pad, Math.max(hi, Math.max.apply(null, A.map(function (c) { return c[2]; }))));
      var tags = [tag("px", { v: p })]; L.forEach(function (l) { tags.push(l.p > p ? tag("en", { k: "", v: l.p }) : tag("tp", { k: "", v: l.p })); }); Z.forEach(function (l) { tags.push(tag("dim", { v: l.p }), tag("dim", { v: l.to })); });
      chart({ A: A, TF: TF, from: -1, to: n + 17, mn: mn, mx: mx, d: d, name: sym + " · " + TFN[o.tf], CH: 700, tags: tags,
        under: function (q) { Z.forEach(function (l) { var g = x.createLinearGradient(q.X, 0, q.R, 0); g.addColorStop(0, "rgba(84,168,255,.05)"); g.addColorStop(1, "rgba(84,168,255,.30)"); x.fillStyle = g; x.fillRect(q.X, q.cy(l.to), q.pw, q.cy(l.p) - q.cy(l.to)); }); },
        over: function (q) {
          var used = []; function lab(s, y) { if (!s) return; var g = 0; while (g++ < 6 && used.some(function (v) { return Math.abs(v - y) < 27; })) y += 28; used.push(y); TH(s, q.R - 18, y, 23, "rgba(255,255,255,.9)", "right"); }
          L.forEach(function (l) { hline(q, l.p, null, null, l.p > p ? "rgba(232,237,245,.55)" : "rgba(84,168,255,.75)"); }); hline(q, p, null, null, "rgba(124,192,255,.75)", [4, 7]);
          Z.map(function (l) { return [l.t, (q.cy(l.p) + q.cy(l.to)) / 2 + 8]; }).concat(L.map(function (l) { return [l.t, q.cy(l.p) - 10]; })).sort(function (a, b) { return a[1] - b[1]; }).forEach(function (l) { lab(l[0], l[1]); });
        } });
      var up = L.filter(function (l) { return l.p > p; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 2), dn = L.filter(function (l) { return l.p <= p; }).sort(function (a, b) { return b.p - a.p; }).slice(0, 2), zn = Z.slice().sort(function (a, b) { return Math.abs(a.p - p) - Math.abs(b.p - p); })[0], S3 = [], j = function (a) { return a.map(function (l) { return fmt(l.p, d); }).join(" / "); };
      if (up.length) S3.push(["Above price", j(up)]); if (dn.length) S3.push(["Below price", j(dn)]); if (zn) S3.push([zn.t || "Zone", fmt(zn.p, d) + " to " + fmt(zn.to, d)]);
      S3.forEach(function (q, i) { var X = M + i * CW / S3.length; T(q[0], X, 1000, 25, "rgba(255,255,255,.6)"); T(q[1], X, 1052, 42, "#fff", "left", 600); });
      footer(dd(now) + " " + new Date(now).getFullYear()); return cv;
    });
  }

  /* ---------- windows ---------- */
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function shell(title, extra, body) { var m = XP.modal('<div class="xph"><b>' + title + "</b>" + (extra || "") + '<button class="xpx" data-xp="close" aria-label="Close">✕</button></div>' + body); m.querySelector(".xpp").classList.add("xym", "xyo"); return m; }
  function fail(m, e) { var w = m.querySelector(".xpimg"); w.innerHTML = '<p class="jempty"></p>'; w.firstChild.textContent = e && e.message || "Could not make this. Try again."; }
  function loc(ms) { var d = new Date(ms); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + "T" + hm(ms); }
  function saveFile(blob, name, b) { var f = new File([blob], name, { type: blob.type }); if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(function () {}); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 6e4); }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(new Error("The video maker did not load. Check your connection.")); }; document.head.appendChild(s); }); }
  function needVX() { return window.VX ? Promise.resolve() : script("lib/mp4-muxer.js").then(function () { return script("lib/video-export.js"); }); }

  function replayUI(t) {
    var m = shell("Trade replay", "", '<div class="xpimg"><p class="jempty">Loading candles…</p></div><div class="xcw" hidden></div><div class="xpa"><button class="sm ghost" data-xc="play" disabled>Play again</button><button class="sm ghost" data-xc="img" disabled>Copy closing card</button><button class="sm" data-xc="vid" disabled>Save video</button></div><details class="xce"><summary>Prices and times</summary><div class="xcf"></div><p class="xpn">Changes here are only for this video. Send Claude your partials and stop moves to save them in the journal.</p><div class="xpa"><button class="sm ghost" data-xc="apply">Update replay</button></div></details>');
    var cv = canvas(), R = null, P = null, t0 = 0, busy = false, name = (t.sym + "-" + (t.dir || "long") + "-replay").toLowerCase(), form = m.querySelector(".xcf"), note = m.querySelector(".xcw");
    cv.style.cssText = "display:block;width:100%;border-radius:14px";
    function dis(v) { [].forEach.call(m.querySelectorAll("[data-xc]"), function (b) { b.disabled = v; }); }
    function loop() { if (!m.isConnected || !R || busy) return; var s = (performance.now() - t0) / 1000; R.draw(cv, s); if (s < R.dur) requestAnimationFrame(loop); }
    function play() { t0 = performance.now(); requestAnimationFrame(loop); }
    function row(k, o, pct) { return '<div class="xcr" data-k="' + k + '"><span>' + { partial: "Partial", move: "SL moved to", close: "Closed" }[k] + '</span><input type="number" step="any" placeholder="Price" aria-label="Price" value="' + (o && o.price ? +(+o.price).toPrecision(8) : "") + '">' + (pct ? '<input type="number" min="1" max="100" placeholder="%" aria-label="Percent closed" value="' + (o && o.pct || "") + '">' : "<i></i>") + '<input type="datetime-local" aria-label="Time" value="' + (o && o.ts ? loc(o.ts) : "") + '"></div>'; }
    function fill() { form.innerHTML = P.partials.map(function (q) { return row("partial", q, 1); }).join("") + row("partial", null, 1) + P.moves.map(function (q) { return row("move", q); }).join("") + row("move", null) + (P.done ? row("close", { price: P.exit, ts: P.close }) : ""); }
    function read() { P.partials = []; P.moves = []; var bad = "";
      [].forEach.call(form.querySelectorAll(".xcr"), function (r) { var i = r.querySelectorAll("input"), k = r.dataset.k, pr = +i[0].value, ts = new Date(i[i.length - 1].value).getTime(); if (!pr && k !== "close") return; if (!pr || !ts || (k === "partial" && !+i[1].value)) { bad = "Every row needs a price" + (k === "partial" ? ", a percent" : "") + " and a time."; return; } if (ts < P.open - 6e4) bad = "A time is before the entry (" + dd(P.open) + ", " + hm(P.open) + ")."; if (ts > Date.now()) bad = "A time is in the future."; ts = Math.max(ts, P.open); if (k === "partial") P.partials.push({ price: pr, pct: +i[1].value, ts: ts }); else if (k === "move") P.moves.push({ price: pr, ts: ts }); else { P.exit = pr; P.close = ts; } });
      if (!bad && sum(P.partials.map(function (q) { return q.pct; })) > 100) bad = "The partials add up to more than 100%."; P.guess = []; P.lost = false; return bad; }
    function say(s) { note.hidden = !s; note.textContent = s; }
    function make() { dis(true); return build(P).then(function (o) { if (!m.isConnected) return; R = o; var w = m.querySelector(".xpimg"); w.innerHTML = ""; w.appendChild(cv); dis(false); var s = [];
      if (P.done && P.r != null && Math.abs(o.calc - P.r) > .15) s.push("Your journal says " + r2(P.r) + "R, but these prices add up to " + r2(o.calc) + "R. Check them under Prices and times.");
      if (P.lost) s.push("I couldn't find when this trade closed, so set the exit time under Prices and times."); else if (P.guess.length) s.push("Read from the chart, not from your journal: " + P.guess.filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ") + "."); say(s.join(" ")); play(); }); }
    m.addEventListener("click", function (e) {
      var b = e.target.closest("[data-xc]"); if (!b || b.disabled) return; var k = b.dataset.xc;
      if (k === "play") play(); else if (k === "img") { var c = canvas(); R.draw(c, R.dur); XP.copyCv(c, b, name.replace("replay", "closed")); }
      else if (k === "apply") { var bad = read(); if (bad) return say(bad); if (P.done && P.exit) P.r = +totalR(P, P.exit).toFixed(2); m.querySelector(".xce").open = false; sorted(P); make().catch(function (e) { fail(m, e); m.querySelector('[data-xc="apply"]').disabled = false; }); }
      else if (k === "vid") { busy = true; dis(true); var vc = canvas(); b.textContent = "Making video… 0%"; needVX().then(function () { return VX.make({ canvas: vc, draw: function (s) { R.draw(vc, s); }, dur: R.dur, fps: 60, onProgress: function (p) { b.textContent = "Making video… " + Math.round(p * 100) + "%"; }, isCancelled: function () { return !m.isConnected; } }); }).then(function (o) { if (!o || !m.isConnected) return; b.textContent = "✓ Saved"; return saveFile(o.blob, name + "." + o.ext); }).catch(function (e) { say(e && e.message || "The video could not be made in this browser."); }).then(function () { busy = false; dis(false); setTimeout(function () { if (!busy) b.textContent = "Save video"; }, 2500); }); }
    });
    plan(t).then(function (p) { P = p; fill(); return make(); }).catch(function (e) { fail(m, e); if (P) { m.querySelector('[data-xc="apply"]').disabled = false; } });
  }

  function still(m, name) { var cv = null; m.addEventListener("click", function (e) { var b = e.target.closest("[data-xc]"); if (!b || !cv) return; if (b.dataset.xc === "img") XP.copyCv(cv, b, name()); else if (b.dataset.xc === "save") XP.saveCv(cv, b, name()); });
    return function (pr) { cv = null; m.querySelector(".xpimg").innerHTML = '<p class="jempty">Making image…</p>'; var mine = still.k = {}; pr.then(function (c) { if (still.k !== mine || !m.isConnected) return; cv = c; var i = new Image(); i.alt = name(); i.src = c.toDataURL("image/jpeg", .9); var w = m.querySelector(".xpimg"); w.innerHTML = ""; w.appendChild(i); }).catch(function (e) { if (still.k === mine) fail(m, e); }); }; }
  var BTNS = '<div class="xpa"><button class="sm ghost" data-xc="save">Save / share</button><button class="sm" data-xc="img">Copy image</button></div><p class="xpn">Copy, then paste it into a new post on X.</p>';

  function modelUI(k) {
    var G = {}; JL().filter(function (t) { return t.result !== "Still open"; }).forEach(function (t) { mods(t).forEach(function (q) { (G[q] = G[q] || []).push(t); }); }); var L = Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; });
    if (!L.length) return shell("Model stats", "", '<p class="jempty">No closed trades with a model yet.</p>'); if (L.indexOf(k) < 0) k = L[0];
    var m = shell("Model stats", '<select class="xyy xcs" aria-label="Model">' + L.map(function (q) { return "<option" + (q === k ? " selected" : "") + ">" + E(q) + "</option>"; }).join("") + "</select>", '<div class="xpimg"></div>' + BTNS), show = still(m, function () { return k.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-stats"; });
    m.querySelector("select").addEventListener("change", function () { k = this.value; show(modelCard(k, G[k])); }); show(modelCard(k, G[k]));
  }

  function monday() { var d = new Date(); d.setHours(12, 0, 0, 0); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() + (w >= 5 ? 7 - w : -w)); return +d; } /* at the weekend: the week ahead */
  function levelsUI() {
    var m = shell("Weekly levels", '<select class="xyy xcs" aria-label="Coin"></select>', '<div class="xpimg"><p class="jempty">Loading levels…</p></div>' + BTNS + '<details class="xce"><summary>Edit levels</summary><div class="xcf"></div><p class="xpn">For a zone, type both prices, such as 47270-47840. Changes are kept on this device.</p><div class="xpa"><button class="sm ghost" data-xl="apply">Update card</button></div></details>');
    var sel = m.querySelector("select"), form = m.querySelector(".xcf"), D = {}, wk = monday(), cur = "", show = still(m, function () { return cur.toLowerCase() + "-weekly-levels"; });
    function mineK() { return "xc.levels." + loc(wk).slice(0, 10); } function mine() { try { return JSON.parse(localStorage.getItem(mineK()) || "{}"); } catch (e) { return {}; } }
    function row(l) { return '<div class="xcl"><input placeholder="Price or zone" aria-label="Price or zone" value="' + (l ? l.p + (l.to ? "-" + l.to : "") : "") + '"><input placeholder="Name, such as Tuesday\'s high" aria-label="Name" maxlength="34" value="' + E(l && l.t || "") + '"></div>'; }
    function pick(k) { cur = k; var o = D[k] || { levels: [] }; form.innerHTML = '<div class="xcl"><input class="xcc" placeholder="Coin" aria-label="Coin" value="' + E(k) + '"><select class="xct" aria-label="Timeframe">' + ["60", "240", "720", "D"].map(function (f) { return '<option value="' + f + '"' + (f === (o.tf || "240") ? " selected" : "") + ">" + TFN[f] + "</option>"; }).join("") + "</select></div>" + o.levels.map(row).join("") + row() + row(); if (o.levels.length) show(levelsCard({ coin: k, week: wk, tf: o.tf || "240", levels: o.levels })); else { m.querySelector(".xpimg").innerHTML = '<p class="jempty">No levels for this week yet. Add them under Edit levels, or send them to Claude.</p>'; m.querySelector(".xce").open = true; } }
    function opts() { var L = Object.keys(D); sel.innerHTML = L.map(function (k) { return "<option" + (k === cur ? " selected" : "") + ">" + E(k) + "</option>"; }).join(""); sel.hidden = !L.length; }
    sel.addEventListener("change", function () { pick(sel.value); });
    m.querySelector('[data-xl="apply"]').addEventListener("click", function () {
      var k = m.querySelector(".xcc").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""), L = []; if (!k) return m.querySelector(".xcc").focus();
      [].forEach.call(form.querySelectorAll(".xcl"), function (r) { var i = r.querySelectorAll("input"); if (i.length < 2) return; var v = i[0].value.replace(/[,\s]/g, "").match(/^([\d.]+)(?:[-–]([\d.]+))?$/); if (v && +v[1]) { var o = { p: +v[1], t: i[1].value.trim() }; if (+v[2]) o.to = +v[2]; L.push(o); } }); if (!L.length) return;
      D[k] = { tf: m.querySelector(".xct").value, levels: L }; var s = mine(); s[k] = D[k]; try { localStorage.setItem(mineK(), JSON.stringify(s)); } catch (e) {} cur = k; opts(); m.querySelector(".xce").open = false; pick(k);
    });
    fetch("data/levels.json?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) {
      if (!m.isConnected) return; if (j.week === loc(wk).slice(0, 10)) D = j.coins || {}; Object.assign(D, mine()); var L = Object.keys(D); cur = L[0] || "BTC"; opts(); pick(cur);
    });
  }

  return { run: function (a, v) { if (a === "replay") replayUI(v); else if (a === "model") modelUI(v); else if (a === "levels") levelsUI(); }, plan: plan, build: build, modelCard: modelCard, levelsCard: levelsCard };
})();
