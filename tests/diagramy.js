//! localStorage.setItem('mdedit.lang','pl')
// Diagramy Mermaid w dokumencie, przy edycji, w PDF i przy błędzie.
const cm=document.querySelector('.CodeMirror').CodeMirror,P=document.getElementById('paper'),S=getSelection();
const set=async(t,ms=250)=>{document.activeElement.blur();for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new');cm.replaceSelection(t);await wait(ms)};
const F='```mermaid\nflowchart LR\n  A[Zażółć] --> B\n```',figs=()=>P.querySelectorAll('figure[data-mermaid]');
const pages=()=>document.getElementById('pages').textContent;
ok('biblioteka czeka na pierwszy diagram',!window.mermaid);
await set('ala\n\n'+F+'\n\nkot',1500);
ok('diagram',figs().length===1&&!P.querySelector('pre'),P.innerHTML.slice(0,500));
const vis=()=>[...P.querySelectorAll('img[data-tone]')].filter(i=>i.getClientRects().length).map(i=>i.dataset.tone+(i.naturalWidth>50)).join();
ok('jasny obraz',vis()==='lighttrue',vis());mdApp.run('theme.dark');await wait(100);ok('ciemny obraz',vis()==='darktrue',vis());mdApp.run('theme.light');
const type=(txt,x)=>{P.focus();const w=document.createTreeWalker(P,4);while(w.nextNode()){const i=w.currentNode.data.indexOf(txt);if(i>=0){S.collapse(w.currentNode,i+txt.length);break}}document.execCommand('insertText',false,x)};
type('kot','X');await wait(350);ok('edycja obok nie rusza kodu',cm.getValue()==='ala\n\n'+F+'\n\nkotX',cm.getValue());
P.children[1].remove();type('kotX','Y');await wait(350);ok('usunięty diagram znika z kodu',cm.getValue().replace(/\n+/g,'|')==='ala|kotXY',cm.getValue());
await set('~~~mermaid tytuł\npie\n  "A" : 3\n~~~\n\nkot',700);type('kot','X');await wait(350);ok('zapis bloku bez zmian',cm.getValue().startsWith('~~~mermaid tytuł\npie\n  "A" : 3\n~~~\n'),cm.getValue());ok('inny rodzaj',figs().length===1);
await set('- punkt\n\n  '+F.replace(/\n/g,'\n  ')+'\n\n- drugi',500);ok('diagram w liście',figs().length===1&&figs()[0].dataset.source==='Edytuj',P.innerHTML.slice(0,300));
type('drugi','X');await wait(350);ok('lista z diagramem po edycji',cm.getValue()==='- punkt\n\n  '+F.replace(/\n/g,'\n  ')+'\n\n- drugiX',cm.getValue());
await set('```mermaid\nflowchart LR\n  A[ --> B\n```\n\nkot',500);const e=P.querySelector('pre')?.dataset.error||'';ok('błąd z opisem',e.startsWith('Błąd w diagramie\n')&&e.includes('line 2'),e);
type('kot','X');await wait(350);ok('błędny kod zostaje',cm.getValue()==='```mermaid\nflowchart LR\n  A[ --> B\n```\n\nkotX',cm.getValue());
await set('```mermaid\nflowchart LR\n  A["<img src=x onerror=alert(1)>"] --> B\n  click B "javascript:alert(1)"\n```',500);ok('bez obcego kodu',!P.querySelector('figure svg,figure script')&&P.querySelectorAll('figure img').length<=2,P.innerHTML.slice(0,300));
await set('ala\n\n'+F,400);const r=await markdownPdf(P,'t'),txt=await r.blob.text();ok('PDF z jednym obrazem',r.missing===0&&(txt.match(/\/Subtype ?\/Image/g)||[]).length>0,[r.missing,txt.length]);
const big='```mermaid\nflowchart TD\n'+Array.from({length:40},(_,i)=>`  A${i} --> A${i+1}`).join('\n')+'\n```';await set(big,1400);ok('wysoki diagram mieści się na stronie',pages()==='1 strona A4',pages());
// kopiowanie i wklejanie
await set('ala\n\n'+F,400);{const d=new DataTransfer();d.setData('text/html',P.innerHTML);d.setData('text/plain','x');await set('kot',250);P.focus();S.selectAllChildren(P.lastElementChild.firstElementChild);S.collapseToEnd();P.querySelector('p').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));await wait(400);ok('wklejony diagram',cm.getValue().includes(F),cm.getValue());}
ok('menu wstawiania',[...document.querySelectorAll('#menubar button')][1].click()===undefined&&document.getElementById('menu').textContent.includes('Diagram…'));
