#!/usr/bin/env python3
"""Where the verse lines of a verse play begin, for a book file that lost them.

«Горе от ума» is stored with each speech as one run-on paragraph. This reads the
lines from the RusDraCor edition (TEI, CC0) and records, for every speech, the
points in OUR text where a new printed line starts. The book file is not touched,
so no paragraph is renumbered. The reader draws a speech plain unless its text
still matches what was recorded here.

    python3 tools/verse_breaks.py griboyedov-gore-ot-uma.xml

Source: https://github.com/dracor-org/rusdracor (tei/griboyedov-gore-ot-uma.xml)
"""
import difflib
import json
import os
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BOOKS = ["gore-ot-uma-acts", "gore-ot-uma-spektakl"]
OUT = os.path.join(ROOT, "src", "verse-breaks.json")
WORD = re.compile(r"[A-Za-zÀ-ÿА-Яа-яЁё\u0301]+")
NOTE = re.compile(r"\[\d+\]")
# Lines the edition leaves out that our text has.
MISSING = ["Или в душе его сам бог возбудит жар"]


def tag(el):
    return el.tag.split("}")[-1]


def flat(el):
    return " ".join("".join(el.itertext()).split())


def fold(word):
    return word.replace("\u0301", "").lower().replace("ё", "е")


def counts(ch):
    """Characters the reader counts: everything but spaces and stress marks."""
    return not ch.isspace() and ch != "\u0301"


def counted(text):
    return sum(1 for c in NOTE.sub("", text) if counts(c))


def signature(text):
    text = NOTE.sub("", text)
    letters = "".join(c for c in text if re.match(r"[А-Яа-яЁё]", c))
    return "%s:%d" % (fold(letters)[:24], counted(text))


def speeches_from_tei(path):
    """Each speech as the list of its printed pieces, in order."""
    out, open_line = [], 0
    for sp in ET.parse(path).getroot().iter():
        if tag(sp) != "sp":
            continue
        pieces = []

        def walk(el):
            nonlocal open_line
            for child in el:
                kind = tag(child)
                if kind == "speaker":
                    pieces.append(("who", flat(child), 0))
                elif kind == "stage":
                    pieces.append(("stage", flat(child), 0))
                elif kind == "l":
                    part = child.get("part")
                    text = flat(child)
                    # A verse line shared between speakers is stepped across the
                    # page: each later part starts where the one before ended.
                    step = open_line if part in ("M", "F") else 0
                    pieces.append(("line", text, step))
                    spoken = len(re.sub(r"\([^)]*\)", "", text).strip()) + 1
                    open_line = step + spoken if part in ("I", "M") else 0
                elif kind in ("lg", "p"):
                    walk(child)

        walk(sp)
        out.append(pieces)
    return out


def speeches_from_fb2(path):
    root = ET.parse(path).getroot()
    return [" ".join("".join(v.itertext()).split()) for v in root.iter() if tag(v) == "v"]


def align(ours, theirs):
    """Our word number for each of theirs, over the whole play at once: the two
    editions do not divide every speech alike. A word that differs is still
    placed when the words either side of it pin it down one for one."""
    at = {}
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, ours, theirs, autojunk=False).get_opcodes():
        if op == "equal" or (op == "replace" and a2 - a1 == b2 - b1):
            for i in range(a2 - a1):
                at[b1 + i] = a1 + i
    return at


def breaks(texts, speeches):
    """For each of our speeches [[where, is_direction, step], ...], in counted
    characters, and whatever could not be placed."""
    ours = []  # (speech, position in it, word)
    for n, text in enumerate(texts):
        ours += [(n, m.start(), fold(m.group())) for m in WORD.finditer(text)]
    theirs, starts = [], []
    for pieces in speeches:
        spoken = False
        for kind, piece, step in pieces:
            words = [fold(w) for w in WORD.findall(piece)]
            if kind in ("line", "stage") and words:
                # A direction before the first line belongs beside the name.
                if kind == "line" or spoken:
                    starts.append((len(theirs), len(words), kind, piece, step))
                spoken = spoken or kind == "line"
            theirs.extend(words)
    at = align([w for _, _, w in ours], theirs)

    found, problems = [[] for _ in texts], []
    for first, length, kind, piece, step in starts:
        # A line whose first word is spelled as one here and two there («Чтоб»,
        # «Что б») still starts after the last word of the line before.
        if first not in at and first - 1 in at and any(first + i in at for i in range(1, min(length, 4))):
            at[first] = at[first - 1] + 1
        if first not in at:
            # A direction after the last line is often its own paragraph in our
            # copy; anything else that cannot be found is worth reading.
            if not (kind == "stage" and not any(first + i in at for i in range(length))):
                near = next((ours[at[first + i]][0] for i in range(-3, 9) if first + i in at), None)
                problems.append((near, "not found: " + piece))
            continue
        n, pos, _ = ours[at[first]]
        text = texts[n]
        # Brackets, quotes and dashes that open this piece go down with it.
        lead = re.match(r"[^A-Za-zÀ-ÿА-Яа-яЁё]*", piece).group().replace(" ", "")
        for mark in reversed(lead):
            back = pos - 1
            while back >= 0 and text[back] == " ":
                back -= 1
            same = back >= 0 and (text[back] == mark or (mark in "—–-" and text[back] in "—–-"))
            if not same:
                break
            pos = back
        found[n].append([counted(text[:pos]), 1 if kind == "stage" else 0, step])
    for line in MISSING:
        for n, text in enumerate(texts):
            if line in text:
                found[n] = sorted(found[n] + [[counted(text[:text.index(line)]), 0, 0]])
    return found, problems


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    theirs = speeches_from_tei(sys.argv[1])
    data, report = {}, []
    for book in BOOKS:
        ours = speeches_from_fb2(os.path.join(ROOT, "public", "books", "novel", book + ".fb2"))
        found, problems = breaks(ours, theirs)
        report += ["%s #%s %s\n    ours: %s" % (book, n, p, ours[n] if n is not None else "?")
                   for n, p in problems]
        for n, text in enumerate(ours):
            key = signature(text)
            if key in data and data[key] != found[n]:
                # Two identical speeches, stepped differently: only what they
                # agree on is safe to record.
                if [b[:2] for b in data[key]] != [b[:2] for b in found[n]]:
                    report.append("%s #%d two speeches share a signature: %s" % (book, n, text))
                data[key] = [[a[0], a[1], min(a[2], b[2])] for a, b in zip(data[key], found[n])]
            elif found[n]:
                data[key] = found[n]
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        f.write("\n")
    print("%d speeches recorded, %d problems" % (len(data), len(report)))
    print("\n".join(report[:80]))


if __name__ == "__main__":
    main()
