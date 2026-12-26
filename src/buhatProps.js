// Everything that stands still on the way: spires, statues, trees, lamps, kiosks.
import { ART } from "./buhatArt.js";
import { KIOSKS } from "./moscow.js";

export function scenery() {
  var out = [], put = function (art, x, y, w, h, z, what) { out.push({ art: ART[art], x: x, y: y, w: w, h: h, z: z || 0, what: what }); };
  put("spas", 118, -387, 22, 43, 28); put("nik", -106, -167, 22, 36, 34); put("sen", 4, -278, 12, 16, 19); put("ugl", -187, -96, 20, 28, 31);
  put("bas", 225, -392, 62, 58, 7);
  [[-88, -124], [-60, -101], [-138, -23], [-163, -52]].forEach(function (p) { put("turret", p[0], p[1], 9, 26, 22); });
  put("turret", -72, -111, 12, 34, 22); put("turret", -147, -38, 12, 34, 22);
  put("tent", -101, -46, 9, 19, 14); put("tent", -80, -29, 9, 19, 14);
  put("dome", -20, -60, 11, 17, 10);
  put("quadriga", -40, 414, 13, 7.5, 26);
  put("marx", 5, 264, 5, 8); put("zhukov", -165, -22, 6, 8); put("minin", 196, -356, 6, 8.5);
  put("fountain", -24, 359, 10, 5); put("fountain", 21, 210, 9, 5);
  put("elka", -150, 20, 12, 22); put("elka", 84, -232, 11, 20);
  // the blue spruces under the Kremlin wall
  for (var i = 0; i < 15; i++) if (Math.abs(i - 9.5) > 1.6) put("fir", 100 - i * 14 + 6, -366 + i * 14.4 + 7, 5, 10);
  for (i = 0; i < 9; i++) { put("lamp", 170 - i * 27, -284 + i * 24.5, 2.4, 6); if (i < 8) put("lamp", 36 + i * 20, -22 + i * 23.4, 2, 5); }
  [[-50, 345], [-46, 372], [2, 375], [8, 350], [-60, 330], [-6, 340], [-75, 300], [30, 225], [-20, 200], [8, 180], [-150, 60], [-190, 30], [-120, 100]].forEach(function (p) { put("tree", p[0], p[1], 7, 10); });
  [[-68, 352], [14, 366], [-34, 326], [-60, 250], [-30, 150], [-140, -5], [-110, 40]].forEach(function (p) { put("lamp", p[0], p[1], 2.2, 5.6); });
  KIOSKS.forEach(function (k) { put("kiosk", k[0], k[1], 3.6, 3.3, 0, "kiosk"); });
  return out;
}
