// Folder, karty, zapis, zmiany na dysku i obrazy.
window.showDirectoryPicker=async()=>root;
await A.run('folder.open');await wait(300);
ok('drzewo',names()==='obrazy|oferty|README.md',names());ok('panel plików',document.querySelector('.app').dataset.panel==='files');
A.run('tree.all');ok('wszystkie pliki',names()==='obrazy|oferty|dane.xyz|README.md',names());A.run('tree.all');
node('README.md').click();await wait(300);
ok('podgląd zastąpił powitanie',tabs()==='README.md*',tabs());
const img=()=>P.querySelector('img');ok('obraz z folderu',img().src.startsWith('blob:')&&img().naturalWidth===40,img().outerHTML);
node('oferty').click();await wait(200);node('Oferta.md').click();await wait(300);
ok('drugi podgląd zastąpił pierwszy',tabs()==='Oferta.md*',tabs());ok('obraz piętro wyżej',img().naturalWidth===40,img().outerHTML);
dbl(node('Oferta.md'));await wait(300);ok('dwuklik zatrzymuje kartę',tabs()==='Oferta.md',tabs());
node('Cennik.md').click();await wait(300);ok('dwie karty',tabs()==='Oferta.md|Cennik.md*',tabs());
// zmiana i osobna historia
cm.replaceRange('X',{line:0,ch:8});await wait(300);ok('zmiana przypina kartę',tabs()==='Oferta.md|Cennik.md!',tabs());
A.tabs.activate(A.tabs.list[0]);await wait(100);ok('przełączenie',cm.getValue().startsWith('# Oferta')&&P.querySelector('h1').textContent==='Oferta'&&node('Oferta.md').classList.contains('on'),cm.getValue());
cm.undo();ok('osobna historia cofania',cm.getValue().startsWith('# Oferta'));
A.tabs.activate(A.tabs.list[1]);cm.undo();ok('cofnięcie w swojej karcie',cm.getValue()==='# Cennik\n\ncena 5\n',cm.getValue());
cm.replaceRange('!',{line:2,ch:6});await wait(250);await A.run('file.save');await wait(200);
ok('zapis z CRLF',await read('oferty/Cennik.md')==='# Cennik\r\n\r\ncena 5!\r\n',await read('oferty/Cennik.md'));ok('stan',document.getElementById('state').textContent==='Zapisano'&&tabs()==='Oferta.md|Cennik.md',tabs());
// zmiana na dysku
await wait(20);await put('oferty/Cennik.md','# Z dysku\n');dispatchEvent(new Event('focus'));await wait(300);ok('wczytuje zmianę z dysku',cm.getValue()==='# Z dysku\n'&&P.textContent.trim()==='Z dysku',cm.getValue());
cm.replaceRange('moje ',{line:0,ch:2});await wait(200);await put('oferty/Cennik.md','# Obcy\n');
A.run('file.save');await msg('mine');ok('konflikt: moja',await read('oferty/Cennik.md')==='# moje Z dysku\n',await read('oferty/Cennik.md'));
cm.replaceRange('2',{line:0,ch:2});await wait(200);await put('oferty/Cennik.md','# Obcy\n');
A.run('file.save');await msg('disk');ok('konflikt: z dysku',cm.getValue()==='# Obcy\n'&&!A.tabs.cur.dirty&&await read('oferty/Cennik.md')==='# Obcy\n',cm.getValue());
cm.replaceRange('3',{line:0,ch:2});await wait(200);await put('oferty/Cennik.md','# Obcy2\n');A.run('file.save');await msg('');ok('konflikt: anuluj',A.tabs.cur.dirty&&await read('oferty/Cennik.md')==='# Obcy2\n');
// zamykanie
let c=A.tabs.close();await msg('');await c;ok('anulowane zamknięcie',A.tabs.list.length===2);
c=A.tabs.close();await msg('drop');await c;ok('zamknięcie bez zapisu',tabs()==='Oferta.md'&&await read('oferty/Cennik.md')==='# Obcy2\n',tabs());
// tworzenie, nazwa, usuwanie
document.getElementById('treeNew').click();await msg('ok','Nowy');ok('nowy plik obok',await has('oferty/Nowy.md')&&A.tabs.cur.name==='Nowy.md',names());
cm.setValue('# Nowy tekst\n');cm.replaceRange('a',{line:0,ch:2});await wait(250);
node('Nowy.md').focus();node('Nowy.md').dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));await msg('ok','Inny.md');await wait(200);
ok('zmiana nazwy',await has('oferty/Inny.md')&&!await has('oferty/Nowy.md')&&A.tabs.cur.name==='Inny.md'&&A.tabs.cur.dirty,[names(),tabs()]);
await A.run('file.save');await wait(200);ok('zapis po zmianie nazwy',await read('oferty/Inny.md')==='# aNowy tekst\n');
node('Inny.md').dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));await msg('ok','Oferta.md');ok('nie nadpisuje istniejącego',await has('oferty/Inny.md')&&(await read('oferty/Oferta.md')).startsWith('# Oferta'));
node('Inny.md').dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));await msg('ok','inny.md');await wait(150);ok('zmiana wielkości liter',names().includes('inny.md')&&await read('oferty/inny.md')==='# aNowy tekst\n',names());
node('inny.md').dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}));await msg('ok');await wait(150);ok('usunięcie zostawia treść w karcie',!await has('oferty/inny.md')&&A.tabs.cur.dirty&&!A.tabs.cur.handle&&cm.getValue()==='# aNowy tekst\n',tabs());
node('oferty').dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}));await wait(200);ok('pełny folder zostaje',!document.getElementById('msg').open&&await has('oferty/Oferta.md'));
// obraz z drzewa
A.tabs.activate(A.tabs.list[0]);await wait(100);node('obrazy').click();await wait(200);P.focus();getSelection().collapse(P.querySelector('h1').firstChild,6);
node('plan.png').click();await msg('insert');await wait(400);ok('obraz z drzewa',cm.getValue().includes('![plan](../obrazy/plan.png)')&&[...P.querySelectorAll('img')].every(i=>i.naturalWidth===40),cm.getValue());
// zapisane karty wracają
A.run('file.new');cm.replaceSelection('szkic');await wait(500);
const s=await mdDb('readonly',d=>d.get('session')),rec=await Promise.all(s.order.map(i=>mdDb('readonly',d=>d.get('tab:'+i))));
ok('kopie robocze wszystkich kart',rec.length===A.tabs.list.length&&rec.every((r,i)=>r.text===A.tabs.list[i].cdoc.getValue())&&rec[0].handle?.name==='Oferta.md',rec.map(r=>[r.name,r.text]));
