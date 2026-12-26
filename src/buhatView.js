// The first-person picture for «Бухать»: walls by casting one ray per column of
// a small screen, the ground row by row, then people and spires in between.
import { wallColour, ink } from "./buhatArt.js";
import { PASS, SETTS, ASPHALT, LINE, SNOW } from "./moscow.js";

export var W = 232, H = 174, F = W / 2 / Math.tan(0.6), HORIZON = 104, EYE = 1.7, FAR = 430;
var SKY = [], NIGHT = [30, 34, 66];
for (var r = 0; r <= HORIZON; r++) { var q = r / HORIZON; SKY.push((255 << 24 | (70 + 40 * q) << 16 | (28 + 34 * q * q) << 8 | (18 + 70 * q * q * q)) >>> 0); }

// Dim a colour with distance, into the colour of the night. fe = gives off light.
function dim(c, k) {
  if ((c >>> 24) === 254) k = Math.min(1, k + .55);
  var j = 1 - k;
  return (255 << 24 | ((c >> 16 & 255) * k + NIGHT[2] * j) << 16 | ((c >> 8 & 255) * k + NIGHT[1] * j) << 8 | ((c & 255) * k + NIGHT[0] * j)) >>> 0;
}
var near = function (d) { return Math.max(.16, 1 / (1 + d * d / 26000 + d / 190)); };

export function groundUnder(cam, sx, sy) {       // the spot on the ground under a pixel, or null
  if (sy <= HORIZON + 2) return null;
  var d = EYE * F / (sy - HORIZON), k = (sx - W / 2) / F;
  return { x: cam.x + d * (Math.cos(cam.a) + Math.sin(cam.a) * k), y: cam.y + d * (Math.sin(cam.a) - Math.cos(cam.a) * k), d: d };
}

// things: [{ x, y, z, w, h, art }] in metres. Returns where each was drawn.
export function draw(px, town, cam, things, t) {
  var cs = Math.cos(cam.a), sn = Math.sin(cam.a), x, y;
  // sky with stars, and a moon to the south-west
  for (y = 0; y <= HORIZON; y++) px.fill(SKY[y], y * W, y * W + W);
  for (var s = 0; s < 70; s++) {
    var a = s * 2.399 - cam.a, up = 8 + (s * 37) % 88, f = Math.cos(a);
    if (f > .2) { x = Math.round(W / 2 - Math.sin(a) / f * F); if (x >= 0 && x < W && (s + (t * 2 | 0)) % 9) px[(HORIZON - up) * W + x] = 0xffd8d0c0; }
  }
  // ground
  var cGrey = [0x6a, 0x66, 0x64];
  for (y = HORIZON + 1; y < H; y++) {
    var d = EYE * F / (y - HORIZON), k = near(d), sx = cam.x + d * (cs - sn * (W / 2) / F), sy = cam.y + d * (sn + cs * (W / 2) / F), ix = d * sn / F, iy = -d * cs / F;
    for (x = 0; x < W; x++, sx += ix, sy += iy) {
      var g = town.floor(sx, sy), c = cGrey, v = 1, mx, my;
      if (g === SETTS) {
        my = Math.floor(sy * 3); mx = sx * 2.2 + (my & 1) * .5;
        v = d < 16 && (sy * 3 - my < .16 || mx - Math.floor(mx) < .12) ? .62 : .84 + ((my * 7 + Math.floor(mx) * 13) & 7) * .03;
        px[y * W + x] = dim((255 << 24 | 92 * v << 16 | 84 * v << 8 | 88 * v) >>> 0, k); continue;
      }
      if (g === LINE) { px[y * W + x] = dim(0xffd8d8d8, k); continue; }
      if (g === SNOW) { v = .9 + ((Math.floor(sx * 2) * 7 + Math.floor(sy * 2) * 13) & 7) * .014; px[y * W + x] = dim((255 << 24 | 236 * v << 16 | 222 * v << 8 | 210 * v) >>> 0, k); continue; }
      if (g === ASPHALT) { v = .92 + ((Math.floor(sx * 4) * 7 + Math.floor(sy * 4) * 13) & 7) * .02; px[y * W + x] = dim((255 << 24 | 66 * v << 16 | 58 * v << 8 | 56 * v) >>> 0, k); continue; }
      mx = sx * .9; my = sy * .9; v = d < 22 && (mx - Math.floor(mx) < .06 || my - Math.floor(my) < .06) ? .74 : .94 + ((Math.floor(mx) * 5 + Math.floor(my) * 11) & 3) * .03;
      px[y * W + x] = dim((255 << 24 | 122 * v << 16 | 112 * v << 8 | 110 * v) >>> 0, k);
    }
  }
  // where the pictures fall on the screen
  var shown = [];
  things.forEach(function (o, n) {
    var dx = o.x - cam.x, dy = o.y - cam.y, dep = dx * cs + dy * sn;
    if (dep < .7 || dep > FAR) return;
    var mid = W / 2 + (dx * sn - dy * cs) / dep * F, w = o.w / dep * F;
    if (mid + w / 2 < 0 || mid - w / 2 > W || w < 1) return;
    shown.push({ n: n, o: o, d: dep, x0: mid - w / 2, w: w, y0: HORIZON - ((o.z || 0) + o.h - EYE) / dep * F, h: o.h / dep * F });
  });
  shown.sort(function (p, q) { return p.d - q.d; });
  for (x = 0; x < W; x++) {
    var kx = (x + .5 - W / 2) / F, hits = town.cast(cam.x, cam.y, cs + sn * kx, sn - cs * kx, FAR, F), list = [], top = H;
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i], y0 = HORIZON - (h.s.h - EYE) / h.d * F;
      if (y0 >= top) continue;
      h.y0 = y0; list.push(h);
      if (!h.base && h.s.look !== "fence" && h.s.look !== "wall") top = Math.min(top, y0);
      else if (h.s.look === "wall") top = Math.min(top, HORIZON - (h.s.h - 2.4 - EYE) / h.d * F);
    }
    var m = list.length - 1, b = shown.length - 1;
    while (m >= 0 || b >= 0) {
      if (b < 0 || (m >= 0 && list[m].d >= shown[b].d)) {
        var e = list[m--], from = Math.max(0, Math.ceil(e.y0)), to = Math.min(H - 1, Math.floor(HORIZON + (EYE - e.base) / e.d * F)), kk = near(e.d) * e.s.light;
        for (y = from; y <= to; y++) { var col = wallColour(e.s, e.u, Math.max(0, EYE + (HORIZON - y - .5) * e.d / F)); if (col) px[y * W + x] = dim(col, kk); }
      } else {
        var p = shown[b--], tx = Math.floor((x + .5 - p.x0) / p.w * p.o.art.w);
        if (tx < 0 || tx >= p.o.art.w) continue;
        var art = p.o.art, a0 = Math.max(0, Math.ceil(p.y0)), a1 = Math.min(H - 1, Math.floor(p.y0 + p.h)), ks = Math.min(1, near(p.d) + .1);
        for (y = a0; y <= a1; y++) { var ty = Math.floor((y + .5 - p.y0) / p.h * art.h), cc = ty >= 0 && ty < art.h ? art.px[ty * art.w + tx] : 0; if (cc) px[y * W + x] = dim(cc, ks); }
      }
    }
  }
  // falling snow
  for (s = 0; s < 60; s++) { x = mod(s * 53 + Math.sin(t * .8 + s) * 7 + cam.a * -F, W) | 0; y = (s * 29 + t * (22 + s % 5 * 7)) % H | 0; px[y * W + x] = 0xfff4ece4; }
  return shown;
}
var mod = function (a, b) { return a - Math.floor(a / b) * b; };

export function stamp(px, art, x, y, scale, flip) {
  x = Math.round(x); y = Math.round(y);
  var w = Math.round(art.w * scale), h = Math.round(art.h * scale);
  for (var j = Math.max(0, -y); j < h && y + j < H; j++) for (var i = Math.max(0, -x); i < w && x + i < W; i++) {
    var u = Math.floor(i / scale), c = art.px[Math.floor(j / scale) * art.w + (flip ? art.w - 1 - u : u)];
    if (c) px[(y + j) * W + x + i] = (c | 0xff000000) >>> 0;
  }
}
export function shade(px, k) { for (var i = 0; i < px.length; i++) px[i] = dim(px[i] | 0xff000000, k); }

// What the drink does to your eyes: two of everything, and a swaying picture.
var copy = new Uint32Array(W * H);
export function tipsy(px, drunk, t, still) {
  if (drunk < 8) return;
  copy.set(px);
  var apart = Math.round((drunk / 100) * (9 + (still ? 0 : 5 * Math.sin(t * 1.3)))), wave = still ? 0 : drunk / 100 * 5;
  for (var y = 0; y < H; y++) {
    var sway = Math.round(Math.sin(y / 17 + t * 2.1) * wave), lift = drunk > 55 ? Math.round(drunk / 40) : 0, y2 = Math.min(H - 1, y + lift);
    for (var x = 0; x < W; x++) {
      var a = copy[y * W + Math.max(0, Math.min(W - 1, x + sway))], b = copy[y2 * W + Math.max(0, Math.min(W - 1, x + sway + apart))];
      px[y * W + x] = (((a & 0xfefefe) >>> 1) + ((b & 0xfefefe) >>> 1) | 0xff000000) >>> 0;
    }
  }
}
export { PASS, ink };
