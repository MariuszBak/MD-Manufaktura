// Klawiatura, linki, wklejanie i motyw dokumentu.
// 4. klawiatura
await T('skrót #','',()=>{P.focus();type('##');key(' ');type('Nag')},'## Nag\n');
await T('skrót -','',()=>{P.focus();type('-');key(' ');type('raz');key('Enter');type('dwa')},'- raz\n- dwa\n');
await T('enter akapit','ala',()=>{at('ala');key('Enter');type('kot')},'ala\n\nkot');
await T('enter po nagłówku','# ala\ntekst',()=>{at('ala');key('Enter');type('kot')},'# ala\n\nkot\n\ntekst');
await T('enter zadanie','- [x] ala',()=>{at('ala');key('Enter');type('kot')},'- [x] ala\n- [ ] kot');
await T('enter w kodzie','```js\nab\n```',()=>{at('ab');key('Enter');type('cd')},'```js\nab\ncd\n```');
await T('shift enter','ala',()=>{at('ala');key('Enter',{shiftKey:true});type('kot')},'ala\\\nkot');
await T('tab lista','- a1\n- b1',()=>{at('b1');key('Tab')},'- a1\n  - b1');
await T('shift tab','- a1\n  - b1\n  - c1',()=>{at('b1');key('Tab',{shiftKey:true})},'- a1\n- b1\n  - c1');
await T('ctrl b','ala ma',()=>{sel('ma');key('b',{ctrlKey:true})},'ala **ma**');
await T('znaki specjalne','ala',()=>{at('ala');type(' *x* _y_ `z` [a](b) <i>')},'ala \\*x\\* \\_y\\_ \\`z\\` \\[a](b) \\<i>');
await set('ala\n\nkot');at('ala');type(' 1');await val();type('2');await val();key('z',{ctrlKey:true});ok('cofnij',cm.getValue()==='ala\n\nkot'&&P.textContent.replace(/\s/g,'')==='alakot'&&P.contains(S.anchorNode),[cm.getValue(),P.textContent]);
key('y',{ctrlKey:true});ok('ponów',cm.getValue()==='ala 12\n\nkot',cm.getValue());
await set('ala ma kota. \n\n- a \n  - b \n\n## H \n\nx');ok('spacja na końcu nie blokuje',!P.querySelector('[contenteditable=false]'),P.innerHTML);
await set('ala \n\nkot\n');at('ala');type('X');v=await val();ok('spacja na końcu nie dodaje linii',/^ala ?X \n\nkot\n$|^alaX ?\n\nkot\n$/.test(v),v);
// link
await set('ala ma kota');sel('ma');cmd('link');await wait(50);document.getElementById('askUrl').value='x.pl/a b';document.getElementById('ask').close('ok');v=await val();ok('link',v==='ala [ma](<https://x.pl/a b>) kota',v);
await set('ala ma kota');sel('ma');cmd('link');await wait(50);document.getElementById('askUrl').value='javascript:alert(1)';document.getElementById('ask').close('ok');v=await val();ok('link js odrzucony',v==='ala ma kota',v);
await set('ala [ma](https://x.pl) kota');at('ma');cmd('link');await wait(50);ok('link prefill',document.getElementById('askUrl').value==='https://x.pl');document.getElementById('ask').close('remove');v=await val();ok('link usuń',v==='ala ma kota',v);
// wklejanie
const paste=(h,t)=>{const d=new DataTransfer();if(h)d.setData('text/html',h);d.setData('text/plain',t);S.anchorNode.parentElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))};
await set('ala');at('ala');key('Enter');paste('<b style="font-weight:normal"><h2 style="color:red" onclick="x()">Nag</h2><p>Tekst <span style="font-weight:700">b</span> <strong>c</strong><script>1<\/script></p><ul><li>x</li></ul></b>','z');v=await val();ok('wklej html',/^ala\n\n## Nag\n\nTekst b \*\*c\*\*\n\n- x\s*$/.test(v),v);
await set('```\nab\n```');at('ab');paste('<b>q</b>','x\ny');v=await val();ok('wklej w kodzie',v==='```\nabx\ny\n```',v);
// blok HTML zablokowany
await set('<div align="center"><b>x</b></div>\n\nala');ok('html zablokowany',P.children[0].contentEditable==='false'&&P.children[1].isContentEditable);
{const L=P.children[0],r=L.getBoundingClientRect(),hit=(x,y)=>L.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,clientX:x,clientY:y})),V=document.getElementById('app')?.dataset.view||document.querySelector('[data-view]').dataset.view;
ok('podpis widoczny bez najechania',getComputedStyle(L,'::after').content.length>4&&!P.children[1].dataset.source,getComputedStyle(L,'::after').content);
hit(r.left+5,r.top+5);ok('klik poza podpisem nic nie otwiera',!cm.getSelection());
hit(r.right-20,r.top-5);await wait(200);ok('podpis otwiera kod',cm.getSelection()==='<div align="center"><b>x</b></div>'&&document.querySelector('.views [data-view=split]').getAttribute('aria-pressed')==='true',cm.getSelection());
document.querySelector('.views [data-view=read]').click();}
// &nbsp; nie blokuje akapitu i wraca w tym samym zapisie
await set('**Dokument**.\n&nbsp;\n## Od czego');ok('nbsp nie blokuje',!P.querySelector('[data-source]'),P.innerHTML);
at('Dokument');type('X');v=await val();ok('nbsp zostaje po edycji',v==='**DokumentX**.\n&nbsp;\n\n## Od czego',v);
await set('ala\n\n&nbsp;\n\nkot');ok('samo nbsp',!P.querySelector('[data-source]'));at('kot');type('X');v=await val();ok('samo nbsp zostaje',v==='ala\n\n&nbsp;\n\nkotX',v);
await set('a&nbsp;b `c`');at('b ');type('X');v=await val();ok('nbsp w środku',/^a&nbsp;b ?X ?`c`$/.test(v),v);
// PDF po edycji bez blur
await set('ala');at('ala');type(' 5');const r=await markdownPdf(P,'t');ok('pdf',r.blob.size>1000);
// motyw
const H=document.getElementById('sheet'),bg=()=>getComputedStyle(H).backgroundColor;const R0=document.documentElement;ok('motyw auto jasny',H.dataset.theme==='light'&&bg()==='rgb(255, 255, 255)',[H.dataset.theme,bg()]);document.getElementById('theme').click();ok('motyw auto ciemny',R0.dataset.theme==='dark'&&bg()==='rgb(24, 28, 26)',bg());
document.querySelector('[data-paper=light]').click();ok('motyw jasny osobno',bg()==='rgb(255, 255, 255)'&&R0.dataset.theme==='dark',bg());
