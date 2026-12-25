//! dokument
const cm=document.querySelector('.CodeMirror').CodeMirror, P=document.getElementById('paper'), S=getSelection(), $=i=>document.getElementById(i);
const NEW=()=>{for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new')};
const set=async t=>{document.activeElement.blur();NEW();cm.replaceSelection(t);await wait(250)};
const at=txt=>{P.focus();const w=document.createTreeWalker(P,4);while(w.nextNode()){const i=w.currentNode.data.indexOf(txt);if(i>=0){S.collapse(w.currentNode,i+txt.length);return}}throw Error('brak '+txt)};
const rec=id=>document.querySelector(`[data-recipe="${id}"]`);
const press=async(id,fill)=>{rec(id).click();await wait(60);if(fill){const f=$('formDlg').firstElementChild;for(const k in fill)f.elements[k].value=fill[k];f.querySelector('.primary').click()}await wait(250);return cm.getValue()};
localStorage.removeItem('mdedit.recipes');localStorage.removeItem('mdedit.recipesShut');localStorage.removeItem('mdedit.author');
document.querySelector('.activity [data-panel=recipes]').click();await wait(80);
ok('panel widoczny',!document.querySelector('.side [data-panel=recipes]').hidden);
ok('17 przepisów w 4 kategoriach',document.querySelectorAll('.rec').length===17&&document.querySelectorAll('.rec-h').length===4,document.querySelectorAll('.rec').length);
ok('każdy ma ikonę',[...document.querySelectorAll('.rec use')].every(u=>document.querySelector(u.getAttribute('href'))));
// każdy przepis wraca z dokumentu do markdown bez zmian
for(const id of ['about','install','usage','config','contribute','authors','meeting','changelog','decision','pie','flow','gantt']){
  await set('');const v=await press(id);
  ok('wstawia '+id,v.trim().length>20,v);
  if(!['pie','flow','gantt'].includes(id))ok('edytowalny '+id,![...P.children].some(b=>b.contentEditable==='false'),[...P.children].filter(b=>b.contentEditable==='false').map(b=>b.textContent.slice(0,40)));
  else ok('rysuje '+id,!P.querySelector('[data-error]'));
}
await set('# A\n\npierwszy\n\ndrugi');at('pierwszy');let v=await press('pie');
ok('pod fragmentem z kursorem',v.indexOf('```mermaid')>v.indexOf('pierwszy')&&v.indexOf('```mermaid')<v.indexOf('drugi'),v);
await set('# A\n\n## B\n\nraz\n\ndwa\n\n## C\n\ntrzy');at('raz');v=await press('usage');
ok('sekcja nie rozcina sekcji',v.indexOf('## Użycie')>v.indexOf('dwa')&&v.indexOf('## Użycie')<v.indexOf('## C'),v);
v=await press('config');ok('kolejny przepis pod poprzednim',v.indexOf('## Konfiguracja')>v.indexOf('## Użycie')&&v.indexOf('## Konfiguracja')<v.indexOf('## C'),v);
await set('tekst');v=await press('title',{name:'Mój program',about:'Robi rzeczy.'});ok('tytuł na początku',v.startsWith('# Mój program\n\nRobi rzeczy.')&&v.trim().endsWith('tekst'),v);
await set('tekst');v=await press('license',{kind:'gpl',who:'Jan Test',year:'2026'});ok('licencja',v.includes('[GPL 3.0](https://choosealicense.com/licenses/gpl-3.0/)')&&v.includes('© 2026 Jan Test'),v);
rec('license').click();await wait(60);ok('licencja pamięta nazwisko',$('formDlg').querySelector('[name=who]').value==='Jan Test');$('formDlg').close('');await wait(60);ok('anulowanie nic nie wstawia',cm.getValue()===v);
const n=mdApp.tabs.list.length;await set('tekst');v=await press('meeting');ok('dokument w nowej karcie',v.startsWith('# Notatka')&&mdApp.tabs.list.length>n,mdApp.tabs.list.length);
await set('# A\n\npierwszy\n\ndrugi');at('pierwszy');await wait(50);$('recFind').focus();$('recFind').value='kolowy';$('recFind').dispatchEvent(new Event('input'));await wait(50);
$('recFind').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await wait(250);v=cm.getValue();$('recFind').value='';$('recFind').dispatchEvent(new Event('input'));
ok('szukanie nie gubi miejsca',v.indexOf('```mermaid')>0&&v.indexOf('```mermaid')<v.indexOf('drugi'),v);
await set('# A\n\npierwszy\n\ndrugi');document.querySelector('button[data-view=edit]').click();await wait(100);cm.setCursor({line:2,ch:3});v=await press('usage');
ok('w kodzie pod kursorem',v.indexOf('## Użycie')>v.indexOf('drugi')&&cm.hasFocus(),v);cm.setCursor({line:2,ch:3});v=await press('flow');ok('diagram w kodzie',v.indexOf('```mermaid')<v.indexOf('drugi'),v);
document.querySelector('button[data-view=read]').click();await wait(100);
// plakietki
await set('x');v=await press('badges',{version:'2.0-beta_1',license:'Apache 2.0'});
ok('plakietki z okna',v.includes('![Wersja 2.0-beta_1](https://img.shields.io/badge/wersja-2.0--beta__1-6C3A78) ![Licencja Apache 2.0](https://img.shields.io/badge/licencja-Apache%202.0-6C3A78)'),v);
await set('x');v=await press('badges',{repo:'https://github.com/markedjs/marked.git'});
ok('plakietki z repozytorium',v.includes('github/v/release/markedjs/marked?')&&v.includes('(https://github.com/markedjs/marked/releases)')&&v.split('[![').length===4,v);
ok('plakietki edytowalne',[...P.children].every(b=>b.contentEditable!=='false'));at('x');document.execCommand('insertText',false,'y');await wait(400);ok('plakietki bez zmian po edycji',cm.getValue()===v.replace('x','xy'),cm.getValue());
await set('x');v=await press('badges',{repo:'bzdura'});ok('złe repozytorium nic nie wstawia',v==='x',v);
// spis treści
await set('# T\n\nwstęp\n\n## Raz [x]\n\n### Pod\n\n## Raz [x]\n\nk');v=await press('toc');
ok('spis z nagłówków',v.includes('## Spis treści\n\n- [Raz \\[x\\]](#raz-x)\n  - [Pod](#pod)\n- [Raz \\[x\\]](#raz-x-1)'),v);
ok('odnośniki działają',[...P.querySelectorAll('a[href^="#"]')].every(a=>$('md-'+decodeURIComponent(a.getAttribute('href').slice(1)))));
cm.replaceRange('\n\n## Nowy',{line:cm.lastLine()});await wait(900);v=await press('toc');ok('spis się odświeża',v.split('## Spis treści').length===2&&v.includes('(#nowy)'),v);
await set('bez');v=await press('toc');ok('bez nagłówków nic nie wstawia',v==='bez',v);
// ramki
await set('x');v=await press('note',{kind:'WARNING',text:'Pierwszy\ndrugi'});ok('ramka',v.includes('> [!WARNING]\n> Pierwszy\n> drugi'),v);
for(const s of ['> [!NOTE]\n> Treść **ważna**','> [!TIP]\n> Raz\n>\n> - a\n> - b','> [!CAUTION]\n>\n> Po pustym']){
  await set(s);const q=P.querySelector('blockquote');ok('rysuje '+s.slice(4,9),!!q.dataset.alert&&!q.textContent.includes('[!'),q.outerHTML);ok('edytowalna '+s.slice(4,9),q.parentNode.contentEditable!=='false');
}
await set('> [!NOTE]\n> Treść');at('Treść');document.execCommand('insertText',false,' nowa');await wait(400);ok('edycja ramki',cm.getValue().trim()==='> [!NOTE]\n> Treść nowa',cm.getValue());
await set('> zwykły [!NOTE]');ok('zwykły cytat bez zmian',!P.querySelector('[data-alert]'));
// szukanie i zwijanie
$('recFind').value='apache';$('recFind').dispatchEvent(new Event('input'));ok('szukanie',document.querySelectorAll('.rec').length===1);
$('recFind').value='zzz';$('recFind').dispatchEvent(new Event('input'));ok('brak wyników',/Nic nie pasuje/.test($('recList').textContent));
$('recFind').value='';$('recFind').dispatchEvent(new Event('input'));
document.querySelector('[data-group=docs]').click();ok('zwijanie',document.querySelector('[data-group=docs]').getAttribute('aria-expanded')==='false'&&localStorage.getItem('mdedit.recipesShut')==='["docs"]');document.querySelector('[data-group=docs]').click();
// własne
await set('## Moja **sekcja**\n\ntreść');P.focus();S.selectAllChildren(P);$('recNew').click();await wait(80);
ok('podpowiada nazwę',$('msgInput').value==='Moja sekcja',$('msgInput').value);$('msgRow').querySelector('.primary').click();await wait(80);
const own=()=>document.querySelector('[aria-label="Moje"] .rec');ok('kategoria Moje',!!own());
await set('start');own().click();await wait(250);ok('wstawia własny',cm.getValue().includes('start\n\n## Moja **sekcja**\n\ntreść'),cm.getValue());
document.querySelector('[aria-label="Moje"] .ghost').click();await wait(60);[...document.querySelectorAll('#menu button')].find(b=>/Usuń/.test(b.textContent)).click();await wait(80);$('msgRow').querySelector('.primary').click();await wait(80);ok('usuwa własny',!own());
// angielski
setLang('en');await wait(50);await set('');v=await press('install');ok('po angielsku',v.startsWith('## Installation'),v);ok('etykiety en',/Meeting notes/.test($('recList').textContent));setLang('pl');
