// The centre of Moscow from Красная площадь to the Большой театр, in metres:
// x east and y north of 55.7560 N, 37.6195 E. One building to a line:
// what it is | height | its corners.
// Map data © OpenStreetMap contributors, ODbL (openstreetmap.org/copyright).
export var BUILDINGS = `ars|24|-257,-393 -201,-384 -155,-269 -158,-268 -122,-167 -183,-105 -292,-392 -285,-397
x|13|298,315 313,301 327,319 306,343 287,332
met|21|169,339 75,310 109,216 149,229 158,202 164,204 178,306
mal|25|103,393 74,485 25,469 32,447 37,449 59,380 55,378 62,355 110,370
mos|60|-137,71 -156,45 -173,60 -177,57 -193,71 -197,67 -201,70 -198,74 -214,88 -211,92 -229,107 -217,121 -213,118 -148,194 -137,216 -128,216 -107,246 -85,254 -66,191 -52,165 -79,132 -97,120
ramt|17|-100,331 -105,348 -102,354 -108,372 -112,371 -117,389 -114,390 -123,410 -169,375 -116,297 -86,306 -94,333
std|13|290,-206 288,-201 279,-205 208,-260 201,-271 274,-361 291,-400 312,-401 374,-385 374,-376
x|13|146,-82 161,-89 193,-49 176,-34 140,-78
pal|17|-84,-393 -79,-394 12,-312 4,-295 -79,-220 -99,-231 -102,-382 -86,-396
nik|70|-98,-169 -91,-160 -101,-151 -120,-170 -110,-180
sen|34|2,-273 11,-278 5,-284 -2,-278
ugl|60|-190,-104 -194,-91 -181,-89 -179,-100
spas|71|126,-386 129,-389 117,-401 104,-389 124,-372 132,-379
x|17|134,-19 140,-13 135,-8 142,-10 170,23 176,11 150,-20 150,-29 139,-34 123,-56 119,-52 115,-57 67,-15 99,18
gate|13|-78,-24 -84,-29 -87,-25 -108,-43 -99,-52 -74,-29
x|28|-164,390 -168,397 -161,401 -180,432 -188,428 -195,440 -205,434 -174,384
x|17|-213,513 -204,498 -228,484 -236,499
x|17|-205,536 -157,567 -135,529 -144,524 -160,545 -191,524 -187,517 -192,514
tsum|29|71,485 3,462 -3,464
x|17|-271,478 -267,471 -274,467 -254,430 -240,438 -269,495 -278,491
x|13|-311,452 -290,466 -287,462 -271,478 -278,491 -319,465
x|13|171,559 233,555 232,563 224,563 224,572 232,572
x|13|244,602 244,536 170,546
bas|67|222,-413 235,-403 256,-397 254,-389 246,-391 241,-386 238,-368 231,-369 229,-365 222,-368 225,-373 205,-382 201,-373 195,-376 219,-420 225,-418
x|10|232,335 227,339 191,320 219,289 229,301 216,312 229,319
x|13|290,301 303,290 265,240 251,251
x|13|261,313 251,301 275,282 290,301 283,307 282,297
lob|3|184,-312 186,-303 194,-305 193,-313 185,-316
lenin|13|34,-242 49,-254 29,-277 1,-251 20,-231
gum|17|88,-177 48,-140 42,-144 -3,-103 1,-99 -4,-94 -2,-85 58,-27 253,-201 176,-262 129,-221 133,-216 129,-211
big|41|-20,424 -22,429 -12,433 -16,445 -12,446 -45,535 -58,531 -60,536 -67,534 -107,516 -95,476 -100,474 -84,424 -80,425 -76,413 -65,416 -62,408
x|20|-42,0 3,40 -15,67 -15,76 -20,72 -26,79 -51,57 -54,61 -106,7 -74,-29
x|19|-37,-43 -17,-24 -11,-30 -44,-62 -74,-29 -66,-22
x|19|7,-48 48,-8 3,40 -8,31 28,-2 -6,-35
x|19|-42,0 -32,9 3,-26 -6,-35
mus|13|-84,-130 -54,-103 -53,-95 -133,-17 -147,-33 -151,-29 -158,-37 -154,-40 -170,-54 -90,-133
x|10|83,92 42,56 50,47 96,88 90,99
x|63|-230,233 -281,280 -274,288 -281,294 -260,317 -274,330 -328,272 -321,266 -334,253 -320,240 -316,245 -303,233 -298,238 -259,202 -262,209 -253,209 -237,225 -243,230
x|48|-259,202 -299,159 -280,142 -263,160 -268,164 -194,243 -190,240 -172,258 -191,275 -227,233 -243,230 -237,225 -253,209 -262,209
x|28|-164,390 -168,397 -161,401 -180,432 -188,428 -195,440 -158,461 -140,443 -144,440 -123,410 -155,386
x|10|9,40 35,63 50,47 23,24
x|17|113,133 98,149 71,124 85,109
x|17|98,149 117,166 131,150 113,133
x|10|80,104 172,196 191,310 174,194 133,149
x|32|178,438 171,442 150,436 155,418 125,406 107,467 163,484
dom|12|-250,358 -226,379 -216,381 -146,285 -151,275 -169,262 -196,294 -207,285 -248,340 -240,347
x|25|146,411 125,406 132,380 141,375 196,391 192,407 145,394
x|21|231,518 238,471 230,471 230,462 251,462 249,510
x|17|206,478 190,481 194,473 180,474 199,414 218,420 205,459
x|13|119,471 107,467 89,537 152,529 151,517 104,522
x|17|197,505 199,523 231,518 227,471 205,473 207,484 218,483 219,501 206,497 196,500
x|17|166,509 169,527 199,523 197,505
x|17|206,478 207,487 195,492 172,490 174,507 166,509 163,484
x|10|163,484 125,472 120,490 157,501 159,520 151,521 152,529 169,527
kaz|10|-15,-49 -19,-43 -27,-56 -31,-51 -35,-56 -18,-75 -4,-61 -9,-58 -8,-51
x|21|335,549 338,570 327,571 328,576 299,574 298,567 287,567 287,555
x|21|286,609 287,555 335,549 337,524 265,534
x|13|-315,386 -275,412 -285,427 -325,401
x|6|-247,402 -256,394 -260,398 -303,357 -286,339 -222,401 -230,416
x|17|261,313 279,322 277,333 248,325 241,338 232,335 247,311
x|13|216,235 229,224 204,192 208,189 203,184 213,176 265,240 245,263 216,273 201,261 202,249
x|10|166,179 179,193 179,212 195,195 198,199 205,194 203,184 213,176 168,119 137,146
x|13|221,-59 215,-66 161,-15 168,-8
x|13|221,-59 215,-66 226,-74 242,-65 283,-21 273,-11 230,-60
x|6|53,82 52,66 18,59 15,69 26,72 22,93 35,95
x|10|253,94 260,96 282,72 262,51 237,75 256,90
x|17|227,121 220,114 232,102 259,130 248,140
x|13|266,176 247,189 180,106 256,23 268,35 201,104
x|13|306,-300 340,-364 314,-376 306,-374 292,-345 237,-274 257,-251 279,-244
x|21|304,355 331,326 354,358 344,366
x|29|217,450 228,419 197,411 202,392 247,402 252,410 251,462 205,459 209,447
x|13|224,-89 205,-122 274,-187 277,-184 254,-158 273,-146
x|21|-178,488 -167,493 -176,510 -135,529 -117,498 -118,492 -166,467
x|13|-257,281 -246,294 -238,285 -228,294 -216,281 -242,258
x|21|-215,440 -166,467 -185,501 -235,474
x|13|-313,549 -298,519 -284,526 -299,556
x|10|208,-28 208,-37 228,-48 256,-15 247,-1 238,-6 234,-2
x|10|41,6 51,-5 87,30 77,41
x|13|78,40 87,30 122,65 114,74
x|13|310,-115 340,-148 304,-170 297,-159 315,-144 298,-125
x|17|309,269 261,205 312,170 350,216 333,250
x|13|266,-191 274,-187 205,-122 208,-117 203,-113 200,-118 173,-97 168,-103
x|13|184,247 179,212 195,206 197,219 214,205 220,213 197,229 198,243
x|13|168,119 160,111 137,133 133,129 126,136 137,146
x|13|130,73 158,108 149,115 126,86 124,78
x|17|163,34 137,54 149,67 173,43
x|13|273,-146 295,-172 286,-181 260,-157
x|17|129,-50 150,-29 155,-14 176,-34 140,-78 121,-62
x|13|83,45 105,70 98,79 91,80 64,60
x|17|148,-84 164,-100 169,-94 200,-118 224,-72 191,-50 161,-89 151,-80
x|17|173,43 193,63 230,24 201,-5 191,7 212,28 194,46 170,27 163,34
x|13|129,46 137,54 170,27 166,19 142,42 137,37 159,18 149,8 128,28 124,23 146,3 135,-8 112,9 115,14 109,8 99,18
x|13|298,-125 285,-138 276,-139 269,-130 299,-101 310,-115
x|6|18,59 15,69 26,73 22,93 35,95 54,81 52,66
x|21|257,-102 267,-113 290,-92 278,-81`;

export var START = { x: 150, y: -322, a: 2.36 };       // by Спасская башня, facing up the square
export var GOAL = { x: -37, y: 405 };                  // the steps of the Большой театр
export var KIOSKS = [[128, -262], [-22, -118], [-128, 6], [-28, 118], [63, 1], [44, 334], [194, 148], [222, 338], [-150, 262], [-112, 398]];

// The Kremlin wall, and the steel barriers that close off the streets leading away.
var WALLS = [[108, -383, 9, -280], [-2, -277, -98, -180], [-120, -165, -181, -101]];
var EDGE = [[-190, -100], [-290, -20], [-312, 90], [-299, 159], [-281, 294], [-250, 358], [-205, 434], [-160, 545], [-45, 560], [70, 545], [87, 537], [163, 484], [196, 391], [225, 338], [290, 305], [309, 269],
  [290, 170], [262, 51], [230, -60], [253, -201], [279, -205], [290, -206], [290, -400], [254, -392], [196, -376], [129, -386], [108, -383], [6, -282], [-109, -175]];
// Ways through buildings: the Воскресенские ворота and the Третьяковский проезд.
var ARCHES = [[-84, -56, -110, -27, 3.2], [-77, -50, -101, -21, 3.2], [203, 339, 230, 305, 3.4], [262, 284, 293, 258, 3.4]];
// Streets with traffic lanes: half their width in metres, then the line they follow.
var ROADS = [[13, -312, 60, -285, 106, -258, 107, -163, 209, -133, 243, -112, 264, -50, 290, 36, 317, 88, 333, 169, 355, 265, 377],
  [6, -11, 458, 29, 340, 36, 317], [5, -128, 267, -134, 288, -205, 388], [4, 121, 365, 103, 428, 90, 471, 65, 550], [4, -11, 458, -24, 501, -47, 571], [3, 184, 92, 330, -61]];

var X0 = -330, Y0 = -450, GW = 660, GH = 1040;
export var PLAIN = 0, SETTS = 1, ASPHALT = 2, LINE = 3, SNOW = 4;
export var PASS = 4.6;          // headroom under an arch

function inside(p, x, y) {
  var hit = false;
  for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
  }
  return hit;
}
function away(px, py, x1, y1, x2, y2) {      // distance from a point to a line's stretch
  var dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}
function along(map, x1, y1, x2, y2, r, value) {
  for (var y = Math.floor(Math.min(y1, y2) - r); y <= Math.max(y1, y2) + r; y++) {
    for (var x = Math.floor(Math.min(x1, x2) - r); x <= Math.max(x1, x2) + r; x++) {
      if (x >= X0 && y >= Y0 && x < X0 + GW && y < Y0 + GH && away(x + .5, y + .5, x1, y1, x2, y2) <= r) map[(y - Y0) * GW + x - X0] = value;
    }
  }
}

// How tall the walls of a landmark stand; its spires are drawn as pictures on top.
var BODY = { spas: 30, nik: 36, sen: 20, ugl: 32, bas: 13, lenin: 5, mus: 24, gate: 15, kaz: 11, ars: 20, x: 0 };

export function city() {
  var polys = [], segs = [], solid = new Uint8Array(GW * GH), ground = new Uint8Array(GW * GH);
  var wall = function (x1, y1, x2, y2, h, look, seed) {
    var len = Math.hypot(x2 - x1, y2 - y1);
    if (len > .5) segs.push({ x1: x1, y1: y1, x2: x2, y2: y2, h: h, look: look, seed: seed, len: len, light: .78 + .22 * Math.abs((y2 - y1) / len) });
  };
  var ring = function (p, h, look, seed) {
    p.forEach(function (a, i) {
      var b = p[(i + 1) % p.length];
      // the Большой's columned front is its last side
      wall(a[0], a[1], b[0], b[1], h, look === "big" && i === p.length - 1 ? "portico" : look, seed);
    });
  };
  BUILDINGS.split("\n").forEach(function (row, n) {
    var f = row.split("|"), p = f[2].split(" ").map(function (q) { return q.split(",").map(Number); });
    polys.push({ look: f[0], p: p });
    ring(p, BODY[f[0]] || Number(f[1]), f[0], n);
    if (f[0] === "lenin") [[.72, 8.5], [.42, 12]].forEach(function (s) {        // the stepped upper tiers
      var cx = 25, cy = -254;
      ring(p.map(function (q) { return [cx + (q[0] - cx) * s[0], cy + (q[1] - cy) * s[0]]; }), s[1], "lenin", n);
    });
    var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; });
    for (var y = Math.max(Y0, Math.min.apply(null, ys)); y < Math.min(Y0 + GH, Math.max.apply(null, ys)); y++) {
      for (var x = Math.max(X0, Math.min.apply(null, xs)); x < Math.min(X0 + GW, Math.max.apply(null, xs)); x++) if (inside(p, x + .5, y + .5)) solid[(y - Y0) * GW + x - X0] = 1;
    }
  });
  WALLS.forEach(function (w) { wall(w[0], w[1], w[2], w[3], 12, "wall", 1); along(solid, w[0], w[1], w[2], w[3], 1.5, 1); });
  EDGE.forEach(function (a, i) { var b = EDGE[(i + 1) % EDGE.length]; wall(a[0], a[1], b[0], b[1], 1.15, "fence", 1); });
  for (var gy = 0; gy < GH; gy++) for (var gx = 0; gx < GW; gx++) if (!inside(EDGE, gx + X0 + .5, gy + Y0 + .5)) solid[gy * GW + gx] = 1;
  ARCHES.forEach(function (a) {
    along(solid, a[0], a[1], a[2], a[3], a[4], 0);
    // the sides of the passage
    var len = Math.hypot(a[2] - a[0], a[3] - a[1]), nx = -(a[3] - a[1]) / len * (a[4] + .4), ny = (a[2] - a[0]) / len * (a[4] + .4), s = 7 / len;
    [1, -1].forEach(function (k) {
      wall(a[0] + (a[2] - a[0]) * s + nx * k, a[1] + (a[3] - a[1]) * s + ny * k, a[2] - (a[2] - a[0]) * s + nx * k, a[3] - (a[3] - a[1]) * s + ny * k, 10, "vault", 1);
    });
  });
  KIOSKS.forEach(function (k) { along(solid, k[0], k[1], k[0], k[1] + .1, 1.4, 1); });
  // Paving: setts on Красная площадь, slabs elsewhere, snow under the Kremlin wall.
  for (var y = -430; y < -40; y++) for (var x = -190; x < 290; x++) if (x * .72 - y * .69 > -10 || y < -90) ground[(y - Y0) * GW + x - X0] = SETTS;
  WALLS.forEach(function (w) { along(ground, w[0], w[1], w[2], w[3], 12, SNOW); });
  ROADS.forEach(function (r) { for (var i = 1; i + 3 < r.length; i += 2) along(ground, r[i], r[i + 1], r[i + 2], r[i + 3], r[0], ASPHALT); });
  ROADS.forEach(function (r) {
    if (r[0] < 6) return;
    for (var i = 1; i + 3 < r.length; i += 2) {
      var L = Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]);
      for (var t = 0; t < L; t += 7) along(ground, r[i] + (r[i + 2] - r[i]) * t / L, r[i + 1] + (r[i + 3] - r[i + 1]) * t / L, r[i] + (r[i + 2] - r[i]) * (t + 3) / L, r[i + 1] + (r[i + 3] - r[i + 1]) * (t + 3) / L, .6, LINE);
    }
  });
  along(ground, -22, 362, -20, 362, 9, SNOW); along(ground, 5, 262, 6, 268, 9, SNOW);

  // Walls sorted into squares, so a ray only looks at those it passes.
  var CELL = 16, cw = Math.ceil(GW / CELL) + 2, ch = Math.ceil(GH / CELL) + 2, cells = [];
  for (var c = 0; c < cw * ch; c++) cells.push([]);
  segs.forEach(function (s, n) {
    var steps = Math.ceil(s.len / 3), last = {};
    for (var i = 0; i <= steps; i++) for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
      var cx = Math.floor((s.x1 + (s.x2 - s.x1) * i / steps + ox * .5 - X0) / CELL) + 1, cy = Math.floor((s.y1 + (s.y2 - s.y1) * i / steps + oy * .5 - Y0) / CELL) + 1;
      if (cx < 0 || cy < 0 || cx >= cw || cy >= ch || last[cy * cw + cx]) continue;
      last[cy * cw + cx] = 1; cells[cy * cw + cx].push(n);
    }
  });
  var stamp = new Int32Array(segs.length), tick = 0;
  var arched = function (x, y) { return ARCHES.some(function (a) { return away(x, y, a[0], a[1], a[2], a[3]) < a[4] + .3; }); };
  // Every wall a ray crosses, nearest first, until nothing further could show
  // above what is already in the way. `rise` is screen pixels per metre at 1 m.
  var cast = function (px, py, dx, dy, far, rise) {
    var out = [], cx = Math.floor((px - X0) / CELL) + 1, cy = Math.floor((py - Y0) / CELL) + 1;
    var sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, tx = Math.abs(CELL / (dx || 1e-9)), ty = Math.abs(CELL / (dy || 1e-9));
    var nx = ((cx - 1 + (dx > 0 ? 1 : 0)) * CELL + X0 - px) / (dx || 1e-9), ny = ((cy - 1 + (dy > 0 ? 1 : 0)) * CELL + Y0 - py) / (dy || 1e-9);
    var at = 0, high = 0; tick++;
    while (at < far && cx >= 0 && cy >= 0 && cx < cw && cy < ch) {
      var list = cells[cy * cw + cx];
      for (var i = 0; i < list.length; i++) {
        if (stamp[list[i]] === tick) continue;
        stamp[list[i]] = tick;
        var s = segs[list[i]], ex = s.x2 - s.x1, ey = s.y2 - s.y1, det = dx * ey - dy * ex;
        if (Math.abs(det) < 1e-9) continue;
        var rx = s.x1 - px, ry = s.y1 - py, t = (rx * ey - ry * ex) / det, u = (rx * dy - ry * dx) / det;
        if (t < .15 || t > far || u < 0 || u > 1) continue;
        var base = s.look !== "vault" && s.look !== "fence" && s.h > 6 && arched(px + dx * t, py + dy * t) ? PASS : 0;
        out.push({ d: t, s: s, u: u * s.len, base: base });
        if (!base && s.look !== "fence" && s.look !== "wall") high = Math.max(high, (s.h - 1.7) * rise / t);
      }
      at = Math.min(nx, ny);
      if (high > 0 && (60 - 1.7) * rise / Math.max(at, 1) < high) break;
      if (nx < ny) { nx += tx; cx += sx; } else { ny += ty; cy += sy; }
    }
    return out.sort(function (a, b) { return a.d - b.d; });
  };
  var blocked = function (x, y) {
    x = Math.floor(x - X0); y = Math.floor(y - Y0);
    return x < 0 || y < 0 || x >= GW || y >= GH || solid[y * GW + x] === 1;
  };
  var floor = function (x, y) {
    x = Math.floor(x - X0); y = Math.floor(y - Y0);
    return x < 0 || y < 0 || x >= GW || y >= GH ? PLAIN : ground[y * GW + x];
  };
  // Walking distance in metres from anywhere to the nearest of some places, by
  // spreading outwards from them; and the way to turn to get there.
  var field = function (places) {
    var dist = new Int32Array(GW * GH).fill(-1), queue = new Int32Array(GW * GH), head = 0, tail = 0;
    // streets only: two clear metres on every side, not a gap between two yards
    var clear = function (i) { return !solid[i] && !solid[i - 2] && !solid[i + 2] && !solid[i - GW * 2] && !solid[i + GW * 2] && !solid[i - 1 - GW] && !solid[i + 1 + GW] && !solid[i + 1 - GW] && !solid[i - 1 + GW]; };
    places.forEach(function (q) {
      for (var oy = -4; oy <= 4; oy++) for (var ox = -4; ox <= 4; ox++) {
        var i = (Math.floor(q[1] - Y0) + oy) * GW + Math.floor(q[0] - X0) + ox;
        if (dist[i] < 0 && clear(i)) { dist[i] = 0; queue[tail++] = i; }
      }
    });
    while (head < tail) {
      var at = queue[head++];
      for (var k = 0; k < 4; k++) { var to = at + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? GW : -GW); if (to > GW * 3 && to < GW * (GH - 3) && dist[to] < 0 && clear(to)) { dist[to] = dist[at] + 1; queue[tail++] = to; } }
    }
    var index = function (x, y) { return Math.floor(y - Y0) * GW + Math.floor(x - X0); };
    var from = function (x, y) {                      // the nearest square that counts
      for (var r = 0; r < 8; r++) for (var oy = -r; oy <= r; oy++) for (var ox = -r; ox <= r; ox++) { var i = index(x + ox, y + oy); if (dist[i] >= 0) return i; }
      return -1;
    };
    return {
      metres: function (x, y) { var i = from(x, y); return i < 0 ? -1 : Math.round(dist[i] * .82); },
      // Follow the way for up to `n` steps and give the furthest point on it
      // you could walk to in a straight line.
      ahead: function (x, y, n) {
        var i = from(x, y), best = null; if (i < 0) return null;
        var spot = function () { return { x: i % GW + X0 + .5, y: Math.floor(i / GW) + Y0 + .5 }; };
        best = spot();
        while (n-- > 0 && dist[i] > 0) {
          var turn = n % 2 ? [1, -1, GW, -GW] : [GW, -GW, 1, -1], j;
          for (j = 0; j < 4; j++) if (dist[i + turn[j]] === dist[i] - 1) { i += turn[j]; break; }
          if (j === 4) break;
          if (n % 4 && dist[i]) continue;
          var p = spot(), d = Math.hypot(p.x - x, p.y - y), free = true;
          for (var t = 1; t < d && free; t++) { var lx = x + (p.x - x) * t / d, ly = y + (p.y - y) * t / d; if (blocked(lx - 1, ly) || blocked(lx + 1, ly) || blocked(lx, ly - 1) || blocked(lx, ly + 1)) free = false; }
          if (free) best = p;
        }
        return best;
      },
    };
  };
  return { polys: polys, walls: WALLS, roads: ROADS, cast: cast, blocked: blocked, floor: floor, field: field };
}

export function placeName(x, y) {
  if (y > 320) return "Театральная площадь";
  if (y > 235 || (x > -5 && y > 205 && x < 75)) return "Театральный проезд";
  if (x < -112 && y > -60) return "Манежная площадь";
  if (y > 78 && x < 110) return "площадь Революции";
  if (x < -70 && y > -58) return "Воскресенские ворота";
  if (x > -30 && y > -100 && y > x * 1.18 - 130) return "Никольская улица";
  if (y > -205 && x > 60) return "Ветошный переулок";
  return "Красная площадь";
}
