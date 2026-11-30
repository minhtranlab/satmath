#!/usr/bin/env python3
"""#106 Book chapter homework → src/BookHomework.gs (codes only: no question text, no keys, no source ids).

  python3 tools/build_book_homework.py "<project folder>/teaching/book"

Reads homework_sets.csv (chapter, set, order, code, sub_skill, level, …) and homework_map.csv (chapter → title, main and
secondary sub-skills) made by 📚 Notes 2 (#105). Writes BOOK_CHAPTERS_ + BOOK_SETS_ + BOOK_VER_ (a hash of both). At the next
deploy the Sheet update rewrites the tabs Book_Chapters / Book_Homework from them (only when BOOK_VER_ changed), so a new
CSV = run this, commit, push. Set names: Cơ bản → C (Basic), Nâng cao → N (Advanced), Full → F."""
import csv, hashlib, json, os, sys

src = sys.argv[1] if len(sys.argv) > 1 else '.'
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'BookHomework.gs')
SETS = {'Cơ bản': 'C', 'Nâng cao': 'N', 'Full': 'F'}

chapters = []
for r in csv.DictReader(open(os.path.join(src, 'homework_map.csv'), encoding='utf-8')):
    chapters.append({'no': int(r['chapter']), 'title': r['title'].strip(),
                     'main': r['subskills_main'].split(), 'sec': r['subskills_secondary'].split()})
rows = list(csv.DictReader(open(os.path.join(src, 'homework_sets.csv'), encoding='utf-8')))
sets = {}
for r in sorted(rows, key=lambda r: (int(r['chapter']), SETS[r['set'].strip()], int(r['order']))):
    k = r['chapter'].strip() + '|' + SETS[r['set'].strip()]
    sets.setdefault(k, []).append([r['code'].strip(), r['sub_skill'].strip(), r['level'].strip()])
body = json.dumps({'c': chapters, 's': sets}, ensure_ascii=False, sort_keys=True)
ver = hashlib.sha1(body.encode('utf-8')).hexdigest()[:12]
with open(out, 'w', encoding='utf-8') as f:
    f.write('/* #106 Book chapter homework (built by tools/build_book_homework.py from teaching/book/homework_*.csv, #105).\n'
            '   Codes only (no question text, no keys). BOOK_SETS_["7|C"] = [[code, sub_skill, level], …] in book order. */\n')
    f.write('var BOOK_VER_ = %s;\n' % json.dumps(ver))
    f.write('var BOOK_CHAPTERS_ = %s;\n' % json.dumps(chapters, ensure_ascii=False))
    f.write('var BOOK_SETS_ = %s;\n' % json.dumps(sets, ensure_ascii=False, separators=(',', ':')))
print('BookHomework.gs:', len(chapters), 'chapters,', sum(len(v) for v in sets.values()), 'items, ver', ver)
