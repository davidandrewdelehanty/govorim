// Accounts and sessions, without a third-party auth service.
//
// Login is OPTIONAL on this site: reading works signed out. An account
// exists so vocabulary, tips and progress follow you between devices, and
// so the admin (ADMIN_EMAIL) can reach restricted books and the dashboard.
//
// Storage is the R2 bucket the app already uses for user data, so there is
// no second database to run:
//     userdata/accounts/<sha256(email)>.json   one account
//     userdata/accounts/_index.json            emails + ids, for the admin list
//
// A user id is derived from the email (u_<sha256(email)[0..23]>) rather than
// random, which means the same person always lands on the same
// userdata/<id>/ prefix -- an account can be deleted and recreated without
// orphaning the vocabulary behind it.
//
// Sessions are a signed cookie rather than a stored session row: payload +
// HMAC-SHA256 over it with AUTH_SECRET. Verifying costs no round trip, and
// changing AUTH_SECRET invalidates every session at once. The trade-off is
// that a session cannot be revoked individually before it expires; at this
// scale that is the right trade.

import crypto from "node:crypto";
import {
  S3Client, GetObjectCommand, PutObjectCommand,
} from "@aws-sdk/client-s3";
import { r2Endpoint } from "./r2-endpoint.js";
import { isPublicSite } from "./site.js";
import COURSE_OUTLINE from "../src/courses-outline.js";
import { coursesDone } from "../src/courses.js";

const BUCKET = process.env.R2_BUCKET || "govorim-audio";

// Two sites share this bucket. DATA_PREFIX keeps their accounts, user data and
// forums apart -- unset (govorim) means the original top-level paths, so
// nothing existing moves; the public site sets DATA_PREFIX=samovar/ and gets
// its own namespace. Without this a public signup would land in the private
// site's account index.
const DATA_PREFIX = (function () {
  const p = (process.env.DATA_PREFIX || "").trim().replace(/^\/+|\/+$/g, "");
  return p ? p + "/" : "";
})();

const ACCOUNTS_PREFIX = DATA_PREFIX + "userdata/accounts";
// Exported for admin reads of per-user data files (vocab, progress, …), which
// live beside the accounts under the same site prefix.
export function userDataKey(userId, type) {
  return DATA_PREFIX + "userdata/" + userId + "/" + type + ".json";
}
const COOKIE_NAME = "gv_session";
const SESSION_DAYS = 30;

let s3 = null;
function getS3() {
  if (!s3) {
    s3 = new S3Client({
      region: "auto",
      endpoint: r2Endpoint(),
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3;
}

// ── small helpers ────────────────────────────────────────────────────────────

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function userIdFor(email) {
  const h = crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
  return "u_" + h.slice(0, 24);
}

function accountKey(email) {
  const h = crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
  return `${ACCOUNTS_PREFIX}/${h}.json`;
}

export function isAdminEmail(email) {
  const admin = normalizeEmail(process.env.ADMIN_EMAIL);
  return !!admin && normalizeEmail(email) === admin;
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(str) {
  return Buffer.from(String(str).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

// ── R2 access ────────────────────────────────────────────────────────────────

export async function r2GetJson(key) {
  try {
    const resp = await getS3().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return JSON.parse(await resp.Body.transformToString());
  } catch (e) {
    if (e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}

export async function r2PutJson(key, data) {
  await getS3().send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: JSON.stringify(data, null, 2),
    ContentType: "application/json",
  }));
}

// ── passwords ────────────────────────────────────────────────────────────────
//
// scrypt from node:crypto, so there is no native dependency to build on
// Vercel. Parameters are the Node defaults except for a raised cost: N=16384
// is ~100ms per hash on the function's CPU, slow enough to make a stolen
// hash expensive to attack and fast enough that a login does not time out.

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function scryptHash(password, salt) {
  return new Promise(function (resolve, reject) {
    crypto.scrypt(password, salt, SCRYPT.keylen, SCRYPT, function (err, key) {
      if (err) reject(err); else resolve(key);
    });
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scryptHash(password, salt);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, N, r, p, saltHex, keyHex] = parts;
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(keyHex, "hex");
    const actual = await new Promise(function (resolve, reject) {
      crypto.scrypt(password, salt, expected.length,
        { N: Number(N), r: Number(r), p: Number(p) },
        function (err, key) { if (err) reject(err); else resolve(key); });
    });
    // Constant-time: a length check first, because timingSafeEqual throws on
    // mismatched lengths and that throw would itself be a timing signal.
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function passwordProblem(password) {
  const pw = String(password || "");
  if (pw.length < 10) return "Password must be at least 10 characters.";
  if (pw.length > 200) return "Password must be under 200 characters.";
  // Deliberately no character-class rules: length is what matters, and
  // composition rules mostly produce Password1! and a sticky note.
  return null;
}

export function emailProblem(email) {
  const e = normalizeEmail(email);
  if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "Enter a valid email address.";
  if (e.length > 254) return "That email address is too long.";
  return null;
}

// ── accounts ─────────────────────────────────────────────────────────────────

export async function findAccount(email) {
  return r2GetJson(accountKey(email));
}

// Accounts created from now on start unapproved and cannot sign in until an
// admin approves them. Accounts that predate this flow have no `approved`
// field at all, and `isApproved` treats a missing field as approved, so every
// existing reader is grandfathered in without a migration pass.
export function isApproved(account) {
  if (!account) return false;
  if (isAdminEmail(account.email)) return true;
  return account.approved !== false;
}

export async function setApproval(email, approved) {
  const account = await findAccount(email);
  if (!account) return { error: "No account with that email." };
  account.approved = !!approved;
  account.approvedAt = approved ? Date.now() : null;
  await r2PutJson(accountKey(account.email), account);
  return { account };
}

export async function createAccount(email, password) {
  const e = normalizeEmail(email);
  const existing = await findAccount(e);
  if (existing) return { error: "An account with that email already exists." };
  const account = {
    id: userIdFor(e),
    email: e,
    passwordHash: await hashPassword(password),
    createdAt: Date.now(),
    lastLoginAt: null,
    // The private site vets every reader by hand. The public one cannot —
    // nobody signs up for a library and waits for a stranger to let them in —
    // so registration there is instant. Existing accounts are untouched either
    // way: isApproved() treats a missing flag as approved.
    approved: isAdminEmail(e) || isPublicSite(),
  };
  await r2PutJson(accountKey(e), account);
  await addToIndex(account);
  return { account };
}

// One shared file of per-day tallies: { "2026-08-30": { opens, anonOpens,
// logins } }. Read-merge-write with no transaction, so two events in the same
// instant can lose one — acceptable for counters nobody is billed against.
// Trimmed to the last 90 days so the file cannot grow without limit.
const DAILY_KEY = DATA_PREFIX + "userdata/_stats/daily.json";
// Every game played on the site: { days: { "2026-12-26": { hang: 3 } },
// guests: { hang: 1 } }. Signed-in players' own totals are in gameplays/<id>.
export const GAME_TALLY_KEY = DATA_PREFIX + "gameplays/_site.json";
export function gamePlaysKey(uid) { return DATA_PREFIX + "gameplays/" + uid + ".json"; }
export function todayKey(d) {
  const t = d ? new Date(d) : new Date();
  return t.getUTCFullYear() + "-" +
    String(t.getUTCMonth() + 1).padStart(2, "0") + "-" +
    String(t.getUTCDate()).padStart(2, "0");
}
export async function bumpDaily(field, n) {
  try {
    const all = (await r2GetJson(DAILY_KEY)) || {};
    const k = todayKey();
    const day = all[k] || {};
    day[field] = (day[field] || 0) + (n || 1);
    all[k] = day;
    const keep = Object.keys(all).sort().slice(-90);
    const trimmed = {};
    for (const key of keep) trimmed[key] = all[key];
    await r2PutJson(DAILY_KEY, trimmed);
  } catch (e) { /* a counter must never break the thing it counts */ }
}
// Which books were opened today, by filename — beside the day's count, so
// the panel can say which, not only how many. Capped so junk names cannot
// grow the file; a book already counted today keeps counting.
export async function bumpDailyBook(key, anon) {
  if (!key) return;
  try {
    const all = (await r2GetJson(DAILY_KEY)) || {};
    const k = todayKey();
    const day = all[k] || {};
    const books = day.books || {};
    if (books[key] !== undefined || Object.keys(books).length < 400) books[key] = (books[key] || 0) + 1;
    day.books = books;
    // The same opens, by signed-out readers only, so the day's page can say
    // which books the people who are not signed in were looking at.
    if (anon) {
      const ab = day.anonBooks || {};
      if (ab[key] !== undefined || Object.keys(ab).length < 400) ab[key] = (ab[key] || 0) + 1;
      day.anonBooks = ab;
    }
    all[k] = day;
    await r2PutJson(DAILY_KEY, all);
  } catch (e) { /* a counter must never break the thing it counts */ }
}
export async function readDaily() {
  return (await r2GetJson(DAILY_KEY)) || {};
}

// Called whenever a session is issued — on sign-in AND on signup, which it
// was not: a new account got its cookie without ever recording that it had
// been used, so the panel showed a dash beside someone signed in that second.
export async function touchLogin(account) {
  account.lastLoginAt = Date.now();
  account.lastSeenAt = account.lastLoginAt;
  // Counted from the day this field shipped; older accounts start at their
  // next sign-in, so the admin panel labels it "logins recorded" rather than
  // claiming a total the data does not go back far enough to know.
  account.loginCount = (account.loginCount || 0) + 1;
  await r2PutJson(accountKey(account.email), account);
  await bumpDaily("logins", 1);
}

// A thirty-day cookie means someone can read every day for a month and still
// show a month-old "last login", because they never typed a password again.
// This records that the account was actually used, at most one write a day.
// How stale "last seen" is allowed to get before it is written again. The
// panel reports this to the minute — "just now", "12 minutes ago" — so the
// old once-a-day guard made someone reading right now look nine hours idle.
// Five minutes keeps that readout honest at a dozen writes an hour for a
// reader who stays all afternoon, which is nothing against a page load.
const SEEN_STALE_MS = 5 * 60 * 1000;

export async function touchSeen(email) {
  try {
    const account = await findAccount(email);
    if (!account) return;
    if (account.lastSeenAt && Date.now() - account.lastSeenAt < SEEN_STALE_MS) return;
    account.lastSeenAt = Date.now();
    await r2PutJson(accountKey(account.email), account);
  } catch (e) {}
}

export async function setPassword(email, password) {
  const account = await findAccount(email);
  if (!account) return { error: "No account with that email." };
  account.passwordHash = await hashPassword(password);
  account.passwordChangedAt = Date.now();
  await r2PutJson(accountKey(account.email), account);
  return { account };
}

// The account index exists because the R2 API token is object-scoped -- it
// can read and write keys but cannot necessarily list the bucket -- so the
// admin user list is maintained here rather than discovered by a ListObjects
// call that may come back 403.
async function addToIndex(account) {
  const key = `${ACCOUNTS_PREFIX}/_index.json`;
  const index = (await r2GetJson(key)) || { users: [] };
  if (!index.users.some(function (u) { return u.email === account.email; })) {
    index.users.push({ id: account.id, email: account.email, createdAt: account.createdAt });
    await r2PutJson(key, index);
  }
}

// ── profiles: username and avatar ───────────────────────────────────────────

const USERNAMES_KEY = `${ACCOUNTS_PREFIX}/_usernames.json`;
const RESERVED = new Set(["admin", "administrator", "moderator", "mod", "root",
  "samovar", "govorim", "support", "staff", "system", "anonymous", "guest",
  "самовар", "говорим", "админ", "модератор"]);

// Compared case-insensitively and with ё as е, so two names that a reader
// would take for the same one cannot both be claimed.
export function usernameKey(name) {
  return String(name || "").trim().toLowerCase().replace(/ё/g, "е");
}

export function usernameProblem(name) {
  const n = String(name || "").trim();
  if (n.length < 3) return "A username needs at least 3 characters.";
  if (n.length > 24) return "A username can be at most 24 characters.";
  if (!/^[A-Za-zА-Яа-яЁё0-9_.-]+$/.test(n)) {
    return "Letters (Latin or Cyrillic), digits, and _ . - only — no spaces.";
  }
  if (!/[A-Za-zА-Яа-яЁё]/.test(n)) return "A username needs at least one letter.";
  if (/^[._-]|[._-]$/.test(n)) return "A username cannot start or end with _ . or -";
  if (RESERVED.has(usernameKey(n))) return "That username is reserved.";
  return null;
}

// The avatar is an id from the app's own drawn set; the server checks only
// its shape, so adding a drawing to the app needs no server change. A photo
// is the other kind: "photo:<user id>:<version>", which names whose picture
// it is so any page can draw it from the id alone — an annotation's author,
// a group's member list — without asking the server who that was.
const PHOTO_ID = /^photo:u_[0-9a-f]{24}:[a-z0-9]{1,12}$/;
export function avatarProblem(id) {
  if (id === "" || id === null) return null;
  if (PHOTO_ID.test(String(id))) return null;
  return /^[a-z0-9-]{1,32}$/.test(String(id)) ? null : "Unknown avatar.";
}

// ── avatar photos ───────────────────────────────────────────────────────────
//
// One small square JPEG per reader, beside their other data under the site's
// prefix. The app does the cropping and shrinking before it sends anything,
// so what arrives is already 256 pixels a side; the server's job is only to
// refuse what is not that — a file that is not a JPEG, or one too big to be
// the thing the app makes. The account records the photo's current id so a
// reader who tries a drawing can go back to their picture without uploading
// it again, and so nobody can set their avatar to somebody else's photo.

const PHOTO_MAX_BYTES = 200 * 1024;

function photoKey(userId) {
  return DATA_PREFIX + "userdata/" + userId + "/avatar.jpg";
}

export async function savePhoto(email, buf) {
  const account = await findAccount(email);
  if (!account) return { error: "No account." };
  if (!buf || buf.length < 100) return { error: "That image is empty." };
  if (buf.length > PHOTO_MAX_BYTES) return { error: "That image is too large." };
  if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return { error: "Not a JPEG image." };
  await getS3().send(new PutObjectCommand({
    Bucket: BUCKET, Key: photoKey(account.id), Body: buf,
    ContentType: "image/jpeg",
  }));
  const id = "photo:" + account.id + ":" + Date.now().toString(36);
  account.avatarPhoto = id;
  account.avatar = id;
  account.profileUpdatedAt = Date.now();
  await r2PutJson(accountKey(account.email), account);
  try { await updateBoardRow(account.id, { avatar: account.avatar }); } catch (e) {}
  return { account };
}

// ── leaderboards ────────────────────────────────────────────────────────────
//
// One file per site: { users: { [uid]: { name, avatar, learned, read, at } },
// built }. A row is rewritten whenever that reader's retired-words list or
// finished-books map is saved, and when their username or avatar changes, so
// reading the boards is one GET rather than a walk over every account. The
// counts are stored for every reader; only rows with a username are shown —
// that choice belongs to whoever draws the board, not to what is kept.
//
// Words count only when the review scheduler retired them: the learned list
// is written by practice and by nothing else, so its length is the number.
// Books count when marked read, and a book since un-marked does not.

const BOARDS_KEY = DATA_PREFIX + "userdata/_boards.json";
// Accounts kept off the boards — test accounts, mostly mine. Set
// HIDDEN_ACCOUNTS to a comma-separated list of email addresses. They are
// matched by the id each address hashes to, so no address is written into
// this file, into the board, or into anything the browser sees. A hidden
// account reads and practises exactly as before; it simply is not listed.
const HIDDEN_UIDS = new Set(String(process.env.HIDDEN_ACCOUNTS || "")
  .split(",").map(function (x) { return x.trim(); }).filter(Boolean)
  .map(function (x) { return userIdFor(x); }));
export function isHiddenUid(uid) { return HIDDEN_UIDS.has(String(uid || "")); }
// Why a board came back thin, for the reader who asks rather than for a log
// nobody reads. Set by the last read that had trouble.
let boardsError = "";

export function learnedCount(list) {
  if (!Array.isArray(list)) return 0;
  const seen = new Set();
  for (const v of list) {
    const k = String((v && v.ru) || "").trim().toLowerCase();
    if (k) seen.add(k);
  }
  return seen.size;
}

// Russian words read, from the day-by-day log the streak is built on. This
// is the board's measure rather than books finished: a reader of Бедная Лиза
// and a reader of Война и мир both finish one book, and those are not the
// same afternoon. Words are what was actually read either way.
export function wordsRead(stats) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return 0;
  let n = 0;
  for (const k of Object.keys(stats)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    n += Number((stats[k] || {}).read) || 0;
  }
  return Math.round(n);
}

// English words read in "Read in English" mode, from the same log — the
// English reader's board, kept apart from the Russian one.
export function wordsReadEn(stats) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return 0;
  let n = 0;
  for (const k of Object.keys(stats)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    n += Number((stats[k] || {}).readEn) || 0;
  }
  return Math.round(n);
}

// Vocabulary cards answered in review, from the same day-by-day log. Every
// answer counts, a learning-step repeat included — the board measures the
// work, which is what a reader can see grow in a day. (Words RETIRED take
// weeks of spaced reviews to reach, so they stay in the reader's own record.)
// From 28 Oct 2026 the board counts right answers only (practicedOk); the
// days before keep what they had, every answer, so nobody's total goes down.
export const REVIEWED_RIGHT_FROM = "2026-10-28";
export function cardsReviewed(stats) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return 0;
  let n = 0;
  for (const k of Object.keys(stats)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    const day = stats[k] || {};
    n += Number(k < REVIEWED_RIGHT_FROM ? day.practiced : day.practicedOk) || 0;
  }
  return Math.round(n);
}

// Songs listened to in the Music tab: each song once, however many plays.
export function songsCount(songs) {
  if (!songs || typeof songs !== "object" || Array.isArray(songs)) return 0;
  let n = 0;
  for (const k of Object.keys(songs)) if (songs[k] && (Number(songs[k].n) || 0) > 0) n++;
  return n;
}

// Case drills, for the leaderboard: right answers only (Oct 2026). It was
// the number of drills finished, which counted a run of wrong guesses the
// same as a run of right ones.
// Courses completed, from the reader's course progress file.
export function coursesCompleted(prog) {
  if (!prog || typeof prog !== "object" || Array.isArray(prog)) return 0;
  try { return coursesDone(COURSE_OUTLINE, prog); } catch (e) { return 0; }
}

export function drillsDone(drills) {
  if (!drills || typeof drills !== "object" || Array.isArray(drills)) return 0;
  return Math.round(Number(drills.correct) || 0);
}

// The declension and conjugation drills in the vocabulary review: right
// answers, the same way (Oct 2026). They live in the same drills file.
export function declRight(drills) {
  if (!drills || typeof drills !== "object" || Array.isArray(drills)) return 0;
  return Math.round(Number(drills.declRight) || 0);
}
export function conjRight(drills) {
  if (!drills || typeof drills !== "object" || Array.isArray(drills)) return 0;
  return Math.round(Number(drills.conjRight) || 0);
}

// Right answers in the practice drills and the course exercises, from the
// same day-by-day log (Oct 2026). Each drill writes its own daily counter when
// an answer is right: course (an exercise right for the first time), match
// (a round won at the first try), and quizOk, termsOk, numOk, clockOk, fracOk.
// Case, declension and conjugation drills keep theirs in the drills file.
export const STAT_BOARDS = { exRight: "course", matchWon: "match", quizRight: "quizOk", termsRight: "termsOk",
                             // Oct 29 2026: the counting and numbers-in-cases drills count toward Numerals right
                             numRight: ["numOk", "countOk", "numcaseOk"], clockRight: "clockOk", fracRight: "fracOk",
                             // Oct 27 2026: the Grammar tab's verb quiz and counting drills, and a chapter's own exercises
                             verbsRight: "verbsOk", bookRight: "bookOk" };
export function statSum(stats, field) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return 0;
  const fields = Array.isArray(field) ? field : [field];
  let n = 0;
  for (const k of Object.keys(stats)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    for (const f of fields) n += Number((stats[k] || {})[f]) || 0;
  }
  return Math.round(n);
}
export function statBoards(stats) {
  const out = {};
  for (const key of Object.keys(STAT_BOARDS)) out[key] = statSum(stats, STAT_BOARDS[key]);
  return out;
}

export function finishedCount(map) {
  if (!map || typeof map !== "object" || Array.isArray(map)) return 0;
  let n = 0;
  for (const k of Object.keys(map)) { const v = map[k]; if (v && !v.removed) n++; }
  return n;
}

async function boardsUpdate(fn) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let data = null, etag = null;
    try {
      const r = await getS3().send(new GetObjectCommand({ Bucket: BUCKET, Key: BOARDS_KEY }));
      data = JSON.parse(await r.Body.transformToString());
      etag = r.ETag || null;
    } catch (e) {
      if (!(e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404)) throw e;
    }
    const next = fn(data && data.users ? data : { users: {} });
    if (next === undefined) return data;
    const cmd = { Bucket: BUCKET, Key: BOARDS_KEY, Body: JSON.stringify(next), ContentType: "application/json" };
    if (etag) cmd.IfMatch = etag; else cmd.IfNoneMatch = "*";
    try {
      await getS3().send(new PutObjectCommand(cmd));
      return next;
    } catch (e) {
      const clash = e.name === "PreconditionFailed" || e.$metadata?.httpStatusCode === 412;
      if (!clash) throw e;
      await new Promise(function (r) { setTimeout(r, 40 + Math.random() * 120); });
    }
  }
  throw new Error("Leaderboard busy.");
}

// Every reader's board row as stored — counts for all accounts, named or
// not — for the admin panel's reader list.
export async function readBoardRows() {
  const b = await r2GetJson(BOARDS_KEY);
  return (b && b.users) || {};
}

export async function updateBoardRow(uid, patch) {
  if (isHiddenUid(uid)) return undefined;
  return boardsUpdate(function (b) {
    const cur = b.users[uid] || {};
    const row = Object.assign({}, cur, patch);
    const same = Object.keys(patch).every(function (k) { return cur[k] === patch[k]; });
    if (same) return undefined;
    row.at = Date.now();
    b.users[uid] = row;
    return b;
  });
}

// The first read after this ships finds no file, or one holding only the
// readers who happened to save something since. Everyone else's history is
// already in their own files, so the board is built once from those.
// Raised whenever the board learns to count something new, so the next read
// works that figure out for everyone instead of waiting for each reader to
// save something. Words read arrived this way: the rows built before it
// carried no word count at all, and the board looked empty.
const BOARDS_BUILD = 10;  // 10: verb quiz, counting drills, chapter exercises right; cards reviewed by right answers from Oct 28 (Oct 2026)
// earlier builds — 9: course exercises, match, quiz, grammar terms, numerals, clock and fractions right (Oct 2026)
// earlier builds — 8: declensions and conjugations right (Oct 2026)
// earlier builds — 7: courses completed (Oct 2026)
// earlier builds — 6: English words read (Oct 2026)
// earlier builds — 3: cards reviewed; 4: case drills and songs; 5: drills by right answers (Oct 2026)

async function buildBoards(deadline) {
  const started = Date.now();
  const stopBy = deadline || (started + 7000);
  const index = (await r2GetJson(`${ACCOUNTS_PREFIX}/_index.json`)) || { users: [] };
  const rows = {};
  let done = true;
  // Four reads per account, so they go in small batches rather than one at a
  // time: a site with fifty readers took longer than the request was allowed
  // to live and the board came back empty. What does not fit in the time is
  // left for the next read, and the build is only marked finished when every
  // account was reached.
  const one = async function (entry) {
    const account = await findAccount(entry.email).catch(function () { return null; });
    if (!account || !isApproved(account)) return;
    if (isHiddenUid(account.id)) return;
    const [learned, finished, stats, songs, drills, courses] = await Promise.all([
      r2GetJson(userDataKey(account.id, "learned")).catch(function () { return null; }),
      r2GetJson(userDataKey(account.id, "finished")).catch(function () { return null; }),
      r2GetJson(userDataKey(account.id, "stats")).catch(function () { return null; }),
      r2GetJson(userDataKey(account.id, "songs")).catch(function () { return null; }),
      r2GetJson(userDataKey(account.id, "drills")).catch(function () { return null; }),
      r2GetJson(userDataKey(account.id, "courses")).catch(function () { return null; }),
    ]);
    rows[account.id] = {
      name: account.username || "", avatar: account.avatar || "",
      learned: learnedCount(learned), read: finishedCount(finished),
      words: wordsRead(stats), wordsEn: wordsReadEn(stats), reviewed: cardsReviewed(stats),
      songs: songsCount(songs), drills: drillsDone(drills), courses: coursesCompleted(courses),
      decl: declRight(drills), conj: conjRight(drills), ...statBoards(stats), at: Date.now(),
    };
  };
  for (let i = 0; i < index.users.length; i += 6) {
    if (Date.now() > stopBy) { done = false; break; }
    await Promise.all(index.users.slice(i, i + 6).map(one));
  }
  return boardsUpdate(function (b) {
    for (const uid of Object.keys(rows)) {
      const cur = b.users[uid];
      // A row saved while this ran was written from the same files, only
      // later; it stays. Anything else is replaced by what the files say.
      if (cur && (cur.at || 0) > started) continue;
      b.users[uid] = rows[uid];
    }
    b.built = Date.now();
    if (done) b.build = BOARDS_BUILD;
    return b;
  });
}

export async function readBoards(limit) {
  let data = (await r2GetJson(BOARDS_KEY)) || null;
  if (!data || !data.built || (data.build || 0) < BOARDS_BUILD) {
    // A build that fails or runs out of time must not empty the board: what
    // is already on file is still the best answer available.
    try { data = (await buildBoards()) || data; } catch (e) { boardsError = e.message || String(e); }
  }
  const rows = Object.keys((data && data.users) || {})
    // A row already on file from before an account was hidden stays on file
    // — it is simply never read out again.
    .filter(function (uid) { return !isHiddenUid(uid); })
    .map(function (uid) { return data.users[uid]; })
    .filter(function (r) { return r && String(r.name || "").trim(); });
  const top = function (field) {
    return rows.filter(function (r) { return (r[field] || 0) > 0; })
      .sort(function (a, b) {
        return (b[field] || 0) - (a[field] || 0) || String(a.name).localeCompare(String(b.name), "ru");
      })
      .slice(0, limit || 100)
      .map(function (r) { return { name: r.name, avatar: r.avatar || "", n: r[field] || 0 }; });
  };
  return { learned: top("learned"), reviewed: top("reviewed"), words: top("words"), read: top("read"),
           wordsEn: top("wordsEn"),
           drills: top("drills"), songs: top("songs"), courses: top("courses"),
           decl: top("decl"), conj: top("conj"),
           exRight: top("exRight"), matchWon: top("matchWon"), quizRight: top("quizRight"), termsRight: top("termsRight"),
           ...Object.fromEntries(Object.keys(STAT_BOARDS).map(function (k) { return [k, top(k)]; })),
           since: (data && data.built) || null,
           building: !!(data && (data.build || 0) < BOARDS_BUILD),
           note: boardsError || "" };
}

// The photo itself, for the image URL. Null when there is none.
export async function readPhoto(userId) {
  if (!/^u_[0-9a-f]{24}$/.test(String(userId))) return null;
  try {
    const resp = await getS3().send(new GetObjectCommand({ Bucket: BUCKET, Key: photoKey(userId) }));
    return Buffer.from(await resp.Body.transformToByteArray());
  } catch (e) {
    if (e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}

// The account id behind a username, for showing another reader's badges.
// Null when nobody holds the name.
export async function uidForUsername(name) {
  const idx = (await r2GetJson(USERNAMES_KEY)) || {};
  const email = idx[usernameKey(name)];
  return email ? userIdFor(email) : null;
}

export async function isUsernameFree(name, email) {
  const idx = (await r2GetJson(USERNAMES_KEY)) || {};
  const owner = idx[usernameKey(name)];
  return !owner || owner === normalizeEmail(email);
}

// Set either or both. A username change releases the old name in the same
// write that claims the new one.
export async function setProfile(email, changes) {
  const account = await findAccount(email);
  if (!account) return { error: "No account." };
  const c = changes || {};
  if (c.username !== undefined) {
    const name = String(c.username || "").trim();
    const prob = usernameProblem(name);
    if (prob) return { error: prob };
    const idx = (await r2GetJson(USERNAMES_KEY)) || {};
    const k = usernameKey(name);
    const owner = idx[k];
    if (owner && owner !== account.email) return { error: "That username is taken." };
    if (account.username && usernameKey(account.username) !== k &&
        idx[usernameKey(account.username)] === account.email) {
      delete idx[usernameKey(account.username)];
    }
    idx[k] = account.email;
    await r2PutJson(USERNAMES_KEY, idx);
    account.username = name;
  }
  if (c.avatar !== undefined) {
    const prob = avatarProblem(c.avatar);
    if (prob) return { error: prob };
    // A photo id is only good for the photo this reader uploaded last.
    if (String(c.avatar).indexOf("photo:") === 0 && c.avatar !== account.avatarPhoto) {
      return { error: "Upload the photo again." };
    }
    account.avatar = c.avatar || "";
  }
  account.profileUpdatedAt = Date.now();
  await r2PutJson(accountKey(account.email), account);
  try {
    await updateBoardRow(account.id, { name: account.username || "", avatar: account.avatar || "" });
  } catch (e) {}
  return { account };
}

export async function listAccounts() {
  const index = (await r2GetJson(`${ACCOUNTS_PREFIX}/_index.json`)) || { users: [] };
  const users = [];
  for (const entry of index.users) {
    const account = await findAccount(entry.email);
    if (!account) continue;
    users.push({
      id: account.id,
      email: account.email,
      createdAt: account.createdAt,
      lastLoginAt: account.lastLoginAt || null,
      lastSeenAt: account.lastSeenAt || null,
      loginCount: account.loginCount || 0,
      isAdmin: isAdminEmail(account.email),
      approved: isApproved(account),
      grandfathered: account.approved === undefined && !isAdminEmail(account.email),
      approvedAt: account.approvedAt || null,
      username: account.username || "",
      avatar: account.avatar || "",
    });
  }
  users.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  return users;
}

// ── sessions ─────────────────────────────────────────────────────────────────

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) return null;
  return s;
}

export function signSession(account) {
  const s = secret();
  if (!s) throw new Error("AUTH_SECRET not configured");
  const payload = {
    uid: account.id,
    email: account.email,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
  const body = b64url(JSON.stringify(payload));
  const mac = b64url(crypto.createHmac("sha256", s).update(body).digest());
  return `${body}.${mac}`;
}

export function verifySessionToken(token) {
  const s = secret();
  if (!s || !token) return null;
  const dot = String(token).lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = crypto.createHmac("sha256", s).update(body).digest();
  const given = fromB64url(mac);
  if (given.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(given, expected)) return null;
  let payload;
  try { payload = JSON.parse(fromB64url(body).toString("utf8")); } catch { return null; }
  if (!payload || !payload.uid || !payload.exp || Date.now() > payload.exp) return null;
  return payload;
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return out;
}

export function setSessionCookie(res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  // HttpOnly so a script on the page cannot read it; SameSite=Lax so it
  // still rides along on ordinary navigations back to the site.
  res.setHeader("Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}

export function clearSessionCookie(res) {
  res.setHeader("Set-Cookie",
    `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

/** The signed-in user, or null. Never throws -- signed out is normal here. */
export function currentUser(req) {
  const payload = verifySessionToken(parseCookies(req)[COOKIE_NAME]);
  if (!payload) return null;
  return {
    id: payload.uid,
    email: payload.email,
    isAdmin: isAdminEmail(payload.email),
  };
}

/** Require any signed-in user; sends 401 and returns null if there is none. */
export function requireUser(req, res) {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: "Not signed in" });
    return null;
  }
  return user;
}

/** Require the admin account; sends 401/403 and returns null otherwise. */
export function requireAdminUser(req, res) {
  if (!process.env.ADMIN_EMAIL) {
    res.status(500).json({ error: "ADMIN_EMAIL not configured" });
    return null;
  }
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: "Not signed in" });
    return null;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return null;
  }
  return user;
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
