//! localStorage.setItem('mdedit.lang','pl')
// Okno edytora diagramów: model, klikanie, zapis do dokumentu.
const cm=document.querySelector('.CodeMirror').CodeMirror,P=document.getElementById('paper'),D=document.getElementById('dia'),$=(s)=>D.querySelector(s),$$=(s)=>[...D.querySelectorAll(s)];
const set=async(t,ms=250)=>{document.activeElement.blur();for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new');cm.replaceSelection(t);await wait(ms)};
const M=diagramModel,twice=(c)=>{const m=M.read(c);if(!m)return null;const o=M.write(m);return M.write(M.read(o))===o?o:'NIESTABILNY '+o};
const until=async(f,n=60)=>{for(let i=0;i<n&&!f();i++)await wait(50);return !!f()};
const btn=(t)=>$$('button').find(b=>b.textContent===t&&b.getClientRects().length),fill=(f,v)=>{f.focus();f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}))},key=(f,k,o={})=>f.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...o}));
const spot=(t)=>$$('#diaSpots .step').find(b=>b.title===t),fence=(c)=>'```mermaid\n'+c+'\n```';
// model
const flow=twice('graph TD;\n A[Ala ma]-->|tak|B{Kot?};\n A-.->C([x])\n B== mocno ==>D[(baza)]\n G[/we/] & H(r) --> I["a [b] #quot;c#quot;<br>d"]\n linkStyle 1 stroke:red\n %% uwaga')||'';
ok('model schematu',['A -->|tak| B','A -.-> C','B ==>|mocno| D','G --> I','H --> I','I["a [b] #quot;c#quot;<br>d"]','linkStyle 1 stroke:red','%% uwaga'].every(x=>flow.includes('  '+x)),flow);
const seq='sequenceDiagram\n  autonumber\n  actor K as Klient\n  K->>+Sklep: Cześć #59; hej\n  loop co dzień\n  Sklep-->>-K: Hej: tak\n  end\n  Note over K: x';ok('model sekwencji',twice(seq)===seq,twice(seq));
const pie='---\ntitle: x\n---\npie showData title Kawy\n  "A #quot;b" : 3\n  "C" : 2.5';ok('model wykresu',twice(pie)===pie,twice(pie));
for(const c of ['flowchart LR\n subgraph X\n A\n end','flowchart LR\n A["`**x**`"]','flowchart LR\n A@{shape: rect}','flowchart LR\n A---oB','flowchart LR\n A --x B','flowchart LR\n A[<b>x</b>]','gantt\n title x','flowchart LR\n A[x (y)] --> B',''])ok('zostaje w kodzie: '+c.split('\n').pop(),M.read(c)===null);
// nowy diagram
await set('ala',300);P.focus();getSelection().selectAllChildren(P.querySelector('p'));document.querySelector('[data-cmd=diagram]').click();ok('okno się otwiera',await until(()=>D.open&&spot('Początek')));
ok('pierwszy krok gotowy do pisania',document.activeElement.value==='Początek');fill(document.activeElement,'Start "a" [b]');key(document.activeElement,'Enter');
ok('Enter dodaje krok',await until(()=>spot('Nowy krok'))&&document.activeElement.value==='Nowy krok');fill(document.activeElement,'Drugi');ok('rysunek idzie za tekstem',await until(()=>spot('Drugi')));
$('#diaUndo').click();ok('cofnięcie tekstu',await until(()=>spot('Nowy krok')));$('#diaRedo').click();await until(()=>spot('Drugi'));
spot('Drugi').click();btn('Połącz z innym krokiem').click();await wait(200);spot('Koniec').click();ok('łączenie kroków',$('#diaPanel h3').textContent==='Strzałka'&&$$('#diaPanel select').map(s=>s.selectedOptions[0].textContent).join()==='Drugi,Koniec');fill($('textarea'),'opis (x)');
await until(()=>$$('.edge').length===4);ok('każda strzałka ma przycisk',$$('.edge').length===4,$$('.edge').length);
spot('Decyzja').click();btn('Usuń krok').click();ok('usunięcie kroku ze strzałkami',await until(()=>!spot('Decyzja')&&$$('.edge').length===2),$$('.edge').length);
$('#diaOk').click();await wait(500);const code='ala\n\n'+fence('flowchart LR\n  A(["Start #quot;a#quot; #91;b]"])\n  C([Koniec])\n  D[Drugi]\n  A --> D\n  D -->|"opis (x)"| C').replace('#91;','[');
ok('zapis do dokumentu',cm.getValue()===code&&!D.open,cm.getValue());ok('diagram w dokumencie',await until(()=>P.querySelectorAll('figure[data-mermaid]').length===1));
// zmiana istniejącego
const open=async()=>{P.querySelector('figure').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));return until(()=>D.open&&D.querySelector('#diaStage').shadowRoot.querySelector('svg'))};
ok('dwa kliknięcia otwierają okno',await open());$('#diaOk').click();await wait(200);ok('bez zmian w kodzie',cm.getValue()===code);
await open();btn('W dół').click();await wait(100);$('#diaCancel').click();ok('pytanie przed porzuceniem',await until(()=>document.getElementById('msg').open));document.querySelector('#msgRow button').click();await wait(100);ok('powrót do edycji',D.open);$('#diaOk').click();await wait(400);ok('zmiana kierunku',cm.getValue()===code.replace('LR','TD'),cm.getValue());
cm.undo();ok('cofnięcie w dokumencie',cm.getValue()===code);
const F=fence('pie\n  "A" : 3').replace(/\n/g,'\n  ');await set('- punkt\n\n  '+F+'\n\n- drugi',700);await open();fill($('.num'),'4,5');$('#diaOk').click();await wait(500);ok('diagram w liście',cm.getValue()==='- punkt\n\n  '+F.replace(': 3',': 4.5')+'\n\n- drugi',cm.getValue());
await set(fence('sequenceDiagram\n  Jan->>Ola: hej')+'\n\nkot',700);await open();key($('[data-text]'),'Enter');fill(document.activeElement,'cześć; #1');await wait(100);fill($$('.dia-line .field')[0],'Jan K.');$('#diaOk').click();await wait(500);
ok('sekwencja',cm.getValue()===fence('sequenceDiagram\n  participant Jan as Jan K.\n  participant Ola\n  Jan->>Ola: hej\n  Ola->>Jan: cześć#59; #35;1')+'\n\nkot',cm.getValue());ok('sekwencja się rysuje',await until(()=>P.querySelector('figure[data-mermaid]')&&!P.querySelector('[data-error]')));
await set(fence('gantt\n  title x\n  section A\n  a :a1, 2026-01-01, 3d'),700);P.querySelector('figure').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));await wait(300);ok('inne rodzaje otwierają kod',!D.open&&cm.getSelection().includes('gantt'),cm.getSelection());
mdApp.run('insert.diagram');await until(()=>D.open);$('#diaCancel').click();await wait(200);ok('nietknięty nowy diagram zamyka się bez pytania',!D.open&&!document.getElementById('msg').open);
// Przyciski nad rysunkiem nie mogą go zasłaniać. Klasa drzewa plików dawała im kiedyś tło po najechaniu.
const own=(el)=>[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch{return []}}).filter(r=>r.selectorText?.includes(':hover')&&/background/.test(r.cssText)&&el.matches(r.selectorText.replace(/:hover/g,'')));
mdApp.run('insert.diagram');await until(()=>$('#diaSpots .step'));ok('najechany krok widać',own($('#diaSpots .step')).length===0,own($('#diaSpots .step')).map(r=>r.cssText));$('#diaCancel').click();
