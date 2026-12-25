#!/usr/bin/env python3
"""Footnotes for Евгений Онегин, taken word for word from Wikisource (ПСС 1977).

Input  tools/notes/onegin_wikisource.json  (raw wikitext of chapters 1-8 and
       Pushkin's notes, with revision ids)
Output public/books/notes/<fb2 name>/NN.json
       {paragraph index: [{at: char offset in the paragraph, notes: [...]}]}

Nothing is written or paraphrased here: only wiki markup is removed. A note
whose line cannot be matched with certainty is reported and left out.
"""
import difflib, html, io, json, os, re, sys
sys.path.insert(0, 'tools')
from reader_chapters import reader_chapters

NAME = 'Пушкин - Евгений Онегин'
SRC = json.load(io.open('tools/notes/onegin_wikisource.json', encoding='utf-8'))
OUT = 'public/books/notes/' + NAME


def roman(n):
    out = ''
    for v, s in ((50, 'L'), (40, 'XL'), (10, 'X'), (9, 'IX'), (5, 'V'), (4, 'IV'), (1, 'I')):
        while n >= v:
            out += s; n -= v
    return out


def clean(t):
    t = re.sub(r'<ref[^>]*>.*?</ref>', '', t, flags=re.S)
    t = re.sub(r'\{\{roman\|(\d+)\}\}', lambda m: roman(int(m.group(1))), t)
    for _ in range(3):
        t = re.sub(r'\{\{(?:right|uc|razr|poem-section)\|([^{}]*)\}\}', r'\n\1\n' , t)
        t = re.sub(r'\{\{(?:ext|lang)\|[^{}|]*\|([^{}]*)\}\}', r'\1', t)
    t = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', t)
    t = re.sub(r"'{2,}", '', t)
    t = re.sub(r'<br\s*/?>', '\n', t)
    t = re.sub(r'</?(?:poem|noinclude|section|div|em|sup)\b[^>]*>', '', t)
    t = html.unescape(t).replace('\xa0', ' ').replace('\u202f', ' ')
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r' *\n[ \n]*', '\n', t).strip()
    if re.search(r'\{\{|\}\}|\[\[|<\w', t):
        raise ValueError('markup left in note: ' + t[:200])
    return t


def pushkin_notes():
    raw = SRC['Примечания Пушкина']['t']
    out = {}
    for m in re.finditer(r'<section begin=(\d+) />(.*?)<section end=\1 />', raw, re.S):
        body = m.group(2)
        gloss = [clean(g) for g in re.findall(r'<ref group="\*">(.*?)</ref>', body, re.S)]
        out[int(m.group(1))] = (clean(body), gloss)
    assert sorted(out) == list(range(1, 45)), 'expected notes 1-44'
    return out


def norm(t):
    return ''.join(c for c in t.lower().replace('ё', 'е') if c.isalnum())


def chapter_refs(i):
    """[(stanza, line, [(letters before the marker, ref)])] for one chapter."""
    t = SRC['Глава %d' % (i + 1)]['t'].split('=== [[')[0]
    t = re.sub(r'<ref group="~">.*?</ref>', '', t, flags=re.S)
    t = re.sub(r'\{\{Rfloat\|.*?</ref>\}\}', '', t, flags=re.S)
    refs = []

    def hold(m):
        refs.append((m.group(1) or '', m.group(2)))
        return '\x01%d\x02' % (len(refs) - 1)
    t = re.sub(r'<ref(?: group="(\*)")?>(.*?)</ref>', hold, t, flags=re.S)
    # Epigraphs are not printed in this FB2, so their notes have nowhere to go.
    t = re.sub(r'\{\{[Ээ]пиграф\|(?:\{\{[^{}]*\}\}|[^{}])*\}\}', '', t)
    stanza, out = '', []
    for line in t.split('\n'):
        s = re.search(r'\{\{poem-section\|\{\{roman\|(\d+)\}\}', line)
        if s:
            stanza = roman(int(s.group(1))); continue
        if '\x01' not in line:
            continue
        marks, plain = [], ''
        for k, part in enumerate(re.split(r'\x01(\d+)\x02', line)):
            if k % 2:
                marks.append((len(norm(clean(plain))), refs[int(part)]))
            else:
                plain += part
        out.append((stanza, clean(plain), marks))
    return out


def offset(para, letters):
    """Character offset in `para` just after its `letters`-th letter."""
    n = 0
    for i, c in enumerate(para):
        if c.isalnum():
            n += 1
            if n >= letters:
                return i + 1
    return len(para)


def main():
    notes = pushkin_notes()
    chs, _ = reader_chapters('public/books/novel/%s.fb2' % NAME)
    os.makedirs(OUT, exist_ok=True)
    used, missed = set(), []
    for i, ch in enumerate(chs):
        paras, stanza, st = ch['paras'], [], ''
        for p in paras:
            if re.fullmatch(r'[IVXL]+', p):
                st = p
            stanza.append(st)
        data = {}
        for st, line, marks in chapter_refs(i):
            best, score = None, 0
            if line:
                want = norm(line)
                scored = sorted(((difflib.SequenceMatcher(None, want, norm(p)).ratio() +
                                  (0.001 if stanza[k] == st else 0), k)
                                 for k, p in enumerate(paras) if norm(p)), reverse=True)
                score, best = scored[0]
                sure = score >= 0.85 and (stanza[best] == st or score >= 0.97)
                if not sure:
                    # The FB2 sometimes breaks one printed line in two: take the
                    # first half; a mark past it sits at its end.
                    half = [k for k, p in enumerate(paras) if stanza[k] == st and len(norm(p)) >= 8
                            and want.startswith(norm(p))]
                    best = half[0] if len(half) == 1 else None
            for letters, (group, body) in marks:
                m = re.search(r'Примечания Пушкина\|(\d+)', body)
                if best is None:
                    missed.append((i + 1, st, line, m.group(1) if m else clean(body)[:60]))
                    continue
                if m:
                    n = int(m.group(1)); used.add(n)
                    note = {'by': 'pushkin', 'n': n, 'text': notes[n][0]}
                    if notes[n][1]:
                        note['gloss'] = notes[n][1]
                else:
                    note = {'by': 'editor', 'text': clean(body)}
                at = offset(paras[best], letters)
                here = data.setdefault(str(best), [])
                spot = next((x for x in here if x['at'] == at), None)
                if not spot:
                    spot = {'at': at, 'notes': []}; here.append(spot)
                spot['notes'].append(note)
        json.dump(data, io.open('%s/%02d.json' % (OUT, i), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('chapter', i + 1, 'marks', sum(len(v) for v in data.values()))
    print('Pushkin notes placed:', len(used), 'missing:', sorted(set(notes) - used))
    for x in missed:
        print('not placed:', x)


if __name__ == '__main__':
    main()
