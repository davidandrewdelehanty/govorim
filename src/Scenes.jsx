// The people across the table: two animated pixel-art scenes drawn on a small
// canvas and scaled up with hard edges. A New Year's table for «Дурак», a
// casino for «Очко». All drawn here, square by square.
import { useEffect, useRef } from "react";

var W = 192, H = 112, NEAR = 30;          // NEAR: the strip at your own edge of the table

function kit(c) {
  var box = function (x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // A filled oval built from rows of squares, so its edge stays blocky.
  var oval = function (cx, cy, rx, ry, color) {
    for (var y = -ry; y <= ry; y++) {
      var half = Math.round(rx * Math.sqrt(1 - (y * y) / ((ry + .4) * (ry + .4))));
      box(cx - half, cy + y, half * 2 + 1, 1, color);
    }
  };
  return { box: box, oval: oval };
}

// One person behind the table, centred on x, shoulders ending at y = base.
// p: coat, skin, hair, hat ("ushanka" or "kubanka"), fur, beard, moustache, lady, braid, bowtie.
function person(k, x, base, p, t, seed) {
  var box = k.box, oval = k.oval;
  var bob = Math.floor((t + seed * 5) / 7) % 2;                 // breathing
  var blink = (t + seed * 11) % 31 < 2;
  var talk = Math.floor((t + seed * 17) / 24) % 3 === 0 && t % 4 < 2;
  var y = base - 46 + bob;
  // body
  oval(x, y + 40, 18, 11, p.coat);
  box(x - 18, y + 40, 37, base - (y + 40), p.coat);
  if (p.lady) box(x - 5, y + 30, 11, 6, p.skin);
  else { box(x - 4, y + 30, 9, 9, "#efe9dc"); box(x - 1, y + 33, 3, base - y - 33, p.lapel || "#1c1a22"); }
  if (p.bowtie) { box(x - 5, y + 31, 4, 4, "#b3202c"); box(x + 2, y + 31, 4, 4, "#b3202c"); box(x - 1, y + 32, 3, 2, "#7c141d"); }
  if (p.pearls) for (var q = -5; q <= 5; q += 2) box(x + q, y + 33 - Math.round(q * q / 12), 1, 1, "#fff6dc");
  // long hair behind the face
  if (p.lady && !p.hat) { oval(x, y + 14, 12, 9, p.hair); box(x - 13, y + 14, 5, 20, p.hair); box(x + 9, y + 14, 5, 20, p.hair); }
  // neck, face, ears
  box(x - 3, y + 26, 7, 6, p.skin);
  box(x - 11, y + 18, 2, 5, p.skin); box(x + 10, y + 18, 2, 5, p.skin);
  oval(x, y + 19, 9, 10, p.skin);
  if (!p.hat) { oval(x, y + 11, 9, 4, p.hair); box(x - 9, y + 12, 3, 7, p.hair); box(x + 7, y + 12, 3, 7, p.hair); }
  // eyes, brows, nose, cheeks
  box(x - 5, y + 16, 3, 1, p.hair); box(x + 3, y + 16, 3, 1, p.hair);
  if (blink) { box(x - 5, y + 19, 3, 1, "#3a2418"); box(x + 3, y + 19, 3, 1, "#3a2418"); }
  else { box(x - 4, y + 18, 2, 2, "#22150f"); box(x + 3, y + 18, 2, 2, "#22150f"); }
  box(x, y + 20, 2, 3, "#c98a6c");
  box(x - 7, y + 22, 2, 2, "#e08a7a"); box(x + 6, y + 22, 2, 2, "#e08a7a");
  // beard, moustache, mouth
  if (p.beard) { oval(x, y + 28, 8, 5, p.hair); box(x - 9, y + 20, 2, 7, p.hair); box(x + 8, y + 20, 2, 7, p.hair); }
  if (p.moustache || p.beard) { box(x - 5, y + 23, 5, 2, p.hair); box(x + 1, y + 23, 5, 2, p.hair); }
  box(x - 2, y + 25, 5, talk ? 3 : 1, p.lady ? "#b3202c" : "#6e2f28");
  // a braid over one shoulder
  if (p.braid) for (var b = 0; b < 6; b++) box(x + 10 - (b & 1), y + 27 + b * 3, 4, 3, b & 1 ? "#a8691f" : p.hair);
  if (p.hat === "kubanka") {                       // the Cossacks' flat round cap
    box(x - 8, y + 12, 3, 5, p.hair); box(x + 6, y + 12, 3, 5, p.hair);
    box(x - 11, y + 2, 23, 11, p.fur);
    box(x - 10, y, 21, 3, "#b3202c"); box(x - 1, y, 3, 3, "#ffd23f"); box(x - 5, y + 1, 11, 1, "#ffd23f");
    for (var f = -10; f <= 10; f += 3) { box(x + f, y + 4 + (f & 1) * 2, 2, 2, "rgba(255,255,255,.16)"); box(x + f + 1, y + 9 + (f & 1), 2, 2, "rgba(0,0,0,.35)"); }
  }
  if (p.hat === "ushanka") {
    oval(x, y + 6, 11, 7, p.cap);
    box(x - 14, y + 9, 6, 17, p.cap); box(x + 9, y + 9, 6, 17, p.cap);          // ear flaps
    box(x - 14, y + 24, 6, 3, p.fur); box(x + 9, y + 24, 6, 3, p.fur);
    box(x - 11, y + 8, 23, 6, p.fur);
    for (var i = -10; i <= 10; i += 3) box(x + i, y + 8 + (i & 1) * 3, 1, 1, "rgba(255,255,255,.28)");
    box(x - 1, y + 9, 3, 3, "#c92a2a"); box(x, y + 10, 1, 1, "#ffd23f");         // the star
  }
}

function bottle(k, x, y, glass, label, cap) {
  k.box(x + 2, y, 3, 6, glass); k.box(x + 2, y - 2, 3, 3, cap);
  k.box(x, y + 6, 7, 15, glass); k.box(x + 1, y + 5, 5, 1, glass);
  k.box(x, y + 11, 7, 6, label); k.box(x + 1, y + 7, 1, 3, "rgba(255,255,255,.7)");
}
function glass(k, x, y, drink) {
  k.box(x, y, 6, 8, "rgba(220,240,255,.55)"); k.box(x + 1, y + 3, 4, 4, drink); k.box(x + 1, y + 8, 4, 1, "rgba(220,240,255,.8)");
}
function plate(k, x, y) { k.oval(x, y, 13, 4, "#dfe6ee"); k.oval(x, y, 10, 3, "#fff"); }
function hand(k, x, y, skin, sleeve) { k.box(x - 1, y + 4, 8, 6, sleeve); k.box(x, y, 6, 5, skin); }

function newYear(k, t) {
  var box = k.box, oval = k.oval, i;
  // wall with a striped paper
  box(0, 0, W, H, "#6d2e33");
  for (i = 4; i < W; i += 12) box(i, 0, 3, H, "#7a3539");
  // window: night, moon, falling snow, a Kremlin tower
  box(56, 4, 80, 52, "#d9c6a0"); box(59, 7, 74, 46, "#14204a");
  oval(120, 16, 5, 5, "#fbf3c4");
  box(68, 28, 14, 25, "#3a1f2e"); box(70, 22, 10, 6, "#2e5b46"); box(73, 16, 4, 6, "#2e5b46"); box(74, 12, 2, 3, "#ff4b3e");
  box(73, 33, 4, 4, "#ffd76a");
  box(59, 48, 74, 5, "#dfeaf5");
  for (i = 0; i < 34; i++) {
    var sx = 60 + ((i * 29 + Math.round(Math.sin((t + i * 7) / 6) * 3)) % 72 + 72) % 72;
    box(sx, 7 + ((i * 17 + t * (1 + i % 2)) % 45), 1, 1, "#fff");
  }
  box(95, 7, 2, 46, "#d9c6a0"); box(59, 29, 74, 2, "#d9c6a0");
  // fir tree with blinking lights
  for (i = 0; i < 4; i++) for (var r = 0; r < 12; r++) box(172 - 4 - r - i * 2, 8 + i * 12 + r, (4 + r + i * 2) * 2 - 6 + 6, 1, i % 2 ? "#1f6b3c" : "#26804a");
  box(169, 62, 6, 8, "#5a3a22");
  var lamps = [[172, 14], [167, 24], [178, 29], [163, 37], [174, 41], [183, 47], [160, 52], [170, 55], [180, 59]];
  var hues = ["#ff5a4f", "#ffd23f", "#54c7ff", "#ff8ce0"];
  lamps.forEach(function (p, n) { box(p[0], p[1], 2, 2, (Math.floor(t / 4) + n) % 3 ? hues[n % 4] : "#40513f"); });
  box(171, 3, 2, 6, "#ff3b30"); box(169, 5, 6, 2, "#ff3b30");
  // garland
  for (i = 0; i < W; i += 6) {
    var gy = 1 + Math.round(Math.abs(Math.sin(i / 17)) * 4);
    box(i, gy, 6, 1, "#1d5a34"); box(i + 2, gy + 1, 2, 2, (i / 6 + Math.floor(t / 5)) % 2 ? hues[(i / 6) % 4] : "#8a8a8a");
  }
  // the company
  person(k, 34, 82, { coat: "#3d5a80", skin: "#eab893", hair: "#4a2c1a", moustache: true, hat: "kubanka", fur: "#2b2422" }, t, 1);
  person(k, 96, 80, { coat: "#4a4a52", skin: "#e8b28c", hair: "#b9b4ad", beard: true, hat: "ushanka", cap: "#2f2f36", fur: "#77727a" }, t, 2);
  person(k, 156, 82, { coat: "#2f6b4f", skin: "#f0c09c", hair: "#c9862f", lady: true, braid: true }, t, 3);
  // table and cloth
  box(0, 80, W, 4, "#fbf7ee"); box(0, 84, W, 28, "#eee6d6");
  // the feast
  bottle(k, 8, 70, "#cfe6ee", "#c0392b", "#d9d9d9");                        // водка
  bottle(k, 59, 68, "#1f6b3c", "#f0d98c", "#e8b923");                      // шампанское
  bottle(k, 178, 71, "#7a3b12", "#f5ead0", "#c0392b");                     // квас
  plate(k, 35, 95);                                                        // оливье
  oval(35, 92, 10, 5, "#f3e6a8");
  for (i = 0; i < 14; i++) box(27 + (i * 7) % 17, 89 + (i * 3) % 6, 2, 2, ["#5a9e3a", "#e8862f", "#f6d0d0", "#fff7d8"][i % 4]);
  plate(k, 122, 97);                                                       // селёдка под шубой
  box(112, 90, 21, 3, "#8e2457"); box(111, 93, 23, 2, "#f2e3b0"); box(111, 95, 23, 2, "#e58a3a"); box(115, 89, 3, 1, "#4f9e3a"); box(125, 89, 2, 1, "#4f9e3a");
  plate(k, 79, 100);                                                       // чёрный хлеб
  box(71, 96, 7, 5, "#4a2a16"); box(79, 95, 7, 5, "#5a341c"); box(72, 97, 5, 1, "#7a4a28");
  plate(k, 157, 99);                                                       // мандарины
  oval(152, 96, 4, 4, "#f28c1b"); oval(161, 96, 4, 4, "#ff9d2e"); oval(156, 92, 4, 4, "#f9962a"); box(156, 87, 3, 2, "#3f8a34");
  plate(k, 179, 103); box(172, 100, 4, 3, "#5f8f2e"); box(178, 101, 8, 3, "#6fa23a"); // огурчики
  // glasses, and the one on the left raising a toast now and then
  var toast = t % 70 < 18;
  glass(k, 100, 84, "#f4d35e"); glass(k, 140, 85, "#c0392b");
  var lift = toast ? Math.min(t % 70, 18 - t % 70, 4) * 5 : 0;
  hand(k, 50, 84 - lift, "#eab893", "#3d5a80"); glass(k, 50, 78 - lift, "#f4f1ff");
  if (toast && lift >= 15) { box(58, 56, 1, 3, "#ffe066"); box(60, 59, 3, 1, "#ffe066"); box(48, 56, 1, 3, "#ffe066"); }
  // the middle player's fan of cards
  var sway = Math.floor(t / 9) % 2;
  for (i = 0; i < 4; i++) { box(83 + i * 6, 73 + (i === 1 || i === 2 ? 0 : 2) - (i === 2 && sway ? 2 : 0), 9, 13, "#fff"); box(84 + i * 6, 74 + (i === 1 || i === 2 ? 0 : 2) - (i === 2 && sway ? 2 : 0), 7, 11, "#93333f"); }
  hand(k, 80, 80, "#e8b28c", "#4a4a52"); hand(k, 108, 80, "#e8b28c", "#4a4a52");
  hand(k, 139, 78, "#f0c09c", "#2f6b4f");
}

function casino(k, t) {
  var box = k.box, oval = k.oval, i;
  box(0, 0, W, H, "#1c1030");
  // velvet curtains
  for (i = 0; i < 40; i += 6) { box(i, 0, 3, 84, "#8c1c2c"); box(i + 3, 0, 3, 84, "#66121f"); box(W - 6 - i, 0, 3, 84, "#66121f"); box(W - 3 - i, 0, 3, 84, "#8c1c2c"); }
  box(0, 0, W, 5, "#c9a13b");
  for (i = 0; i < W; i += 6) box(i + 1, 1, 3, 3, (i / 6 + Math.floor(t / 3)) % 3 ? "#8a6a1f" : "#fff3b0");
  // the sign
  var lit = t % 40 > 3;
  box(62, 8, 68, 17, "#2b0d1a"); box(64, 10, 64, 13, "#140610");
  var letters = { "О": "111101101101111", "Ч": "101101111001001", "К": "101110100110101" };
  "ОЧКО".split("").forEach(function (ch, n) {
    var bits = letters[ch];
    for (var b = 0; b < 15; b++) if (bits[b] === "1") box(79 + n * 9 + (b % 3) * 2, 11 + Math.floor(b / 3) * 2, 2, 2, lit ? "#ff5fa2" : "#6b2a47");
  });
  // chandelier
  box(48, 5, 1, 8, "#c9a13b"); oval(48, 16, 9, 2, "#c9a13b");
  [-8, -3, 3, 8].forEach(function (dx, n) { box(48 + dx, 12, 2, 3, "#ffe9a8"); box(48 + dx, 19, 1, 2, (Math.floor(t / 3) + n) % 4 ? "#9fd8ff" : "#fff"); });
  // roulette wheel, turning
  oval(146, 32, 16, 16, "#c9a13b"); oval(146, 32, 14, 14, "#5a2d16");
  for (i = 0; i < 20; i++) {
    var a = i / 20 * Math.PI * 2 + t / 9;
    box(145 + Math.cos(a) * 11, 31 + Math.sin(a) * 11, 3, 3, i === 0 ? "#1f9d45" : i % 2 ? "#c62828" : "#111");
  }
  oval(146, 32, 6, 6, "#c9a13b"); box(146 + Math.cos(-t / 4) * 8, 32 + Math.sin(-t / 4) * 8, 2, 2, "#fff");
  // the players and the banker
  person(k, 34, 82, { coat: "#7d1f5c", skin: "#f0c09c", hair: "#2a1a14", lady: true, pearls: true }, t, 4);
  person(k, 96, 76, { coat: "#14121a", skin: "#e3a97f", hair: "#1b1310", moustache: true, bowtie: true, lapel: "#14121a" }, t, 1);
  person(k, 158, 82, { coat: "#1f2c4d", skin: "#e8b28c", hair: "#8a8279", beard: true, lapel: "#b3202c" }, t, 6);
  // the table
  box(0, 79, W, 6, "#6b3f1f"); box(0, 80, W, 1, "#a5702f"); box(0, 85, W, 27, "#1d6b42");
  for (i = 0; i < W; i += 2) box(i, 93 + Math.round(Math.pow((i - 96) / 34, 2)), 2, 1, "#d8c26a");
  // chips
  [[14, 100, "#c62828", 4], [24, 103, "#1f35c4", 3], [66, 105, "#111", 5], [128, 104, "#c62828", 6], [140, 107, "#f2f2f2", 3], [172, 101, "#1f9d45", 5]].forEach(function (s) {
    for (var n = 0; n < s[3]; n++) { oval(s[0], s[1] - n * 2, 5, 2, s[2]); box(s[0] - 1, s[1] - 2 - n * 2, 3, 1, "#fff"); }
  });
  // the banker deals: a card slides from the shoe to one side, then the other
  box(116, 85, 14, 9, "#3b2413"); box(118, 83, 10, 6, "#93333f");
  var step = t % 40, toLeft = Math.floor(t / 40) % 2 === 0, f = Math.min(1, step / 12);
  var tx = toLeft ? 46 : 140, ty = toLeft ? 93 : 96;
  box(112 + (tx - 112) * f, 86 + (ty - 86) * f, 10, 13, "#fff"); box(113 + (tx - 112) * f, 87 + (ty - 86) * f, 8, 11, "#93333f");
  hand(k, 76, 82, "#e3a97f", "#14121a");
  hand(k, step < 8 ? 110 - step : 110, step < 8 ? 82 + Math.floor(step / 2) : 82, "#e3a97f", "#14121a");
  // her glass, sipped now and then; his cigar and its smoke
  var sip = t % 90 < 20 ? Math.min(t % 90, 20 - t % 90, 5) * 3 : 0;
  hand(k, 48, 84 - sip, "#f0c09c", "#7d1f5c");
  box(47, 74 - sip, 8, 5, "rgba(220,240,255,.6)"); box(48, 75 - sip, 6, 3, "#e2455a"); box(50, 79 - sip, 2, 5, "rgba(220,240,255,.8)");
  hand(k, 138, 82, "#e8b28c", "#1f2c4d"); box(129, 82, 10, 3, "#6b3f1f"); box(128, 82, 2, 3, t % 16 < 8 ? "#ff7a2f" : "#ffb347");
  for (i = 0; i < 5; i++) {
    var rise = (t + i * 8) % 40;
    box(128 + Math.round(Math.sin((rise + i) / 4) * 3), 78 - rise, 2 + (rise > 18), 2, "rgba(230,230,240," + (0.6 - rise / 75) + ")");
  }
}

// Your own edge of the table, seen from your chair: your hands, glass and plate.
function newYearNear(k, t) {
  var box = k.box, oval = k.oval, i;
  box(0, 0, W, NEAR, "#eee6d6");
  plate(k, 20, 12); oval(17, 10, 6, 3, "#f3e6a8"); box(14, 8, 2, 2, "#5a9e3a"); box(19, 10, 2, 2, "#e8862f"); box(26, 9, 8, 3, "#6fa23a");
  glass(k, 168, 5, "#f4d35e"); box(170, 6 - Math.floor(t / 3) % 3, 1, 1, "#fff");
  oval(146, 14, 5, 4, "#f28c1b"); box(146, 9, 3, 2, "#3f8a34");
  box(178, 14, 12, 2, "#c9ced6"); box(186, 8, 2, 10, "#c9ced6");           // fork
  for (i = 0; i < W; i += 8) box(i, 22, 4, 3, "#c0392b");
  box(0, 25, W, 5, "#d8cdb8");
  var tap = t % 50 < 6 ? 1 : 0;
  hand(k, 56, 20 - tap, "#e8b28c", "#35506e"); box(53, 26, 14, 4, "#35506e");
  hand(k, 130, 20, "#e8b28c", "#35506e"); box(127, 26, 14, 4, "#35506e");
}
function casinoNear(k, t) {
  var box = k.box, oval = k.oval, i;
  box(0, 0, W, NEAR, "#1d6b42");
  for (i = 0; i < W; i += 2) box(i, 2 + Math.round(Math.pow((i - 96) / 40, 2)), 2, 1, "#d8c26a");
  [[16, 17, "#c62828", 5], [28, 19, "#111", 3], [164, 18, "#1f35c4", 4], [177, 16, "#1f9d45", 6]].forEach(function (s) {
    for (var n = 0; n < s[3]; n++) { oval(s[0], s[1] - n * 2, 5, 2, s[2]); box(s[0] - 1, s[1] - 2 - n * 2, 3, 1, "#fff"); }
  });
  box(0, 22, W, 8, "#6b3f1f"); box(0, 22, W, 1, "#c9a13b"); box(0, 27, W, 3, "#4a2a12");
  var tap = t % 50 < 6 ? 1 : 0;
  hand(k, 56, 19 - tap, "#e8b28c", "#2a2a33"); box(53, 25, 14, 5, "#2a2a33");
  hand(k, 130, 19, "#e8b28c", "#2a2a33"); box(127, 25, 14, 5, "#2a2a33");
}

var SCENES = {
  newyear: { draw: newYear, h: H, label: "Friends at a New Year's table playing cards with you" },
  newyearNear: { draw: newYearNear, h: NEAR, label: "Your hands, glass and plate" },
  casino: { draw: casino, h: H, label: "A casino table with a banker and two players" },
  casinoNear: { draw: casinoNear, h: NEAR, label: "Your hands and chips" },
};

export default function Scene({ name }) {
  var ref = useRef(null);
  useEffect(function () {
    var canvas = ref.current, ctx = canvas && canvas.getContext("2d");
    if (!ctx) return;
    var k = kit(ctx), t = 0;
    var frame = function () { SCENES[name].draw(k, t++); };
    frame();
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var id = setInterval(frame, 140);
    return function () { clearInterval(id); };
  }, [name]);
  return <canvas ref={ref} width={W} height={SCENES[name].h} role="img" aria-label={SCENES[name].label}
    style={{ display: "block", width: "100%", height: "auto", imageRendering: "pixelated" }} />;
}
