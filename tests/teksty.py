"""Sprawdza, czy każdy polski tekst interfejsu ma tłumaczenie w lang/en.js. Uruchomienie: py -I tests/teksty.py"""
import html, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding='utf-8')
S = r"'((?:[^'\\]|\\.)*)'"
need = {}
for f in R.glob('*.js'):
    s = f.read_text('utf-8')
    if f.name == 'i18n.js': continue
    for m in re.finditer(r'\bt\(([^()]*?(?:\([^()]*\)[^()]*?)*)\)', s):
        first = re.split(r',(?=(?:[^\']*\'[^\']*\')*[^\']*$)', m[1])[0]
        for x in re.findall(S, first): need.setdefault(x, f.name)
    for m in re.finditer(r'\bcount\([^,]+(?:\([^)]*\))?, ' + S, s): need.setdefault(m[1], f.name)
    if f.name == 'app.js':
        for x in re.findall(r"\b(?:label|find): " + S, s): need.setdefault(x, f.name)
    if f.name == 'fonts.js':
        for x in re.findall(r"name: " + S, s): need.setdefault(x, f.name)
page = (R / 'index.html').read_text('utf-8').split('<body>')[1]
page = re.sub(r'<script.*?</script>', '', page, flags=re.S)
for x in re.findall(r'>([^<>]+)<', page) + re.findall(r'(?:title|aria-label|placeholder)="([^"]*)"', page):
    x = html.unescape(x).strip()
    if re.search(r'[^\W\d_]', x): need.setdefault(x, 'index.html')
need = {k.replace("\\\\", "\\"): v for k, v in need.items()}
en = (R / 'lang/en.js').read_text('utf-8') if (R / 'lang/en.js').exists() else ''
have = {a.replace("\\\\", "\\") for a in re.findall(r'^\s*' + S + ':', en, re.M)}
SAME = {'OK', 'MariuszBak/MD-Manufaktura', 'MD Manufaktura', 'Mariusz Bak', 'Menu', 'H1', 'H2', 'H3', 'B', 'I', 'GitHub', 'English', 'Polski', '%', 'markdown', 'Link', 'Montserrat'}
miss = [f'{v}: {k}' for k, v in need.items() if k not in have and k not in SAME and not re.fullmatch(r'\d+%|const kwota.*', k)]
print(f'{len(need)} tekstów, bez tłumaczenia: {len(miss)}', *miss, sep='\n')
sys.exit(bool(miss))
