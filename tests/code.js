//!localStorage.setItem("mdedit.lastView","split")
// Pisanie w kodzie, podgląd, przewijanie, pliki i PDF.
const cm=document.querySelector('.CodeMirror').CodeMirror, P=document.getElementById('paper');
const set=async t=>{cm.setValue('');cm.replaceSelection(t);await wait(t.length>5000?900:250)};
const click=c=>document.querySelector('[data-cmd="'+c+'"]').click();
ok('welcome',P.querySelectorAll('h2').length===3&&P.querySelector('table')&&P.querySelector('.hljs-keyword'),P.innerHTML.slice(0,300));
const chk=(n,init,sel,cmd,exp)=>{cm.setValue(init);cm.setSelection(...sel);click(cmd);ok(n,cm.getValue()===exp,cm.getValue())};
const A=(l,c)=>({line:l,ch:c});
chk('bold word','ala żółw ma',[A(0,6),A(0,6)],'bold','ala **żółw** ma');
click('bold');ok('unbold',cm.getValue()==='ala żółw ma',cm.getValue());
chk('italic on bold','**abc**',[A(0,2),A(0,5)],'italic','***abc***');
click('italic');ok('unitalic',cm.getValue()==='**abc**',cm.getValue());
chk('bold sel incl marks','**abc** d',[A(0,0),A(0,7)],'bold','abc d');
chk('bold trailing sp','abc d',[A(0,0),A(0,4)],'bold','**abc** d');
chk('empty','',[A(0,0),A(0,0)],'code','``');
chk('h2 from h1','# T',[A(0,1),A(0,1)],'h2','## T');
chk('h2 off','## T',[A(0,1),A(0,1)],'h2','T');
chk('ol','a\nb',[A(0,0),A(1,1)],'ol','1. a\n2. b');
chk('ul->task','- a\n- b',[A(0,0),A(1,3)],'task','- [ ] a\n- [ ] b');
chk('task->ul','- [ ] a',[A(0,0),A(0,0)],'ul','- a');
chk('ul off','- a',[A(0,0),A(0,0)],'ul','a');
chk('quote','a\nb',[A(0,0),A(1,1)],'quote','> a\n> b');
chk('codeblock','a\nb',[A(0,0),A(1,1)],'block','```\na\nb\n```');
chk('table','tekst',[A(0,2),A(0,2)],'table','tekst\n\n| Kolumna 1 | Kolumna 2 |\n| --------- | --------- |\n|           |           |\n|           |           |\n');
ok('table sel',cm.getSelection()==='Kolumna 1',cm.getSelection());
chk('break','a\n\nb',[A(1,0),A(1,0)],'break','a\n\n<!-- pagebreak -->\n\nb');
await set('<img src=x onerror="window.pwn=1"><script>window.pwn=2</scr'+'ipt>\n\n[x](javascript:alert(1)) [y](https://e.pl) <a href="https://z.pl" target="_self">z</a>');
ok('xss',!window.pwn&&!P.innerHTML.includes('javascript:')&&!P.innerHTML.includes('onerror'),P.innerHTML);
ok('links blank',[...P.querySelectorAll('a[href]')].every(a=>a.target==='_blank'),P.innerHTML);
const png=(()=>{const c=document.createElement('canvas');c.width=900;c.height=300;const x=c.getContext('2d');x.fillStyle='#f97316';x.fillRect(0,0,900,300);return c.toDataURL()})();
let long='# Raport żółty\n\nWstęp z **grubym**, *kursywą*, ***obu***, ~~skreślonym~~, `kodem ąę` i [linkiem](https://example.com) → ✓. Do [sekcji](#tabela-szeroka). 😀\n\n## Listy\n\n1. raz\n2. dwa\n   - pod *punkt*\n   - drugi\n3. trzy\n\n- [x] zrobione\n- [ ] niezrobione\n\n> Cytat\n>\n> - w cytacie\n\n![o]('+png+')\n\n![brak](https://nie.ma/x.png)\n\n<details><summary>Więcej</summary>\n\nUkryty **tekst**\n\n</details>\n\n## Tabela szeroka\n\n| Nr | Opis | Kwota |\n|---:|------|:---:|\n';
for(let i=1;i<=30;i++)long+=`| ${i} | Dłuższy opis pozycji numer ${i}, który musi się zawinąć, bo ma dużo słów i nie mieści się w jednej linii tabeli | ${i}00 zł |\n`;
long+='\n```js\n// kod\nfunction a() {\n    return "zażółć";\n\tif (x) {}\n}\n```\n\n<!-- pagebreak -->\n\n# Nowa strona\n\n';
for(let i=1;i<=40;i++)long+=`### Punkt ${i}\n\n${'Lorem ipsum żółć gęś. '.repeat(1+i%5*8)}\n\n`;
await set(long);
ok('lines',marked.lexer(long).map(t=>t.raw).join('')===long);
ok('details one',P.querySelector('details strong')&&P.querySelector('details').textContent.includes('Ukryty'));
ok('pagebreak',P.querySelectorAll('.page-break').length===1);
ok('toc',document.querySelectorAll('#toc button').length===44,document.querySelectorAll('#toc button').length);
// sync
const pv=document.getElementById('preview');
document.querySelector('.editor').dispatchEvent(new Event('wheel'));
const ln=long.slice(0,long.indexOf('### Punkt 20')).split('\n').length-1;
for(let i=0;i<3;i++){cm.scrollTo(null,cm.heightAtLine(ln,'local'));await wait(200)}
const h=[...P.querySelectorAll('h3')][19];
const d=h.getBoundingClientRect().top-pv.getBoundingClientRect().top;ok('sync ed->pv',Math.abs(d)<60,d);
pv.dispatchEvent(new Event('wheel'));pv.scrollTop+=[...P.querySelectorAll('h3')][9].getBoundingClientRect().top-pv.getBoundingClientRect().top;await wait(400);
const l2=cm.lineAtHeight(cm.getScrollInfo().top,'local');ok('sync pv->ed',/Punkt 10$/.test(cm.getLine(l2)+cm.getLine(l2+1)+'')||/Punkt 10/.test([l2-2,l2-1,l2,l2+1,l2+2].map(i=>cm.getLine(i)).join()),[l2,cm.getLine(l2)]);
[...document.querySelectorAll('#toc button')].find(b=>b.textContent==='Punkt 30').click();await wait(300);
ok('toc jump',Math.abs([...P.querySelectorAll('h3')][29].getBoundingClientRect().top-pv.getBoundingClientRect().top-16)<3);
// mid-edit keeps nodes
const n0=P.lastElementChild,i0=P.querySelector('img');cm.replaceRange('X',A(0,3));await wait(long?900:250);ok('diff',n0===P.lastElementChild&&i0===P.querySelector('img')&&P.querySelector('h1').textContent.includes('X'));
ok('draft',await (async()=>{await wait(200);const r=await mdDb('readonly',s=>s.get('tab:'+mdApp.tabs.cur.id));return r.text===cm.getValue()&&r.dirty})());
ok('dirty',document.getElementById('state').textContent==='Niezapisane zmiany');
// save / open through fake handles
let written='';const H={name:'plik.md',createWritable:async()=>({write:async d=>{written=d},close:async()=>{}}),getFile:async()=>new File([new Uint8Array([0x23,0x20,0xBF,0xF3,0xB3,0xE6,13,10,0x61])],'stary.md',{lastModified:5})};
window.showSaveFilePicker=async()=>H;window.showOpenFilePicker=async()=>[{...H,name:'stary.md'}];window.confirm=()=>true;
mdApp.run('file.save');await wait(200);
ok('save',written===cm.getValue()&&document.getElementById('state').textContent==='Zapisano'&&mdApp.tabs.cur.name==='plik.md',document.getElementById('state').textContent);
const r=await markdownPdf(P,'t');ok('pdf notes',r.missing===1&&r.emoji,r);
mdApp.run('file.open');await wait(400);
ok('cp1250',cm.getValue()==='# żółć\na',cm.getValue());
cm.replaceRange('b',A(1,1));mdApp.run('file.save');await wait(300);ok('crlf',written==='# żółć\r\nab',written);
mdApp.run('file.new');ok('new',cm.getValue()==='');
await set('');const e=await markdownPdf(P,'t');ok('empty pdf',e.blob.size>500);
await set('```js\n'+'const x = 1;\n'.repeat(300)+'```\n');await wait(900);ok('strony długiego kodu',/^[5-7] stron A4$/.test(document.getElementById('pages').textContent),document.getElementById('pages').textContent);
// Nazwy z dokumentu nie mieszają się z aplikacją: każdy id aplikacji jako nagłówek wygląda zwyczajnie.
const ids=[...document.querySelectorAll('[id]')].filter(e=>!P.contains(e)).map(e=>e.id).filter(x=>/^[a-z]+$/.test(x)),cls=['tab','menu','pop','item','status','note','btn','seg','pane','side','toolbar','activity','tools','field','editor','work'];
await set('## Zwykły\n\n'+ids.map(x=>'## '+x+'\n\n').join('')+cls.map(x=>`<div class="${x}">a</div>\n\n`).join('')+'<div class="inne">a</div>\n\n[l](#menu)\n');await wait(700);
const look=e=>{const c=getComputedStyle(e);return ['position','display','width','border','background','color','padding','font','boxShadow','visibility'].map(k=>c[k]).join('|')};
const hs=[...P.querySelectorAll('h2')],odd=hs.filter((h,i)=>i&&look(h)!==look(hs[0])).map(h=>h.textContent);ok('nagłówki jak nazwy z aplikacji',ids.includes('menu')&&hs.length===ids.length+1&&!odd.length,odd);
const plain=look(P.querySelector('.md-inne')),bad2=cls.filter(x=>look(P.querySelector('.md-'+x))!==plain);ok('klasy jak w aplikacji',!bad2.length,bad2);
ok('id bez powtórzeń',ids.every(x=>document.querySelectorAll('[id="'+x+'"]').length===1));
dispatchEvent(new Event('beforeprint'));const l=P.querySelector('a[href="#md-menu"]');ok('link do sekcji w druku',!!l&&!!P.querySelector('#md-menu'));dispatchEvent(new Event('afterprint'));ok('link po druku',l.getAttribute('href')==='#menu');
const raw='Tekst <span id="menu" class="tab x" title="q">w środku</span> koniec\n';await set(raw);P.focus();getSelection().collapse(P.querySelector('p').firstChild,0);document.execCommand('insertText',false,'A');await wait(300);ok('zapis bez przedrostka',cm.getValue().includes('id="menu"')&&cm.getValue().includes('class="tab x"')&&cm.getValue().startsWith('A'),cm.getValue());
