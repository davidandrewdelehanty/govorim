// The book catalogue, filtered by who is asking.
//
// The manifest moved out of public/ (where anyone could fetch it) into
// private/books/index.json, which is bundled into this function but never
// served as a static asset. Entries marked "restricted": true are stripped
// for everyone except the admin -- so a restricted book's title, author and
// chapter list do not leak to a signed-out visitor, and neither does the
// existence of the book.
//
// Restricted entries are returned to the admin with their file paths
// rewritten to /api/media?path=..., which is the only route that will serve
// those files (see api/media.js).

import fs from "node:fs";
import path from "node:path";
import { currentUser } from "../lib/auth.js";
import { isPublicSite } from "../lib/site.js";

function manifestPath() {
  return path.join(process.cwd(), "private", "books", "index.json");
}

function mediaUrl(relPath) {
  return "/api/media?path=" + encodeURIComponent(relPath);
}

// Rewrite the paths a restricted entry points at, so the client fetches
// them through the gate rather than from /books/ where they no longer are.
function gateEntry(entry) {
  const out = Object.assign({}, entry, { restricted: true });
  if (out.filename) out.fileUrl = mediaUrl(out.filename);
  if (out.audiobook && Array.isArray(out.audiobook.chapters)) {
    out.audiobook = Object.assign({}, out.audiobook, {
      chapterUrls: out.audiobook.chapters.map(mediaUrl),
    });
  }
  return out;
}

export default function handler(req, res) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(manifestPath(), "utf8"));
  } catch (e) {
    return res.status(500).json({ error: "Catalogue unavailable: " + (e.message || e) });
  }
  if (!Array.isArray(list)) return res.status(500).json({ error: "Catalogue is malformed" });

  const user = currentUser(req);
  const publicSiteEarly = isPublicSite();
  // Govorim is gated: no account, no catalogue. Registration is instant
  // (api/auth.js signup issues a session straight away), so this is a door,
  // not a waiting room.
  //
  // Samovar is not. Its gate offers "continue without an account", and
  // everything it lists is public-domain and explicitly opted in with
  // "public": true — restricted entries do not exist on this deployment at
  // all (see the loop below). A signed-out visitor therefore gets exactly the
  // same list a signed-in one does; the account only buys vocabulary sync.
  if (!user && !publicSiteEarly) {
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(401).json({ error: "An account is required to browse the library." });
  }
  const isAdmin = !!(user && user.isAdmin);

  // On the public deployment a book must opt IN. An entry with no "public"
  // flag is private, so adding a book can never publish it by accident -- the
  // failure mode of a default-true flag is the one that matters here.
  //
  // Note this only hides the entry. The files it points at are static assets,
  // so they are removed from the public build entirely by
  // scripts/prune-public.mjs; filtering a list does not unpublish a file.
  const publicSite = isPublicSite();

  const books = [];
  for (const entry of list) {
    // The site is for learners of Russian: books in English are not listed.
    // (A Russian book's English column is part of that book, not an entry.)
    if (entry && (entry.lang === "en" || entry.category === "Song Lyrics")) continue;
    if (entry && entry.restricted) {
      // Restricted books are admin-only on the private site and simply do not
      // exist on the public one.
      if (isAdmin && !publicSite) books.push(gateEntry(entry));
      continue;
    }
    if (publicSite && !(entry && entry.public === true)) continue;
    // Audio is opted in separately from the text. Most public books are
    // text-only, so the audiobook block is dropped rather than left pointing at
    // recordings the public build never ships.
    if (publicSite && entry.audiobook) {
      // "publicAudiobook" is a second recording for the public site only. It
      // exists because a book can have a commercial recording here -- often a
      // hand-aligned one -- and a public-domain LibriVox reading that is the
      // only one the public site may ship. Without it the two would have to be
      // separate catalogue entries pointing at the same text.
      if (entry.publicAudiobook) {
        books.push(Object.assign({}, entry, { audiobook: entry.publicAudiobook }));
        continue;
      }
      if (entry.publicAudio !== true) {
        const noAudio = Object.assign({}, entry);
        delete noAudio.audiobook;
        books.push(noAudio);
        continue;
      }
    }
    books.push(entry);
  }

  // The alternate recording is a server-side selector, never something the
  // client chooses, so it is stripped from every response on both sites.
  const clean = books.map(function (b) {
    if (!b || !b.publicAudiobook) return b;
    const out = Object.assign({}, b);
    delete out.publicAudiobook;
    return out;
  });

  // Never cache at the edge: the response depends on the session cookie, and
  // a shared cache would hand one visitor's catalogue to the next one.
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json(clean);
}
