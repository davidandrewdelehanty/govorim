#!/usr/bin/env python3
"""The subtitles of every video in a YouTube playlist, as one file, for the
"Add jump points" box of a group read (or of a book of one's own).

    python3 tools/playlist_subs.py "https://youtube.com/playlist?list=…"

Runs in WSL: it needs yt-dlp and a way out to YouTube. The file lands in the
Windows Downloads folder. In the group's book: Add jump points → Choose a
subtitles file. Each video's part is marked with its id, so the site knows
which is which, and a video that could not be had is simply left out — run it
again and only the missing ones are asked for.

Nothing goes into the repo: the copies it keeps are in tools/vtt/, which git
ignores.
"""
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = os.path.join(ROOT, "tools", "vtt")


def clock(ms):
    s, ms = divmod(int(ms), 1000)
    return "%02d:%02d:%02d.%03d" % (s // 3600, s % 3600 // 60, s % 60, ms)


def cues_of(path):
    """[(ms, words)] out of YouTube's json3."""
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    out = []
    for e in data.get("events", []):
        text = " ".join("".join(s.get("utf8", "") for s in e.get("segs", [])).split())
        if text:
            out.append((e.get("tStartMs", 0), text))
    return out


def kept(vid):
    for p in sorted(glob.glob(os.path.join(KEEP, glob.escape(vid) + ".ru*.json3")), key=len, reverse=True):
        # "ru-orig" first: the recording's own Russian; plain "ru" can be a copy of it.
        try:
            if len(cues_of(p)) > 20:
                return p
        except (ValueError, OSError):
            pass
    return None


def downloads():
    m = re.match(r"(/mnt/[a-z]/Users/[^/]+)/", ROOT)
    d = os.path.join(m.group(1) if m else os.path.expanduser("~"), "Downloads")
    return d if os.path.isdir(d) else ROOT


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    if not shutil.which("yt-dlp"):
        sys.exit("yt-dlp is not installed here. Install it with:  python3 -m pip install -U yt-dlp")
    r = subprocess.run(["yt-dlp", "--ignore-config", "--flat-playlist", "--print", "%(id)s\t%(title)s", sys.argv[1]],
                       capture_output=True, text=True)
    vids = [l.split("\t", 1) for l in r.stdout.splitlines() if re.match(r"[\w-]{11}\t", l)]
    if not vids:
        sys.exit("No videos came back for that playlist.\n" + r.stderr.strip()[-600:])
    os.makedirs(KEEP, exist_ok=True)
    print(len(vids), "videos")
    missing, parts = [], []
    for n, (vid, title) in enumerate(vids, 1):
        p = kept(vid)
        if not p:
            r = subprocess.run(["yt-dlp", "--ignore-config", "--skip-download", "--write-sub", "--write-auto-sub",
                                "--sub-langs", "ru,ru-orig", "--sub-format", "json3", "--no-warnings",
                                "--sleep-subtitles", "2", "-o", os.path.join(KEEP, "%(id)s.%(ext)s"),
                                "https://www.youtube.com/watch?v=" + vid], capture_output=True, text=True)
            p = kept(vid)
            time.sleep(3)
        if not p:
            missing.append(n)
            why = [l for l in r.stderr.splitlines() if "ERROR" in l]
            print("  %2d  MISSING  %s  %s" % (n, title, why[-1][:160] if why else "no Russian subtitles"))
            continue
        cues = cues_of(p)
        print("  %2d  %5d lines  %s" % (n, len(cues), title))
        body = ["NOTE video " + vid]
        for i, (ms, text) in enumerate(cues):
            end = cues[i + 1][0] if i + 1 < len(cues) else ms + 4000
            body.append("%s --> %s\n%s" % (clock(ms), clock(max(end, ms + 1)), text))
        parts.append("\n\n".join(body))
    if not parts:
        sys.exit("\nNo subtitles came at all. Update yt-dlp (python3 -m pip install -U yt-dlp), wait an hour and try again.")
    m = re.search(r"list=([\w-]+)", sys.argv[1])
    out = os.path.join(downloads(), "subtitles-%s.vtt" % (m.group(1) if m else "playlist"))
    with open(out, "w", encoding="utf-8") as f:
        f.write("WEBVTT\n\n" + "\n\n".join(parts) + "\n")
    print("\nSaved", out)
    if missing:
        print("Missing: video", ", ".join(map(str, missing)), "- run this again later; it fetches only those.")


if __name__ == "__main__":
    main()
