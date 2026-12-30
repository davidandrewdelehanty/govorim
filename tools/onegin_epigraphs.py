#!/usr/bin/env python3
"""Put Пушкин's epigraphs back over the chapters of «Евгений Онегин».

They were cut on 24 July 2026 for word-by-word highlighting, which is gone.
Wording: Викитека, ПСС 1977 (tools/notes/onegin_wikisource.json). The epigraph
to the whole novel is not on those pages; it and its translation come from the
FB2 first uploaded (commit 40b007a5b) and the notes this FB2 still carries.

<epigraph data-above="1"> is shown above the chapter and is not part of its
text, so no paragraph is renumbered. data-note is the footnote on that line.
Safe to run twice.
"""
import re
from xml.sax.saxutils import escape
F = 'public/books/novel/Пушкин - Евгений Онегин.fb2'
V, A = 'v', 'text-author'
E = [
 [[(V, 'Pétri de vanité il avait encore plus de cette espèce d’orgueil qui fait avouer avec la même indifférence les bonnes comme les mauvaises actions, suite d’un sentiment de supériorité, peut-être imaginaire.'),
   (A, 'Tiré d’une lettre particulière', 'n_1')],
  [(V, 'И жить торопится и чувствовать спешит.'), (A, 'Кн. Вяземский')]],
 [[(V, 'O rus!'), (A, 'Hor.', 'О, деревня!\nГор<аций>')], [(V, 'О Русь!')]],
 [[(V, 'Elle était fille, elle était amoureuse.'),
   (A, 'Malfilâtre', 'Она была девушка, она была влюблена.\nМальфилатр\nСтроки из поэмы «Нарцисс или Остров Венеры» Жака Шарля Луи Кленшана де Мальфилатра (1733—1767).')]],
 [[(V, 'La morale est dans la nature des choses.'),
   (A, 'Necker', 'Нравственность в природе вещей.\nНеккер\nСлова франц. госуд. деятеля Жака Неккера (1732—1804) из книги его дочери Жермены де Сталь «Взгляд на французскую революцию».')]],
 [[(V, 'О, не знай сих страшных снов,'), (V, 'Ты, моя Светлана!'), (A, 'Жуковский')]],
 [[(V, 'La sotto i giorni nubilosi e brevi,'), (V, 'Nasce una gente a cui l’morir non dole.'),
   (A, 'Petr.', 'Там, где дни облачны и кратки,\nродится племя, которому умирать не больно.\nПетрарка.')]],
 [[(V, 'Москва, России дочь любима,'), (V, 'Где равную тебе сыскать?'), (A, 'Дмитриев.')],
  [(V, 'Как не любить родной Москвы?'), (A, 'Баратынский.')],
  [(V, 'Гоненье на Москву! что значит видеть свет!'), (V, 'Где ж лучше?'), (V, 'Где нас нет.'), (A, 'Грибоедов.')]],
 [[(V, 'Fare thee well, and if for ever'), (V, 'Still for ever fare thee well.'),
   (A, 'Byron.', 'Прощай, и если навсегда, то навсегда прощай. Байрон — начало стихотворения Байрона «Прости» (1816), связанного с разводом с женой.')]],
]
s = open(F, encoding='utf-8', newline='').read()
s = re.sub(r'<epigraph data-above="1">.*?</epigraph>\r?\n', '', s, flags=re.S)
n1 = re.search(r'id="n_1"><title>.*?</title>(.*?)</section>', s, re.S).group(1)
n1 = '\n'.join(re.findall(r'<p>(.*?)</p>', n1)).replace('\xa0', ' ')

def line(x):
    note = ''
    if len(x) > 2:
        t = n1 if x[2] == 'n_1' else x[2]
        note = ' data-note="%s"' % escape(t, {'"': '&quot;', '\n': '&#10;'})
        if x[2] == 'n_1': note += ' data-own="1"'
    return '<%s%s>%s</%s>' % (x[0], note, escape(x[1]), x[0])
heads = list(re.finditer(r'<title><p>Глава [а-яё]+</p></title>(\r?\n)', s))
assert len(heads) == len(E) == 8
for h, eps in reversed(list(zip(heads, E))):
    s = s[:h.end()] + ''.join('<epigraph data-above="1">%s</epigraph>%s' % (''.join(map(line, e)), h.group(1)) for e in eps) + s[h.end():]
open(F, 'w', encoding='utf-8', newline='').write(s)
