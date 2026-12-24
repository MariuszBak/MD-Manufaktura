// Formatowanie w dokumencie.
// 3. komendy
await T('pogrubienie','ala ma kota',()=>{sel('ma');cmd('bold')},'ala **ma** kota');
await T('odgrubienie','ala **ma** kota',()=>{sel('ma');cmd('bold')},'ala ma kota');
await T('kursywa','ala ma kota',()=>{sel('ma');cmd('italic')},'ala *ma* kota');
await T('przekreślenie','ala ma kota',()=>{sel('ma');cmd('strike')},'ala ~~ma~~ kota');
await T('kod','ala ma kota',()=>{sel('ma');cmd('code')},'ala `ma` kota');
await T('pogrubienie w słowie z interpunkcją','a (b)c',()=>{sel('(b)');cmd('bold')},'a <strong>(b)</strong>c');
await T('h2','ala',()=>{at('ala');cmd('h2')},'## ala');
await T('h2 off','## ala',()=>{at('ala');cmd('h2')},'ala');
await T('h1->h3','# ala\n\nx',()=>{at('ala');cmd('h3')},'### ala\n\nx');
await T('ul','ala\n\nkot',()=>{at('ala');cmd('ul')},'- ala\n\nkot');
await T('ul off','- ala',()=>{at('ala');cmd('ul')},'ala');
await T('ol','ala',()=>{at('ala');cmd('ol')},'1. ala');
await T('task','ala',()=>{at('ala');cmd('task')},'- [ ] ala');
await T('task off','- [ ] ala',()=>{at('ala');cmd('task')},'- ala');
await T('ul->task','- a1\n- b1',()=>{const [n]=find('a1'),[m]=find('b1');P.focus();S.setBaseAndExtent(n,0,m,2);cmd('task')},'- [ ] a1\n- [ ] b1');
await T('task->ul','- [x] a1',()=>{at('a1');cmd('ul')},'- a1');
await T('cytat','ala',()=>{at('ala');cmd('quote')},'> ala');
await T('cytat off','> ala',()=>{at('ala');cmd('quote')},'ala');
await T('tabela','ala\n\nkot',()=>{at('ala');cmd('table')},'ala\n\n| Kolumna 1 | Kolumna 2 |\n| --------- | --------- |\n|           |           |\n|           |           |\n\nkot');
await T('blok kodu','ala',()=>{at('ala');cmd('block')},'ala\n\n```\nkod\n```');
await T('nowa strona','ala',()=>{at('ala');cmd('break');type('dalej')},'ala\n\n<!-- pagebreak -->\n\ndalej');
await T('checkbox klik','- [ ] a1\n- [x] b1',()=>{P.querySelectorAll('input')[0].click()},'- [x] a1\n- [x] b1');
await T('tabela wiersz','| a | b |\n|---|---|\n| c1 | d |',()=>{at('c1');cmd('rowAdd');type('nowy')},'| a    | b   |\n| ---- | --- |\n| c1   | d   |\n| nowy |     |');
await T('tabela kolumna','| a | b |\n|---|---|\n| c1 | d |',()=>{at('c1');cmd('colAdd');type('n|x')},'| a   |      | b   |\n| --- | ---- | --- |\n| c1  | n\\|x | d   |');
await T('tabela usuń','| a | b |\n|---|---|\n| c1 | d |\n| e | f |',()=>{at('c1');cmd('rowDel');cmd('colDel')},'| b   |\n| --- |\n| f   |');
