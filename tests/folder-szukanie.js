// Wyszukiwarka w belce, szukanie w plikach i w dokumencie, menu, skróty, język.
await A.ws.use({dir:root,name:'Projekt',ok:true});await wait(200);
const I=document.getElementById('palInput'),O=document.getElementById('palList'),kd=(el,key,o={})=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...o}));
const ask=async q=>{I.value=q;I.dispatchEvent(new Event('input'));await wait(250);return [...O.querySelectorAll('.item span')].map(e=>e.textContent)};
kd(document.body,'P',{ctrlKey:true,shiftKey:true});ok('skrót wyszukiwarki',!document.getElementById('palette').hidden&&I.value==='>');
let r=await ask('cenn');ok('plik po nazwie',r[0]==='Cennik.md',r);r=await ask('ofer cen');ok('folder i nazwa',r[0]==='Cennik.md',r);r=await ask('>drukuj');ok('polecenie',r[0]==='Drukuj…',r);r=await ask('zaczac');ok('nagłówek bez ogonków',r[0]==='Od czego zacząć',r);
r=await ask('oferta');kd(I,'Enter');await wait(300);ok('otwarcie z wyszukiwarki',A.tabs.cur.name==='Oferta.md'&&document.getElementById('palette').hidden,A.tabs.cur.name);
A.run('search.files');const G=document.getElementById('grep'),L2=document.getElementById('grepList');G.value='cena';G.dispatchEvent(new Event('input'));await wait(600);
ok('szukanie w plikach',L2.querySelectorAll('h3').length===2&&L2.querySelectorAll('button').length===2,[L2.textContent,document.getElementById('grepInfo').textContent]);
ok('opis wyników',document.getElementById('grepInfo').textContent==='2 trafienia, 2 pliki',document.getElementById('grepInfo').textContent);
[...L2.querySelectorAll('button')].find(b=>b.textContent.includes('cena 5')).click();await wait(400);ok('przejście do trafienia',A.tabs.cur.name==='Cennik.md'&&!document.getElementById('find').hidden&&document.getElementById('findInfo').textContent==='1 z 1',document.getElementById('findInfo').textContent);
document.getElementById('findClose').click();
// zamiana w dokumencie
for(const b of A.tabs.list)b.dirty=false;A.run('file.new');cm.replaceSelection('Ala **ma** kota. ala\n\n- ALA x\n\n| ala |\n| --- |\n| b |\n');await wait(300);
P.focus();A.run('edit.replace');const F=document.getElementById('findText'),N=document.getElementById('findNew');F.value='ala';F.dispatchEvent(new Event('input'));ok('liczba trafień',document.getElementById('findInfo').textContent==='1 z 4',document.getElementById('findInfo').textContent);
kd(F,'Enter');ok('następne',document.getElementById('findInfo').textContent==='2 z 4');kd(F,'Enter',{shiftKey:true});N.value='Ola';document.getElementById('findOne').click();await wait(200);ok('zamień jedno',cm.getValue().startsWith('Ola **ma** kota. ala'),cm.getValue());
document.getElementById('findAll').click();await wait(300);ok('zamień wszystkie',!/ala/i.test(cm.getValue())&&(cm.getValue().match(/Ola/g)||[]).length===4&&cm.getValue().includes('**ma**'),cm.getValue());
F.value='ma kota';F.dispatchEvent(new Event('input'));ok('trafienie przez pogrubienie',document.getElementById('findInfo').textContent==='1 z 1');kd(F,'Escape');ok('esc zamyka',document.getElementById('find').hidden&&getSelection().toString()==='ma kota',getSelection().toString());
kd(P,'z',{ctrlKey:true});await wait(200);ok('cofnięcie zamiany',/ala/i.test(cm.getValue()),cm.getValue());
// menu działa na zaznaczeniu w dokumencie
A.run('file.new');cm.replaceSelection('ala ma kota');await wait(250);P.focus();const n=P.querySelector('p').firstChild;getSelection().setBaseAndExtent(n,4,n,6);
const B=document.getElementById('menubar'),M=document.getElementById('menu'),it=l=>[...M.querySelectorAll('.item')].find(e=>e.textContent.startsWith(l));
B.children[1].click();ok('menu otwarte',!M.hidden&&!!it('Cofnij'));kd(M,'ArrowRight');ok('strzałka zmienia menu',!!it('Obok siebie'));kd(M,'ArrowLeft');it('Link…').click();await wait(150);
ok('link z menu zna zaznaczenie',document.getElementById('ask').open&&document.getElementById('askText').value==='ma',document.getElementById('askText').value);document.getElementById('askUrl').value='x.pl';document.getElementById('ask').close('ok');await wait(500);ok('link z menu',cm.getValue()==='ala [ma](https://x.pl) kota\n'||cm.getValue()==='ala [ma](https://x.pl) kota',cm.getValue());
kd(document.body,'F10');ok('F10',document.activeElement===B.children[0]);kd(B.children[0],'ArrowDown');ok('menu z klawiatury',M.contains(document.activeElement));kd(M,'Escape');ok('esc wraca do dokumentu',M.hidden&&document.activeElement===P);
// karty bez nazwy: nazwa z nagłówka
let sug='';window.showSaveFilePicker=async o=>{sug=o.suggestedName;return root.getFileHandle('oferty/x'.split('/')[1],{create:true})};
cm.setValue('');cm.replaceSelection('# Mój: *plan*\n');await wait(200);await A.run('file.save');await wait(200);ok('propozycja nazwy',sug==='Mój plan.md',sug);
// język
const polish=()=>{const w=document.createTreeWalker(document.body,5),bad=[];while(w.nextNode()){const e=w.currentNode;const h=e.nodeType===3?e.parentElement:e;if(!h.checkVisibility()||h.closest('script,style,#paper,.CodeMirror,#fontDlg option,.tab,#tree,#grepList,#toc'))continue;for(const v of e.nodeType===3?[e.data]:[e.title,e.getAttribute('aria-label'),e.placeholder])if(v&&/[ąćęłńóśźż]|\b(Plik|Zapisz|Widok|Szukaj)\b/i.test(v))bad.push(v)}return bad};
A.run('lang.en');A.run('settings');await wait(700);ok('angielski bez polskich resztek',polish().filter(x=>x!=='Mój plan.md').length===0,polish());ok('angielskie liczby',/^\d+ words?$/.test(document.getElementById('words').textContent),document.getElementById('words').textContent);
ok('menu po angielsku',B.textContent==='FileEditViewSettingsHelp',B.textContent);B.children[2].click();ok('pozycje po angielsku',M.textContent.includes('Side by side'));kd(M,'Escape');
A.run('lang.pl');await wait(100);ok('powrót do polskiego',B.textContent==='PlikEdycjaWidokUstawieniaPomoc'&&document.getElementById('askCancel').textContent==='Anuluj');
A.run('help.keys');await wait(200);ok('lista skrótów',P.querySelectorAll('tr').length>12&&!P.textContent.includes('Ctrl+N'),P.textContent);
