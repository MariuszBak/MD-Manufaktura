//! localStorage.setItem('mdedit.lang','pl')
// Menu pod prawym przyciskiem: kod, dokument, pola tekstowe, edytor diagramów. Schowek jest podstawiony.
const cm=document.querySelector('.CodeMirror').CodeMirror,P=document.getElementById('paper'),M=document.getElementById('menu'),D=document.getElementById('dia');
let clipText='',clipItems=null;Object.defineProperty(navigator,'clipboard',{value:{writeText:async(t)=>{clipText=t},readText:async()=>clipText,write:async(i)=>{clipItems=i},read:async()=>[new ClipboardItem({'text/html':new Blob(['<b>gruby</b>'],{type:'text/html'}),'text/plain':new Blob(['gruby'],{type:'text/plain'})})]}});
const set=async(t,ms=300)=>{document.activeElement.blur();for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new');cm.replaceSelection(t);await wait(ms)};
const until=async(f,n=60)=>{for(let i=0;i<n&&!f();i++)await wait(50);return !!f()};
const right=(el,o={})=>{const r=el.getBoundingClientRect(),e=new PointerEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.left+Math.min(20,r.width/2),clientY:r.top+r.height/2,...o});el.dispatchEvent(e);return e.defaultPrevented};
const names=()=>[...M.children].filter(x=>x.matches('.item')).map(b=>b.querySelector('span').textContent),it=(t,box=M)=>[...box.querySelectorAll('.item')].find(b=>b.querySelector('span').textContent===t);
const choose1=async(...path)=>{for(const p of path){const b=it(p);if(!b||b.disabled)return ok('pozycja '+path.join('>'),false,names());b.click()}await wait(350)};
const key=(k)=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
const caret=(el,a,b=a)=>{P.focus();const w=document.createTreeWalker(el,4),n=w.nextNode();getSelection().setBaseAndExtent(n,a,n,b)};
// dokument
await set('ala ma [link](https://a.pl/x) kota\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nkoniec');
caret(P.querySelector('p'),0,3);ok('menu w dokumencie',right(P.querySelector('p'))&&!M.hidden&&names().includes('Wytnij')&&!it('Wytnij').disabled,names());
ok('Shift zostawia menu przeglądarki',(key('Escape'),!right(P.querySelector('p'),{shiftKey:true})&&M.hidden));
right(P.querySelector('p'));await choose1('Formatowanie','Pogrubienie');ok('pogrubienie z podmenu',cm.getValue().startsWith('**ala** ma'),cm.getValue());
right(P.querySelector('p'));it('Formatowanie').click();ok('znacznik formatowania',it('Pogrubienie').getAttribute('aria-checked')==='true'&&it('Kursywa').getAttribute('aria-checked')==='false');
key('ArrowLeft');ok('strzałka w lewo zamyka podmenu',!M.querySelector('.submenu')&&!M.hidden&&document.activeElement===it('Formatowanie'));key('ArrowRight');ok('strzałka w prawo otwiera',!!M.querySelector('.submenu')&&document.activeElement===it('Pogrubienie'));key('Escape');key('Escape');ok('Esc zamyka',M.hidden);
const a=()=>P.querySelector('a[href]');right(a());ok('polecenia linku',['Otwórz link','Zmień link…','Kopiuj adres','Usuń link'].every(x=>names().includes(x)),names());await choose1('Kopiuj adres');ok('adres linku',clipText==='https://a.pl/x',clipText);
right(a());await choose1('Usuń link');ok('usunięty link',cm.getValue().startsWith('**ala** ma link kota\n'),cm.getValue());
const cell=()=>P.querySelectorAll('td')[1];caret(cell(),0);right(cell());await choose1('Tabela','Dodaj wiersz poniżej');ok('wiersz tabeli',P.querySelectorAll('tr').length===3);
caret(cell(),0);right(cell());await choose1('Tabela','Usuń tabelę');ok('usunięta tabela',!/\|/.test(cm.getValue())&&cm.getValue().includes('koniec'),cm.getValue());
const last=()=>[...P.querySelectorAll('p')].pop();caret(last(),0,6);right(last());await choose1('Wklej');ok('wklejanie z formatowaniem',cm.getValue().trim().endsWith('**gruby**'),cm.getValue());
clipText='zwykły';caret(last(),0,3);right(last());await choose1('Wklej bez formatowania');ok('wklejanie bez formatowania',cm.getValue().includes('zwykły'),cm.getValue());
right(P.querySelector('p'));await choose1('Zaznacz wszystko');ok('zaznacz wszystko',getSelection().toString().includes('ala')&&getSelection().toString().includes('zwykły'),getSelection().toString());
right(P.querySelector('p'),{button:0});ok('klawisz menu',!M.hidden);key('Escape');
// obraz
const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
await set('ala\n\n![p]('+px+')',500);const img=()=>P.querySelector('img');right(img());ok('polecenia obrazu',names().includes('Zmień obraz…')&&!names().includes('Kopiuj adres'),names());await choose1('Kopiuj obraz');ok('obraz w schowku',(await clipItems[0].getType('image/png')).size>50);
right(img());await choose1('Usuń obraz');ok('usunięty obraz',cm.getValue().trim()==='ala',cm.getValue());
// diagram i fragment z kodu
const dia='```mermaid\nflowchart LR\n  A[Raz] --> B[Dwa]\n```';await set('ala\n\n'+dia+'\n\n<div>x</div>\n\nkot',1500);const fig=()=>P.querySelector('figure');right(fig());ok('polecenia diagramu',names()[0]==='Edytuj'&&!names().includes('Wytnij'),names());
await choose1('Kopiuj kod');ok('kod diagramu',clipText===dia,clipText);clipItems=null;right(fig());await choose1('Kopiuj jako obraz');ok('diagram jako obraz',(await clipItems[0].getType('image/png')).size>1000);
const html=P.querySelector('.blk[data-source]:not([data-diagram])');right(html.firstElementChild||html);await choose1('Kopiuj kod');ok('kod fragmentu HTML',clipText.trim()==='<div>x</div>',clipText);
right(fig());await choose1('Usuń');ok('usunięty diagram',!cm.getValue().includes('mermaid')&&cm.getValue().startsWith('ala')&&cm.getValue().endsWith('kot'),cm.getValue());cm.undo();await wait(300);ok('cofnięcie usunięcia',cm.getValue().includes('mermaid'));
// kod
mdApp.run('view.code');await set('raz dwa trzy');const sc=cm.getWrapperElement().querySelector('.CodeMirror-scroll'),at=(ch)=>{const c=cm.charCoords({line:0,ch},'window');return{clientX:c.left+1,clientY:(c.top+c.bottom)/2}};
right(sc,at(5));ok('kursor w kodzie pod myszą',cm.getCursor().ch===5&&it('Kopiuj').disabled,cm.getCursor());key('Escape');cm.setSelection({line:0,ch:4},{line:0,ch:7});right(sc,at(5));await choose1('Formatowanie','Pogrubienie');ok('pogrubienie w kodzie',cm.getValue()==='raz **dwa** trzy',cm.getValue());
clipText='x\ny';right(sc,at(1));await choose1('Wklej');ok('wklejanie w kodzie',cm.getValue()==='rx\nyaz **dwa** trzy',cm.getValue());right(cm.getInputField(),{button:0});ok('klawisz menu w kodzie',!M.hidden);key('Escape');mdApp.run('view.doc');
// edytor diagramów i pole tekstowe w oknie
await wait(200);mdApp.run('insert.diagram');await until(()=>D.querySelector('#diaSpots .step'));const n=(t)=>[...D.querySelectorAll('#diaSpots .step')].find(b=>b.title===t);
right(n('Decyzja'));ok('menu w oknie diagramu',D.contains(M)&&names().includes('Usuń krok')&&M.getBoundingClientRect().width>100,names());ok('menu nad oknem',M.contains(document.elementFromPoint(M.getBoundingClientRect().left+20,M.getBoundingClientRect().top+20)));await choose1('Kształt','Koło');ok('kształt z menu',D.querySelector('#diaPanel [aria-label="Koło"]').getAttribute('aria-pressed')==='true');
right(D.querySelector('.edge'));await choose1('Wstaw krok pośrodku');ok('krok pośrodku',await until(()=>n('Nowy krok')));const f=D.querySelector('textarea');clipText='z\nmenu';f.select();right(f);ok('menu pola',names().join()==='Wytnij,Kopiuj,Wklej,Zaznacz wszystko',names());await choose1('Wklej');ok('wklejanie w polu',f.value==='z\nmenu',f.value);
right(D.querySelector('#diaCanvas'),{clientX:200,clientY:200});ok('menu pustego miejsca',names().includes('Kierunek')&&!it('Cofnij').disabled,names());key('Escape');ok('Esc zamyka tylko menu',M.hidden&&D.open);
