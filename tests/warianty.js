//! localStorage.setItem('mdedit.lang','pl')
// Warianty fragmentu w menu pod prawym przyciskiem, w dokumencie i w kodzie.
const cm=document.querySelector('.CodeMirror').CodeMirror,P=document.getElementById('paper'),M=document.getElementById('menu'),S=getSelection();
const set=async(t,ms=250)=>{document.activeElement.blur();for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new');cm.replaceSelection(t);await wait(ms)};
const it=(t,box=M)=>[...box.querySelectorAll('.item')].find(b=>b.querySelector('span').textContent===t);
const right=el=>{const r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.left+5,clientY:r.top+r.height/2}))};
const at=txt=>{P.focus();const w=document.createTreeWalker(P,4);while(w.nextNode()){const i=w.currentNode.data.indexOf(txt);if(i>=0){S.collapse(w.currentNode,i+1);return w.currentNode.parentElement}}throw Error('brak '+txt)};
const go=async(...p)=>{for(const x of p){const b=it(x);if(!b){ok('pozycja '+p.join('>'),false,[...M.querySelectorAll('span')].map(s=>s.textContent));return cm.getValue()}b.click()}await wait(250);return cm.getValue()};
const doc=async(src,txt,...p)=>{await set(src);right(at(txt));return go(...p)};
const eq=(n,v,e)=>ok(n,v.trim()===e.trim(),v);
// dokument
eq('cytat w ramkę',await doc('> siku\n\nk','siku','Rodzaj ramki','Ważne'),'> [!IMPORTANT]\n> siku\n\nk');
const type=t=>document.execCommand('insertText',false,t);type('X');await wait(400);eq('kursor zostaje w miejscu',cm.getValue(),'> [!IMPORTANT]\n> sXiku\n\nk');
right(at('sXiku'));ok('widać obecny wybór',it('Rodzaj ramki').querySelector('kbd').textContent==='Ważne');it('Rodzaj ramki').click();ok('zaznaczony wariant',it('Ważne').getAttribute('aria-checked')==='true');
eq('zmiana ramki',await go('Ostrzeżenie'),'> [!WARNING]\n> sXiku\n\nk');
eq('ramka w cytat',await doc('> [!TIP]\n>\n> raz\n>\n> - a','raz','Rodzaj ramki','Zwykły cytat'),'> raz\n>\n> - a');
eq('nagłówek',await doc('# Ala\n\nk','Ala','Poziom nagłówka','Nagłówek 4'),'#### Ala\n\nk');
eq('nagłówek podkreślony',await doc('Ala\n===\n\nk','Ala','Poziom nagłówka','Nagłówek 2'),'## Ala\n\nk');
eq('nagłówek w tekst',await doc('x\n# 1. Ala\ny','Ala','Poziom nagłówka','Zwykły tekst'),'x\n\n1\\. Ala\n\ny');
eq('lista numerowana',await doc('- a\n  - b\n\n    tekst\n- c','c','Rodzaj listy','Lista numerowana'),'1. a\n   - b\n\n     tekst\n2. c');
eq('tylko lista zagnieżdżona',await doc('- a\n  - b\n  - d\n- c','b','Rodzaj listy','Lista zadań'),'- a\n  - [ ] b\n  - [ ] d\n- c');
eq('zadania w punkty',await doc('1. [x] a\n2. [ ] b\n   dalej','a','Rodzaj listy','Lista punktowana'),'- a\n- b\n  dalej');
eq('język kodu',await doc('```js\nlet a=1\n```','a','Język kodu','Python'),'```python\nlet a=1\n```');
eq('bez języka',await doc('```bash\nls\n```','ls','Język kodu','Bez języka'),'```\nls\n```');
eq('kolumna',await doc('| a | b |\n| --- | --- |\n| 1 | 2 |','2','Wyrównanie kolumny','Do środka'),'| a | b |\n| --- | :-: |\n| 1 | 2 |');
await set('```mermaid\nflowchart TD\n  a --> b\n```');for(let i=0;i<80&&!P.querySelector('img[data-tone]');i++)await wait(50);right(P.querySelector('figure'));eq('kierunek schematu',await go('Kierunek schematu','W prawo'),'```mermaid\nflowchart LR\n  a --> b\n```');
await set('zwykły akapit');right(at('zwykły'));ok('akapit bez wariantów',!it('Rodzaj ramki')&&!it('Poziom nagłówka')&&!!it('Cofnij'));M.querySelector('.item').parentElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
// kod
await set('# A\n\n> [!IMPORTANT]\n> siku\n\n- a\n- b\n\n| a | b |\n| --- | --- |\n| 1 | 2 |');document.querySelector('button[data-view=edit]').click();await wait(100);
const code=async(line,ch,...p)=>{cm.setCursor({line,ch});cm.getInputField().dispatchEvent(new PointerEvent('contextmenu',{bubbles:true,cancelable:true,button:0}));return go(...p)};
let v=await code(2,6,'Rodzaj ramki','Wskazówka');ok('ramka w kodzie',v.includes('> [!TIP]\n> siku')&&cm.hasFocus()&&cm.getCursor().line===2,v);
v=await code(3,4,'Rodzaj ramki','Zwykły cytat');ok('kursor w kodzie za treścią',v.includes('# A\n\n> siku')&&cm.getCursor().line===2&&cm.getCursor().ch===4,cm.getCursor());
v=await code(5,2,'Rodzaj listy','Lista numerowana');ok('lista w kodzie',v.includes('1. a\n2. b'),v);
v=await code(9,7,'Wyrównanie kolumny','Do prawej');ok('kolumna w kodzie',v.includes('| --- | --: |'),v);
cm.undo();ok('jedno cofnięcie',cm.getValue().includes('| --- | --- |'));document.querySelector('button[data-view=read]').click();
