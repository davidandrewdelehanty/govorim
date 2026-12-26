// The rules of «Бухать», with no drawing in them: walk from Красная площадь to
// the Большой театр. Vodka is what moves your legs. Everything anyone says is
// [Russian, English], and only ever shown as text.
import { START, GOAL, KIOSKS, placeName } from "./moscow.js";

export var PRICE = 500, GLASSES = 5, STRIDE = 110;       // metres walked on one glass
var pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
var between = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
var cap = function (n) { return Math.max(0, Math.min(100, n)); };
export var turnTo = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };

var YELL = {
  gop: [["Эй, блядь, стой!", "Hey, stop, for fuck's sake!"], ["Иди сюда, сука!", "Come here, bitch!"], ["Ты чё, охуел?", "Have you lost your fucking mind?"], ["Гони бабки, сука!", "Hand over the cash, bitch!"], ["Тебе пиздец!", "You're fucked!"]],
  cop: [["Стоять, блядь!", "Don't move, damn it!"], ["Документы, сука!", "Papers, bitch!"], ["Куда идёшь, блядь?", "Where the fuck are you going?"], ["Ты пьяный, что ли, блядь?", "Are you fucking drunk or what?"]],
};
var FINE = [["Штраф, блядь!", "That's a fucking fine!"], ["Деньги давай, сука!", "Give me the money, bitch!"], ["Ты пьяный! Плати, блядь!", "You're drunk! Pay up, damn it!"]];
var LET_GO = [["Иди на хуй отсюда!", "Get the fuck out of here!"], ["Вали домой, блядь!", "Piss off home!"]];
var TAUNT = [["На, сука!", "Take that, bitch!"], ["Получай, блядь!", "Have some of that!"], ["Ну что, сука?", "Well, bitch?"]];
var OUCH = [["Ай, блядь!", "Ow, fuck!"], ["Ёб твою мать!", "Motherfucker!"]];
var BEG = [["Дай денег, пожалуйста!", "Give me some money, please!"], ["Ой! Извините!", "Oh! Sorry! (Your wallet feels lighter.)"], ["Мне нужно на метро!", "I need money for the metro!"]];
var BUMP = [["Осторожно!", "Careful!"], ["Извините.", "Excuse me."], ["С Новым годом!", "Happy New Year!"]];

export function begin(town) {
  return { town: town, toTheatre: town.field([[GOAL.x, GOAL.y]]), toVodka: town.field(KIOSKS),
    x: START.x, y: START.y, a: START.a, fuel: 0, glasses: GLASSES, drunk: 0, health: 100, money: 5000, time: 0, wins: 0,
    folks: [], mode: "walk", fight: null, target: null, stuck: 0, spawn: 0, speech: null, sounds: [],
    note: ["Без водки ноги не идут. Выпейте!", "Your legs won't go without vodka. Have a drink!"] };
}
var say = function (g, who, words, secs) { g.speech = { who: who, words: words, until: g.time + (secs || 2.6) }; };
var sound = function (g, name) { g.sounds.push(name); };
var open = function (g, x, y) { var b = g.town.blocked; return !b(x, y) && !b(x + .7, y) && !b(x - .7, y) && !b(x, y + .7) && !b(x, y - .7); };
var apart = function (g, o) { return Math.hypot(o.x - g.x, o.y - g.y); };
var sees = function (g, o) {
  var d = apart(g, o);
  for (var i = 2; i < d; i += 2) if (g.town.blocked(g.x + (o.x - g.x) * i / d, g.y + (o.y - g.y) * i / d)) return false;
  return true;
};
export var pace = function (g) { return 2.8 + g.drunk * .075; };

export function drink(g) {
  if (g.glasses < 1 || (g.mode !== "walk" && g.mode !== "fight")) return;
  g.glasses--; g.fuel += STRIDE; g.drunk = cap(g.drunk + 14); g.health = cap(g.health + 20);
  g.gulp = g.time + 1; sound(g, "gulp");
  g.note = g.drunk > 80 ? ["Вы очень пьяный!", "You are very drunk!"] : ["На здоровье! Идите!", "Good health! Off you go!"];
}
export var kioskNear = function (g) { return KIOSKS.some(function (k) { return Math.hypot(k[0] - g.x, k[1] - g.y) < 6.5; }); };
export function buy(g) {
  if (g.mode !== "walk" || !kioskNear(g)) return;
  if (g.money < PRICE) { g.note = ["Нет денег!", "No money!"]; return; }
  g.money -= PRICE; g.glasses += GLASSES; sound(g, "coins");
  g.note = ["Вот водка. Спасибо!", "Here's your vodka. Thank you!"];
}

// Someone to ask, within a few steps and in front of you.
export function passerby(g) {
  var best = null, far = 7;
  g.folks.forEach(function (o) {
    var d = apart(g, o);
    if (o.kind === "man" && d < far && Math.abs(turnTo(Math.atan2(o.y - g.y, o.x - g.x) - g.a)) < .9 && sees(g, o)) { best = o; far = d; }
  });
  return best;
}
// The true way there, from where you stand and the way you face.
export function directions(g, field) {
  var m = field.metres(g.x, g.y), p = field.ahead(g.x, g.y, 90);
  if (m < 0 || !p) return null;
  if (m < 14) return ["Это здесь!", "It's right here!"];
  var d = turnTo(Math.atan2(p.y - g.y, p.x - g.x) - g.a);
  var way = Math.abs(d) < .5 ? ["Идите прямо.", "Go straight."] : Math.abs(d) > 2.4 ? ["Идите назад.", "Go back."] : d > 0 ? ["Идите налево.", "Go left."] : ["Идите направо.", "Go right."];
  var how = m < 150 ? ["Это близко.", "It's near."] : m > 500 ? ["Это далеко.", "It's far."] : ["Это недалеко.", "It's not far."];
  return [way[0] + " " + how[0], way[1] + " " + how[1]];
}
export function ask(g, what) {
  var o = passerby(g);
  if (!o || g.mode !== "walk") return;
  g.target = null; o.wait = g.time + 3.5; o.calm = g.time + 25;       // someone you've spoken to won't rob you
  if (o.lost === undefined) o.lost = Math.random() < .12;
  g.note = what === "vodka" ? ["— Извините, где водка?", "Excuse me, where is there vodka?"] : ["— Извините, где Большой театр?", "Excuse me, where is the Bolshoi Theatre?"];
  say(g, o, o.lost ? ["Я не знаю. Извините.", "I don't know. Sorry."] : directions(g, what === "vodka" ? g.toVodka : g.toTheatre) || ["Я не знаю.", "I don't know."], 4.5);
}

function crowd(g) {
  var want = { man: 9, cop: 3, gop: 5 }, have = { man: 0, cop: 0, gop: 0 };
  g.folks = g.folks.filter(function (o) { return apart(g, o) < 95; });
  g.folks.forEach(function (o) { have[o.kind]++; });
  Object.keys(want).forEach(function (kind) {
    if (have[kind] >= want[kind] || (kind !== "man" && g.time < 12)) return;
    for (var i = 0; i < 12; i++) {
      var b = Math.random() * 6.283, r = (kind === "man" ? 18 : 38) + Math.random() * 42, x = g.x + Math.cos(b) * r, y = g.y + Math.sin(b) * r;
      if (!open(g, x, y) || g.toTheatre.metres(x, y) < 0) continue;
      g.folks.push({ kind: kind, look: between(0, 99), x: x, y: y, a: Math.random() * 6.283, step: Math.random(), nosy: Math.random() < .5, calm: 0 });
      return;
    }
  });
}

export function win(g) { return Math.round(g.money + g.health * 20 + g.wins * 300 + Math.max(0, 3000 - g.time * 5)); }
var over = function (g, won, words) { g.mode = won ? "won" : "lost"; g.note = words; g.fight = null; g.target = null; };

// One moment of the walk. keys: { turn: -1..1 (right is minus), go: -1..1 }
export function step(g, dt, keys) {
  g.time += dt;
  if (g.speech && g.time > g.speech.until) g.speech = null;
  if (g.mode === "fight") return brawl(g, dt);
  if (g.mode !== "walk") return;
  g.drunk = cap(g.drunk - dt * .42);

  var turn = keys.turn * 2.1, go = keys.go;
  if (turn || go) g.target = null;
  if (g.target) {
    var off = turnTo(Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.a), left = Math.hypot(g.target.x - g.x, g.target.y - g.y);
    turn = Math.max(-3, Math.min(3, off * 6)); go = Math.abs(off) < .7 ? 1 : 0;
    if (left < 1.2 || (g.target.look && Math.abs(off) < .06)) { g.target = null; go = 0; }
  }
  g.a = turnTo(g.a + turn * dt);
  g.moving = false;
  if (go && g.fuel <= 0) {
    if (g.glasses < 1 && !(kioskNear(g) && g.money >= PRICE)) return over(g, false, ["Вы трезвый. Ноги не идут!", "You're sober. Your legs won't go!"]);
    g.note = g.glasses ? ["Без водки ноги не идут. Выпейте!", "Your legs won't go without vodka. Have a drink!"] : ["Купите водку!", "Buy some vodka!"];
    g.target = null;
  } else if (go) {
    var v = pace(g) * (go < 0 ? -.5 : 1) * dt, was = [g.x, g.y];
    g.a = turnTo(g.a + (Math.sin(g.time * .9) + Math.sin(g.time * .37)) * g.drunk / 100 * .3 * dt);
    var nx = g.x + Math.cos(g.a) * v, ny = g.y + Math.sin(g.a) * v;
    if (open(g, nx, ny)) { g.x = nx; g.y = ny; } else if (open(g, nx, g.y)) g.x = nx; else if (open(g, g.x, ny)) g.y = ny;
    var moved = Math.hypot(g.x - was[0], g.y - was[1]);
    g.fuel = Math.max(0, g.fuel - moved); g.moving = moved > 0;
    g.stuck = moved < Math.abs(v) * .3 ? g.stuck + dt : 0;
    if (g.stuck > .5) { g.target = null; g.stuck = 0; }
    if (g.fuel < 45 && !g.glasses && g.fuel > 0) g.note = ["Водки нет! Найдите киоск!", "Out of vodka! Find a kiosk!"];
  }
  if (Math.hypot(GOAL.x - g.x, GOAL.y - g.y) < 12) return over(g, true, ["Вот Большой театр! Вы пришли!", "Here is the Bolshoi! You made it!"]);

  g.spawn -= dt;
  if (g.spawn <= 0) { crowd(g); g.spawn = .5; }
  for (var i = 0; i < g.folks.length; i++) {
    var o = g.folks[i], d = apart(g, o), calm = o.calm > g.time;
    if (o.wait > g.time) { o.a = Math.atan2(g.y - o.y, g.x - o.x); continue; }
    var hunts = !calm && (o.kind === "man" ? o.nosy && d < 9 : d < (o.kind === "gop" ? 28 : 22)) && sees(g, o);
    if (hunts && !o.seen && o.kind !== "man") { o.seen = true; say(g, o, pick(YELL[o.kind])); if (o.kind === "cop") sound(g, "whistle"); }
    if (hunts) o.a = Math.atan2(g.y - o.y, g.x - o.x);
    var speed = (hunts ? { man: 1.5, cop: 3.6, gop: 4.6 }[o.kind] : 1.2) * dt, ox = o.x + Math.cos(o.a) * speed, oy = o.y + Math.sin(o.a) * speed;
    if (open(g, ox, oy)) { o.x = ox; o.y = oy; } else if (hunts && open(g, ox, o.y)) o.x = ox; else if (hunts && open(g, o.x, oy)) o.y = oy; else o.a = Math.random() * 6.283;
    o.step += speed;
    if (calm || d > 1.6) continue;
    if (o.kind === "gop") {
      g.target = null; g.mode = "fight";
      var strong = 46 + Math.min(4, g.wins) * 10;
      g.fight = { foe: o, look: o.look % 3, hp: strong, max: strong, pose: "guardL", phase: "idle", left: 1.2, block: 0, cool: 0, swing: null };
      say(g, "foe", pick(YELL.gop), 2.2);
      g.note = ["Драка! Бейте, где нет кулака.", "Fight! Hit the side his fist isn't guarding."];
      return;
    }
    o.calm = g.time + 14; o.a = g.a + Math.PI + (Math.random() - .5); o.seen = false;
    var pays = g.money > 0 && Math.random() < (o.kind === "cop" ? .75 : .6);
    if (!pays) { say(g, o, pick(o.kind === "cop" ? LET_GO : BUMP)); continue; }
    var loss = Math.min(g.money, o.kind === "cop" ? between(5, 15) * 100 : between(1, 5) * 50);
    g.money -= loss; sound(g, "coins");
    say(g, o, pick(o.kind === "cop" ? FINE : BEG));
    g.note = ["Минус " + loss + " рублей.", loss + " roubles gone."];
  }
}

// ── Драка ───────────────────────────────────────────────────────────────────
var guards = function (f) { f.phase = "idle"; f.pose = Math.random() < .5 ? "guardL" : "guardR"; f.left = .5 + Math.random() * .7; };
export function punch(g, side) {
  var f = g.fight;
  if (!f || f.cool > 0 || f.phase === "down") return;
  f.cool = .38; f.swing = { side: side, left: .2 };
  var shut = f.phase === "idle" && f.pose === "guard" + side;
  if (shut) { f.hp -= 2; sound(g, "miss"); g.note = ["Блок! Бейте с другой стороны.", "Blocked! Hit the other side."]; return; }
  f.hp -= between(7, 12) + (f.phase === "tired" ? 5 : 0); sound(g, "punch");
  if (f.hp <= 0) {
    f.hp = 0; f.phase = "down"; f.pose = "down"; f.left = 1.7;
    var cash = between(6, 18) * 100, found = Math.random() < .5 ? 2 : 0;
    g.money += cash; g.glasses += found; g.wins++; sound(g, "coins");
    say(g, "foe", ["Хватит! Не бей!", "Enough! Don't hit me!"], 1.6);
    g.note = ["Вы победили! Плюс " + cash + " рублей" + (found ? " и водка." : "."), "You won! " + cash + " roubles from his wallet" + (found ? ", and two glasses of vodka." : ".")];
    return;
  }
  if (f.phase === "wind" && Math.random() < .6) return;                // sometimes he swings through it
  f.phase = "hurt"; f.pose = "hurt"; f.left = .32;
  if (Math.random() < .35) say(g, "foe", pick(OUCH), 1.2);
}
export function block(g) { var f = g.fight; if (f && f.cool <= 0 && f.phase !== "down") { f.block = .6; f.cool = .75; } }
function brawl(g, dt) {
  var f = g.fight;
  f.left -= dt; f.cool = Math.max(0, f.cool - dt); f.block = Math.max(0, f.block - dt); f.shake = Math.max(0, (f.shake || 0) - dt);
  if (f.swing && (f.swing.left -= dt) <= 0) f.swing = null;
  if (f.left > 0) return;
  if (f.phase === "idle") {
    if (Math.random() < .62) { f.phase = "wind"; f.pose = Math.random() < .5 ? "windL" : "windR"; f.left = Math.max(.42, .72 - g.wins * .06); } else guards(f);
  } else if (f.phase === "wind") {
    f.phase = "hit"; f.pose = f.pose === "windL" ? "hitL" : "hitR"; f.left = .24;
    if (f.block > 0) { g.health = cap(g.health - 2); sound(g, "miss"); g.note = ["Хороший блок! Теперь бейте!", "Good block! Now hit him!"]; f.blocked = true; }
    else { g.health = cap(g.health - between(11, 18)); f.shake = .3; f.blocked = false; sound(g, "thud"); if (Math.random() < .5) say(g, "foe", pick(TAUNT), 1.3); }
    if (g.health <= 0) return over(g, false, ["Вас побили. Конец.", "You've been beaten up. The end."]);
  } else if (f.phase === "hit") {
    if (f.blocked) { f.phase = "tired"; f.pose = "tired"; f.left = .8; } else guards(f);
  } else if (f.phase === "down") {
    g.folks = g.folks.filter(function (o) { return o !== f.foe; });
    g.folks.forEach(function (o) { if (o.kind === "gop") o.calm = Math.max(o.calm, g.time + 6); });
    g.fight = null; g.mode = "walk"; g.speech = null;
  } else guards(f);
}
export { placeName };
