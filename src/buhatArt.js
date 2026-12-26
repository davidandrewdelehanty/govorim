// Every picture in «Бухать», painted square by square into arrays of colour.
// A pixel is 0xAABBGGRR; 0 is see-through, and alpha FE means "gives off light",
// which distance and night don't darken.
var hues = {};
export function ink(hex) {
  if (hex in hues) return hues[hex];
  var glow = hex[hex.length - 1] === "*", n = parseInt(hex.slice(1, 7), 16);
  return (hues[hex] = (((glow ? 254 : 255) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0);
}
export function pic(w, h, draw) {
  var px = new Uint32Array(w * h), p = { w: w, h: h, px: px };
  p.box = function (x, y, bw, bh, c) {
    var v = c ? ink(c) : 0;
    x = Math.round(x); y = Math.round(y); bw = Math.round(bw); bh = Math.round(bh);
    for (var j = Math.max(0, y); j < Math.min(h, y + bh); j++) for (var i = Math.max(0, x); i < Math.min(w, x + bw); i++) px[j * w + i] = v;
  };
  p.oval = function (cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) { var k = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + .4) * (ry + .4))))); p.box(cx - k, cy + y, k * 2 + 1, 1, c); }
  };
  // a shape narrowing from half-width a at the bottom to b at the top
  p.taper = function (cx, y, th, a, b, c) { for (var i = 0; i < th; i++) { var k = b + (a - b) * i / (th - 1 || 1); p.box(cx - k, y + i, k * 2 + 1, 1, c); } };
  // an onion dome sitting on y, striped if two colours are given
  p.onion = function (cx, y, r, c, c2) {
    var tall = Math.round(r * 2.3);
    for (var i = 0; i < tall; i++) {
      var f = i / tall, k = f < .62 ? r * (.72 + .28 * Math.sin(Math.min(1, f / .5) * Math.PI)) * (f < .3 ? 1 : 1 - (f - .3) * 1.1) : r * .62 * Math.pow(1 - (f - .62) / .38, 1.6);
      for (var x = -Math.round(k); x <= Math.round(k); x++) p.box(cx + x, y - i, 1, 1, c2 && ((x + i + 90) >> 1) % 3 === 0 ? c2 : x < -k * .45 ? c2 || c : c);
    }
    p.box(cx, y - tall - 4, 1, 5, "#e8c34a"); p.box(cx - 1, y - tall - 3, 3, 1, "#e8c34a");
  };
  draw(p);
  return p;
}

// ── Walls: a tile is one bay wide (4 m) and one storey high (3.8 m) ──────────
var T = 24;
function tiles(wall, trim, dark, lit, o) {
  o = o || {};
  var one = function (kind) {
    return pic(T, T, function (p) {
      p.box(0, 0, T, T, wall);
      if (o.brick) for (var y = 0; y < T; y += 3) { p.box(0, y, T, 1, o.brick); for (var x = (y / 3 % 2) * 3; x < T; x += 6) p.box(x, y, 1, 3, o.brick); }
      if (kind === "top") { p.box(0, 0, T, 5, trim); p.box(0, 5, T, 2, dark); for (var d = 1; d < T; d += 4) p.box(d, 8, 2, 3, trim); if (o.string) for (var q = 1; q < T; q += 4) p.box(q, 1, 2, 2, "#ffe7a0*"); return; }
      if (kind === "ground") {
        p.box(0, 0, T, 3, trim); p.box(3, 5, 18, 19, trim);
        p.box(4, 6, 16, 18, o.shop || "#ffdf9a*"); p.box(4, 14, 16, 1, trim); p.box(11, 6, 2, 18, trim);
        p.box(5, 17, 4, 7, "#8a5a3a*"); p.box(15, 18, 3, 6, "#a8483a*");
        return;
      }
      var glass = kind === "lit" ? lit : dark;
      if (o.arch) { p.oval(12, 9, 6, 6, trim); p.box(6, 9, 13, 13, trim); p.oval(12, 9, 4, 4, glass); p.box(8, 9, 9, 12, glass); }
      else { p.box(6, 4, 12, 17, trim); p.box(7, 5, 10, 14, glass); }
      p.box(12, 5, 1, 15, trim); p.box(7, 12, 10, 1, trim); p.box(5, 21, 14, 1, trim);
      if (o.pilaster) { p.box(0, 0, 3, T, trim); p.box(1, 0, 1, T, dark); }
      if (o.string) { for (var s = 1; s < T; s += 4) p.box(s, 0, 1, 1, "#ffe7a0*"); for (var v = 2; v < T; v += 5) p.box(0, v, 1, 1, "#ffd98a*"); }
    });
  };
  return { dark: one("dark"), lit: one("lit"), ground: one("ground"), top: one("top"), share: o.share || 35 };
}
var NIGHT = "#1c2436", WARM = "#ffd27a*", COOL = "#ffe9b8*";
var LOOKS = {
  x: [tiles("#a89272", "#d8c8a8", NIGHT, WARM), tiles("#8f7f8c", "#c8bcc4", NIGHT, COOL, { pilaster: 1 }), tiles("#b58f5c", "#ead8ac", NIGHT, WARM, { arch: 1 }), tiles("#7f8a80", "#c4ccbc", NIGHT, WARM), tiles("#a87464", "#e4cdb8", NIGHT, COOL, { pilaster: 1 })],
  gum: tiles("#c9ae86", "#f0dfba", "#5a4a3a", "#ffdc8c*", { arch: 1, string: 1, share: 70, pilaster: 1 }),
  mus: tiles("#7d2a22", "#e8dccb", NIGHT, WARM, { arch: 1, brick: "#5f1d18", share: 25, shop: "#5a1c18" }),
  kaz: tiles("#b5483e", "#f4ead8", NIGHT, WARM, { arch: 1, share: 40, shop: "#7a2c26" }),
  gate: tiles("#a5332a", "#f1e6d4", NIGHT, WARM, { arch: 1, share: 20, shop: "#7a231d" }),
  mos: tiles("#9c937f", "#d2c9b2", NIGHT, WARM, { pilaster: 1, share: 45 }),
  met: tiles("#cdbd98", "#efe6cc", NIGHT, WARM, { arch: 1, share: 50 }),
  mal: tiles("#d0a457", "#f6ead0", NIGHT, WARM, { pilaster: 1, share: 30 }),
  big: tiles("#d3a77e", "#fbf0dc", "#4a3a34", WARM, { arch: 1, share: 35, shop: "#b98a62" }),
  ramt: tiles("#cfae84", "#f4e8cf", NIGHT, WARM, { pilaster: 1, share: 40 }),
  dom: tiles("#7fa394", "#f2f0e4", NIGHT, WARM, { pilaster: 1, share: 45 }),
  std: tiles("#bfa88c", "#e8d8bc", NIGHT, WARM, { arch: 1, share: 20, shop: "#4a3f36" }),
  tsum: tiles("#94887c", "#cfc4b2", NIGHT, "#fff0c8*", { pilaster: 1, share: 65 }),
  ars: tiles("#d2b05c", "#f6ecd0", NIGHT, WARM, { arch: 1, share: 15 }),
  pal: tiles("#d2b05c", "#f6ecd0", NIGHT, WARM, { pilaster: 1, share: 25 }),
};
var BRICK = pic(T, T, function (p) { p.box(0, 0, T, T, "#8a3026"); for (var y = 0; y < T; y += 3) { p.box(0, y, T, 1, "#6a221b"); for (var x = (y / 3 % 2) * 3; x < T; x += 6) p.box(x, y, 1, 3, "#6a221b"); } });
var VAULT = pic(T, T, function (p) { p.box(0, 0, T, T, "#cdbfa8"); for (var y = 0; y < T; y += 8) { p.box(0, y, T, 1, "#a89a84"); p.box((y % 16 ? 6 : 14), y, 1, 8, "#a89a84"); } });
var LETTERS = { "Л": ["01111", "01001", "01001", "01001", "11001"], "Е": ["11111", "10000", "11110", "10000", "11111"], "Н": ["10001", "10001", "11111", "10001", "10001"], "И": ["10001", "10011", "10101", "11001", "10001"] };

var mod = function (a, b) { return a - Math.floor(a / b) * b; };
var hash = function (a, b, c) { var n = (a * 374761393 + b * 668265263 + c * 982451653) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) % 100; };
var tileAt = function (t, u, v) { return t.px[Math.min(T - 1, v * T | 0) * T + Math.min(T - 1, u * T | 0)]; };

// The colour of a wall `z` metres up and `u` metres along.
export function wallColour(s, u, z) {
  var look = s.look, h = s.h;
  if (look === "wall") {                                             // Кремль: swallow-tail merlons
    if (z > h - 2.4) { var m = mod(u, 3); if (m > 1.9) return 0; if (z > h - .8 && Math.abs(m - .95) < (z - h + .8) * .6) return 0; }
    if (z > h - 2.7 && z < h - 2.4) return ink("#e0d2b8");
    return tileAt(BRICK, mod(u, 2) / 2, mod(-z, 2) / 2);
  }
  if (look === "fence") return z > 1 || z < .12 || mod(u, 2) < .1 ? ink("#aab2bc") : mod(u, .4) < .12 ? ink("#8a929c") : 0;
  if (look === "vault") return tileAt(VAULT, mod(u, 3) / 3, mod(-z, 3) / 3);
  if (look === "spas" || look === "nik" || look === "sen" || look === "ugl") {
    var mid = Math.abs(u - s.len / 2);
    if (z > h - 1.2) return ink("#e8dcc4");
    if (s.len > 11 && look !== "ugl" && z < 8 && mid < 3 && Math.hypot(mid, Math.max(0, z - 5)) < 3) return ink(mid < 2.3 && z < 7.2 ? "#2a1a16" : "#e8dcc4");
    if (z > h * .55 && z < h * .55 + 3 && mod(u, 3.4) > 1.2 && mod(u, 3.4) < 2.2) return ink("#241612");
    return tileAt(BRICK, mod(u, 2) / 2, mod(-z, 2) / 2);
  }
  if (look === "lenin") {
    if (s.len > 24 && h > 5 && h < 10 && z > h - 2.4 && z < h - .6) {      // the name over the door
      var along = u - (s.len / 2 - 4.5), k = Math.floor(along / 1.8), col = Math.floor(mod(along, 1.8) / .3), line = Math.floor((h - .7 - z) / .34);
      if (k >= 0 && k < 5 && col < 5 && line >= 0 && line < 5 && LETTERS["ЛЕНИН"[k]][line][col] === "1") return ink("#f0c0b0*");
    }
    return ink(z > h - .5 ? "#a04038" : mod(z, 1.6) < .12 || mod(u + Math.floor(z / 1.6) * 1.5, 3) < .1 ? "#3a1210" : z < h * .45 ? "#6a2420" : "#823028");
  }
  if (look === "bas") {
    if (z > h - 1.5) return ink(mod(u, 2) < 1 ? "#e8dcc4" : "#3f7a4a");
    if (z < 6 && mod(u, 5) > 1.2 && mod(u, 5) < 3.8) return ink(Math.hypot(mod(u, 5) - 2.5, Math.max(0, z - 3.6)) < 1.3 ? "#2a1a16" : "#f0e4cc");
    if (z > 7 && z < 8) return ink(mod(u, 1.4) < .7 ? "#d8b23a" : "#3f7a4a");
    return tileAt(BRICK, mod(u, 2) / 2, mod(-z, 2) / 2);
  }
  if (look === "lob") return ink(z > h - .4 ? "#f4f0e6" : mod(u, 2) < .15 || mod(z, 1) < .1 ? "#a8a294" : "#d8d2c2");
  if (look === "portico") {                                          // eight white columns
    var g = s.len / 8, c = mod(u, g) - g / 2, side = Math.abs(u - s.len / 2);
    if (z < 1.8) return ink(mod(z, .45) < .12 ? "#a89a86" : "#e0d4be");
    if (z < 17) { if (Math.abs(c) < 1.05) return ink(z > 16 || z < 2.4 ? "#fffaf0*" : c < -.5 ? "#d8c8ae" : c > .6 ? "#e6d8c0" : "#fff4e0*"); if (z < 8 && Math.abs(c) > g / 2 - 1.2) return ink("#ffcf7a*"); return ink("#9a6a48"); }
    if (z < 20) return ink(z < 17.4 || z > 19.5 ? "#fffaf0*" : "#f0dfc2");
    if (z < 26.5) { var edge = (s.len / 2) * (1 - (z - 20) / 6.5); return side < edge - 1.6 ? ink(hash(Math.floor(u), Math.floor(z * 1.3), 5) < 30 && side < edge - 4 ? "#fff4dc" : "#d8b088") : side < edge ? ink("#fffaf0*") : ink("#c89a72"); }
  }
  var set = LOOKS[look] || LOOKS.x; if (set.length) set = set[s.seed % set.length]; if (look === "portico") set = LOOKS.big;
  var bay = Math.floor(u / 4), level = Math.floor(z / 3.8), tile = z > h - 2 ? set.top : level === 0 ? set.ground : hash(bay, level, s.seed) < set.share ? set.lit : set.dark;
  return tileAt(tile, u / 4 - bay, z > h - 2 ? (h - z) / 2 : 1 - (z / 3.8 - level));
}

// ── Spires, statues, trees: pictures that always face you ───────────────────
var star = function (p, x, y) { p.box(x, y - 3, 1, 7, "#ff4038*"); p.box(x - 3, y - 1, 7, 1, "#ff4038*"); p.box(x - 1, y - 2, 3, 4, "#ff6a5a*"); p.box(x - 2, y + 2, 1, 2, "#ff4038*"); p.box(x + 2, y + 2, 1, 2, "#ff4038*"); };
var fir = function (lights) {
  return pic(36, 72, function (p) {
    p.box(16, 62, 4, 10, "#3a2616");
    for (var i = 0; i < 6; i++) p.taper(18, 6 + i * 9, 14, 5 + i * 2.2, 1 + i, i % 2 ? "#234f46" : "#2c5f54");
    for (var n = 0; n < 16; n++) p.box(18 + ((n * 7) % 21 - 10) * (n + 4) / 20, 12 + n * 3, 3, 1, "#dfeaf2");
    if (lights) { for (var m = 0; m < 26; m++) p.box(18 + ((m * 11) % 27 - 13) * (m + 4) / 32, 11 + m * 2, 1, 1, ["#ff5a4f*", "#ffd23f*", "#7fd0ff*", "#ff9ae0*"][m % 4]); star(p, 18, 5); }
  });
};
export var ART = {
  spas: pic(46, 96, function (p) {
    p.box(8, 66, 31, 30, "#8a3026"); p.box(8, 66, 31, 2, "#efe4cc"); p.box(8, 92, 31, 2, "#efe4cc");
    for (var i = 9; i < 38; i += 5) p.box(i, 60, 3, 6, "#efe4cc");
    p.oval(23, 80, 10, 10, "#e8c34a"); p.oval(23, 80, 8, 8, "#101418"); p.oval(23, 80, 1, 1, "#ffe08a*");
    [[23, 73], [23, 86], [16, 80], [29, 80], [19, 75], [27, 75], [19, 85], [27, 85]].forEach(function (d) { p.box(d[0], d[1], 1, 1, "#ffe08a*"); });
    p.box(23, 75, 1, 6, "#ffe08a*"); p.box(23, 80, 5, 1, "#ffe08a*");
    p.box(12, 50, 23, 12, "#8a3026"); for (var j = 14; j < 33; j += 5) p.box(j, 52, 3, 9, "#efe4cc"); p.box(12, 48, 23, 2, "#efe4cc");
    p.taper(23, 14, 34, 10, 1, "#2f6b4a"); p.taper(22, 16, 32, 5, 0, "#3f8a5e"); star(p, 23, 8);
  }),
  nik: pic(40, 90, function (p) {
    p.box(6, 70, 29, 20, "#8a3026"); p.box(6, 68, 29, 2, "#f4ecdc");
    for (var i = 7; i < 34; i += 5) { p.taper(i + 1, 60, 9, 2, 0, "#f4ecdc"); }
    p.box(10, 46, 21, 22, "#f4ecdc"); for (var j = 12; j < 30; j += 5) { p.box(j, 50, 3, 16, "#8a3026"); p.box(j + 1, 52, 1, 12, "#1c1210"); }
    p.taper(20, 12, 34, 9, 0, "#f0e8d8"); for (var s = 0; s < 8; s++) p.box(20 - s, 16 + s * 4, 1, 3, "#c8bca4"); star(p, 20, 7);
  }),
  sen: pic(24, 34, function (p) { p.box(5, 24, 14, 10, "#8a3026"); p.taper(12, 5, 20, 8, 0, "#2f6b4a"); p.taper(11, 7, 17, 3, 0, "#3f8a5e"); p.box(12, 0, 1, 6, "#e8c34a"); p.box(13, 1, 4, 3, "#e8c34a"); }),
  ugl: pic(36, 52, function (p) { p.box(3, 38, 30, 14, "#8a3026"); p.box(3, 37, 30, 1, "#efe4cc"); p.box(10, 24, 16, 14, "#7a2a22"); p.box(12, 27, 3, 8, "#1c1210"); p.box(20, 27, 3, 8, "#1c1210"); p.taper(18, 4, 21, 10, 0, "#2f6b4a"); p.box(18, 0, 1, 5, "#e8c34a"); }),
  bas: pic(100, 104, function (p) {
    var drum = function (x, y, w, h) { p.box(x - w, y, w * 2 + 1, h, "#a03a2c"); p.box(x - w, y, w * 2 + 1, 2, "#f2e6cc"); p.box(x - w, y + h - 2, w * 2 + 1, 2, "#4a8a56"); for (var i = -w + 2; i < w - 1; i += 4) { p.box(x + i, y + 4, 2, h - 8, "#f2e6cc"); p.box(x + i, y + 6, 1, h - 11, "#241612"); } };
    p.box(6, 84, 88, 20, "#a03a2c"); for (var k = 6; k < 94; k += 8) { p.oval(k + 4, 86, 3, 3, "#f2e6cc"); p.oval(k + 4, 87, 2, 2, "#3f7a4a"); }
    drum(50, 44, 9, 42); p.taper(50, 14, 32, 10, 2, "#b5483a"); for (var z = 0; z < 7; z++) p.box(50 - z, 18 + z * 4, z * 2 + 1, 1, "#e8c34a"); p.onion(50, 14, 4, "#e8c34a", "#fff0a0");
    drum(24, 52, 8, 34); p.onion(24, 51, 10, "#2f8a56", "#e8c34a");
    drum(76, 52, 8, 34); p.onion(76, 51, 10, "#c8392e", "#f4ead8");
    drum(37, 64, 7, 24); p.onion(37, 63, 8, "#2f62b0", "#f4ead8");
    drum(63, 64, 7, 24); p.onion(63, 63, 8, "#d89a2e", "#2f7a4a");
    drum(12, 68, 6, 22); p.onion(12, 67, 7, "#c8392e", "#2f7a4a");
    drum(88, 68, 6, 22); p.onion(88, 67, 7, "#3a9a9a", "#f4ead8");
  }),
  turret: pic(22, 64, function (p) { p.box(4, 34, 15, 30, "#7d2a22"); p.box(4, 34, 15, 2, "#e8dccb"); p.box(4, 48, 15, 1, "#e8dccb"); for (var i = 6; i < 18; i += 5) { p.box(i, 38, 3, 8, "#e8dccb"); p.box(i + 1, 39, 1, 7, "#1c1210"); } p.taper(11, 8, 27, 9, 0, "#d8d4c8"); p.taper(10, 10, 24, 4, 0, "#f4f2ea"); for (var j = 14; j < 34; j += 5) p.box(8, j, 6, 1, "#7d2a22"); p.box(11, 1, 1, 8, "#e8c34a"); p.box(9, 3, 5, 1, "#e8c34a"); }),
  tent: pic(20, 44, function (p) { p.box(4, 32, 13, 12, "#a5332a"); p.box(4, 31, 13, 2, "#f1e6d4"); p.box(7, 35, 2, 7, "#1c1210"); p.box(12, 35, 2, 7, "#1c1210"); p.taper(10, 7, 25, 8, 0, "#2f7a50"); p.taper(9, 9, 22, 3, 0, "#46a06c"); p.box(10, 1, 1, 7, "#e8c34a"); p.box(8, 2, 5, 2, "#e8c34a"); }),
  dome: pic(30, 48, function (p) { p.box(8, 28, 15, 20, "#f4ead8"); p.box(10, 31, 2, 14, "#241612"); p.box(15, 31, 2, 14, "#241612"); p.box(20, 31, 2, 14, "#241612"); p.onion(15, 28, 9, "#e8b83a", "#fff0a0"); }),
  quadriga: pic(48, 30, function (p) {
    [6, 14, 26, 34].forEach(function (x) { p.box(x, 12, 9, 7, "#8a8064"); p.box(x + (x < 20 ? 0 : 6), 5, 4, 9, "#a89c78"); p.box(x + (x < 20 ? -2 : 8), 5, 4, 3, "#a89c78"); p.box(x + 1, 19, 2, 8, "#6a624c"); p.box(x + 6, 17, 2, 6, "#6a624c"); });
    p.box(20, 14, 9, 11, "#6a624c"); p.oval(24, 4, 2, 3, "#c0b48c"); p.box(21, 7, 7, 9, "#c0b48c"); p.box(0, 27, 48, 3, "#e0d4be");
  }),
  marx: pic(28, 40, function (p) { p.taper(14, 12, 28, 11, 8, "#7a7a82"); p.box(6, 18, 17, 1, "#5c5c64"); p.oval(14, 7, 6, 6, "#9a9aa2"); p.box(9, 9, 11, 7, "#b4b4bc"); p.box(11, 5, 2, 1, "#4a4a52"); p.box(16, 5, 2, 1, "#4a4a52"); }),
  zhukov: pic(44, 52, function (p) { p.box(8, 32, 28, 20, "#7a3a34"); p.box(6, 30, 32, 3, "#94504a"); p.box(10, 16, 22, 8, "#5a6a5c"); p.box(28, 8, 6, 12, "#5a6a5c"); p.box(32, 8, 6, 4, "#5a6a5c"); p.box(12, 24, 3, 7, "#4a584c"); p.box(27, 24, 3, 7, "#4a584c"); p.box(17, 6, 8, 12, "#6e8070"); p.oval(21, 3, 3, 3, "#6e8070"); p.box(18, 0, 7, 2, "#4a584c"); }),
  minin: pic(34, 44, function (p) { p.box(4, 24, 26, 20, "#8a5a50"); p.box(2, 22, 30, 3, "#a87468"); p.box(8, 30, 18, 7, "#5a6a5c"); p.box(9, 6, 7, 16, "#6e8070"); p.oval(12, 4, 3, 3, "#6e8070"); p.box(13, 0, 2, 7, "#6e8070"); p.box(19, 12, 9, 10, "#5a6a5c"); p.oval(23, 9, 3, 3, "#6e8070"); p.box(27, 11, 5, 10, "#4a584c"); }),
  fountain: pic(44, 34, function (p) { p.box(2, 26, 40, 6, "#a8a294"); p.box(0, 24, 44, 3, "#cfc8b8"); p.box(12, 14, 20, 3, "#cfc8b8"); p.box(19, 16, 6, 9, "#a8a294"); p.taper(22, 2, 13, 4, 1, "#cfeaff"); for (var i = 0; i < 9; i++) p.box(8 + i * 3.4, 17 + (i % 3) * 2, 1, 7, "#bfe2ff"); }),
  lamp: pic(20, 48, function (p) { p.box(9, 10, 2, 38, "#2c3a34"); p.box(6, 45, 8, 3, "#2c3a34"); p.box(3, 9, 14, 1, "#2c3a34"); p.oval(3, 5, 2, 3, "#ffe9a8*"); p.oval(16, 5, 2, 3, "#ffe9a8*"); p.oval(9, 3, 2, 3, "#fff4c8*"); }),
  fir: fir(false), elka: fir(true),
  tree: pic(40, 56, function (p) { p.box(18, 26, 4, 30, "#2e241c"); [[-14, 10], [-9, 4], [0, 1], [9, 5], [14, 12], [-6, 14], [7, 15]].forEach(function (b) { for (var i = 0; i < 16; i++) p.box(19 + b[0] * i / 16, 27 + (b[1] - 27) * i / 16, i < 7 ? 2 : 1, 2, i > 10 ? "#cfdbe4" : "#3a2e24"); }); }),
  kiosk: pic(56, 52, function (p) {
    p.box(2, 12, 52, 40, "#2f5a8a"); p.box(0, 8, 56, 6, "#1f3e62"); p.box(2, 6, 52, 3, "#eef4fa");
    p.box(5, 18, 46, 20, "#ffe9a8*"); for (var i = 0; i < 9; i++) { p.box(7 + i * 5, 21, 2, 3, "#dff2ff*"); p.box(6 + i * 5, 24, 4, 7, i % 3 ? "#cfe6ee*" : "#6aa86a*"); p.box(6 + i * 5, 26, 4, 3, "#c0392b*"); }
    p.box(5, 31, 46, 1, "#1f3e62"); p.box(20, 32, 16, 6, "#8a5a2a"); p.box(24, 32, 8, 5, "#eab893"); p.box(4, 40, 48, 2, "#eef4fa"); p.box(2, 48, 52, 4, "#1f3e62");
    var word = ["11100111001110010010010", "10010100101001010100101", "11100100101001011000111", "10010100101001010100101", "11100111011111010010101"];
    word.forEach(function (r, y) { r.split("").forEach(function (b, x) { if (b === "1") p.box(16 + x, 8 + y, 1, 1, "#ff5a4f*"); }); });
  }),
  bottle: pic(8, 22, function (p) { p.box(3, 0, 2, 3, "#d9d9d9"); p.box(3, 3, 2, 4, "#cfe6ee"); p.box(1, 7, 6, 15, "#cfe6ee"); p.box(1, 11, 6, 7, "#c0392b"); p.box(2, 8, 1, 2, "#ffffff"); }),
};

// ── People ──────────────────────────────────────────────────────────────────
var SKIN = "#e8b28c";
function walker(o, step) {
  return pic(24, 46, function (p) {
    var a = step ? 2 : -2;
    p.box(8 - (step ? 1 : 0), 30, 4, 14 - (step ? 0 : 2), o.legs); p.box(13 + (step ? 1 : 0), 30, 4, 14 - (step ? 2 : 0), o.legs);
    p.box(7 - (step ? 1 : 0), 43 - (step ? 0 : 2), 5, 3, o.shoes || "#16161a"); p.box(13 + (step ? 1 : 0), 43 - (step ? 2 : 0), 5, 3, o.shoes || "#16161a");
    p.box(6, 13, 13, o.long ? 25 : 18, o.coat); p.box(3, 14 + a / 2, 4, 14, o.coat); p.box(18, 14 - a / 2, 4, 14, o.coat);
    p.box(3, 27 + a / 2, 4, 3, SKIN); p.box(18, 27 - a / 2, 4, 3, SKIN);
    if (o.stripe) { p.box(4, 14 + a / 2, 1, 13, o.stripe); p.box(20, 14 - a / 2, 1, 13, o.stripe); p.box(12, 13, 1, 17, o.stripe); p.box(8, 30, 1, 12, o.stripe); p.box(16, 30, 1, 12, o.stripe); }
    if (o.badge) { p.box(6, 24, 13, 2, "#10141c"); p.box(8, 17, 2, 2, "#ffd76a"); p.box(5, 14, 15, 1, "#c8d0dc"); }
    if (o.scarf) p.box(8, 12, 9, 3, o.scarf);
    if (o.bag) p.box(20, 28, 4, 7, o.bag);
    p.box(8, 4, 9, 9, SKIN); p.box(10, 8, 1, 1, "#20140e"); p.box(14, 8, 1, 1, "#20140e"); p.box(11, 11, 3, 1, "#8a4a3a");
    p.box(7, 1, 11, 4, o.hat); if (o.brim) p.box(6, 5, 13, 1, o.brim); if (o.ears) { p.box(6, 4, 2, 8, o.hat); p.box(17, 4, 2, 8, o.hat); }
    if (o.hair) { p.box(7, 4, 2, 11, o.hair); p.box(16, 4, 2, 11, o.hair); }
  });
}
var two = function (o) { return [walker(o, 0), walker(o, 1)]; };
export var FOLK = {
  gop: [two({ coat: "#1d2b52", legs: "#1d2b52", stripe: "#e8ecf4", hat: "#1a1a1e", brim: "#0c0c10", shoes: "#e8e8e8" }), two({ coat: "#6a1f2a", legs: "#22222a", stripe: "#f0e8d8", hat: "#2c2c30", brim: "#101014", shoes: "#d8d8d8" }), two({ coat: "#1f4a34", legs: "#1f4a34", stripe: "#e8ecf4", hat: "#24242a", brim: "#101014", shoes: "#e8e8e8" })],
  man: [two({ coat: "#5a4a3a", legs: "#2a2a34", long: 1, hat: "#4a3a2c", ears: 1, scarf: "#b3202c" }), two({ coat: "#a8485a", legs: "#3a3040", long: 1, hat: "#efe8e0", hair: "#6a3a1c", bag: "#4a2a1a" }), two({ coat: "#3f6a7a", legs: "#26262e", hat: "#c8a23a", scarf: "#efe8e0" }), two({ coat: "#7a7a86", legs: "#2a2a34", long: 1, hat: "#2c2c34", brim: "#2c2c34", bag: "#1c1c20" })],
  cop: [two({ coat: "#22304a", legs: "#1a2438", hat: "#22304a", brim: "#0c1018", badge: 1, ears: 0 })],
};

// The гопник close up. pose: guardL, guardR, windL, windR, hitL, hitR, hurt, down
export function thug(pose, look) {
  var c = [["#1d2b52", "#e8ecf4"], ["#6a1f2a", "#f0e8d8"], ["#1f4a34", "#e8ecf4"]][look];
  var dark = ["#141e3a", "#4a141c", "#143224"][look];
  return pic(110, 130, function (p) {
    var x = 55 + (pose === "hurt" ? 7 : 0), y = pose === "down" ? 62 : pose === "hurt" ? 6 : 0;
    p.taper(x, y + 46, 84, 27, 22, c[0]); p.box(x - 1, y + 46, 2, 84, c[1]); p.box(x - 6, y + 44, 13, 6, SKIN); p.box(x - 12, y + 45, 5, 8, dark); p.box(x + 8, y + 45, 5, 8, dark);
    p.box(x - 13, y + 14, 27, 30, SKIN); p.box(x - 16, y + 24, 3, 8, "#d49c78"); p.box(x + 14, y + 24, 3, 8, "#d49c78"); p.box(x - 10, y + 42, 21, 4, "#d49c78");
    p.box(x - 14, y + 4, 29, 13, "#1c1c22"); p.box(x - 11, y, 23, 5, "#26262e"); p.box(x - 16, y + 16, 33, 3, "#0c0c10");
    if (pose === "hurt" || pose === "down") { [-8, 5].forEach(function (e) { p.box(x + e, y + 23, 1, 1, "#20140e"); p.box(x + e + 2, y + 23, 1, 1, "#20140e"); p.box(x + e + 1, y + 24, 1, 1, "#20140e"); p.box(x + e, y + 25, 1, 1, "#20140e"); p.box(x + e + 2, y + 25, 1, 1, "#20140e"); }); p.box(x - 5, y + 36, 11, 5, "#3a120e"); p.box(x + 6, y + 27, 5, 4, "#b06a8a"); }
    else { p.box(x - 9, y + 21, 7, 2, "#3a2418"); p.box(x + 3, y + 21, 7, 2, "#3a2418"); p.box(x - 7, y + 24, 3, 2, "#20140e"); p.box(x + 5, y + 24, 3, 2, "#20140e"); p.box(x - 6, y + 37, 13, 2, "#7a3428"); p.box(x + 2, y + 36, 2, 1, "#ffd23f"); }
    p.box(x - 1, y + 25, 4, 8, "#d49c78"); for (var i = 0; i < 9; i++) p.box(x - 10 + i * 2.5, y + 40 + i % 2, 1, 1, "#a87858");
    // fists: L and R as you see them
    var fist = function (fx, fy, r) { p.oval(fx, fy, r, r, SKIN); for (var k = -1; k < 2; k++) p.box(fx + k * r / 2, fy - r + 2, 1, r, "#b87a58"); p.box(fx - r, fy + r - 1, r * 2 + 1, 2, c[1]); };
    var arm = function (side, fx, fy, r) { var sx = x + side * 24, n = 18; for (var j = 0; j <= n; j++) p.oval(sx + (fx - sx) * j / n, y + 58 + (fy - y - 58) * j / n, 7, 6, j % 6 ? c[0] : dark); fist(fx, fy, r); };
    if (pose === "down") return;
    if (pose === "guardL") { arm(-1, x - 11, y + 36, 9); arm(1, x + 34, y + 72, 9); }
    else if (pose === "guardR") { arm(-1, x - 34, y + 72, 9); arm(1, x + 11, y + 36, 9); }
    else if (pose === "windL") { arm(1, x + 20, y + 62, 9); arm(-1, x - 42, y + 26, 11); }
    else if (pose === "windR") { arm(-1, x - 20, y + 62, 9); arm(1, x + 42, y + 26, 11); }
    else if (pose === "hitL") { arm(1, x + 26, y + 70, 8); arm(-1, x - 8, y + 74, 19); }
    else if (pose === "hitR") { arm(-1, x - 26, y + 70, 8); arm(1, x + 8, y + 74, 19); }
    else { arm(-1, x - 32, y + 80, 8); arm(1, x + 32, y + 80, 8); }
  });
}
export var MYFIST = pic(44, 50, function (p) { p.box(8, 26, 28, 24, "#35506e"); p.box(6, 24, 32, 5, "#4a6a8e"); p.oval(22, 14, 14, 13, SKIN); for (var i = 0; i < 4; i++) p.box(12 + i * 6, 3, 1, 9, "#b87a58"); p.box(30, 12, 7, 9, "#d49c78"); });
export var MYGLASS = pic(34, 50, function (p) { p.box(6, 30, 22, 20, "#35506e"); p.box(4, 28, 26, 4, "#4a6a8e"); p.box(10, 0, 14, 22, "#cfe6ee"); p.box(12, 5, 10, 15, "#f6fbff"); p.box(12, 5, 10, 1, "#ffffff"); p.box(5, 14, 24, 14, SKIN); for (var i = 0; i < 3; i++) p.box(5, 18 + i * 4, 24, 1, "#b87a58"); });
