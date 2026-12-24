// Prywatny folder przeglądarki w roli folderu z dysku.
const A=mdApp,root=await navigator.storage.getDirectory();
const cm=document.querySelector('.CodeMirror').CodeMirror,P=document.getElementById('paper');
const put=async(path,data)=>{const s=path.split('/');let d=root;for(const x of s.slice(0,-1))d=await d.getDirectoryHandle(x,{create:true});const w=await (await d.getFileHandle(s.at(-1),{create:true})).createWritable();await w.write(data);await w.close()};
const read=async path=>{const s=path.split('/');let d=root;for(const x of s.slice(0,-1))d=await d.getDirectoryHandle(x);return (await (await d.getFileHandle(s.at(-1))).getFile()).text()};
const has=async path=>{try{await read(path);return true}catch{return false}};
const png=await new Promise(r=>{const c=document.createElement('canvas');c.width=40;c.height=20;c.toBlob(r)});
await put('README.md','# Czytaj\n\n![p](obrazy/plan.png)\n');await put('oferty/Oferta.md','# Oferta\n\nCena żółta\n\n![p](../obrazy/plan.png)\n');await put('oferty/Cennik.md','# Cennik\r\n\r\ncena 5\r\n');await put('obrazy/plan.png',png);await put('dane.xyz','x');await put('.ukryty.md','x');
const T=document.getElementById('tree'),node=n=>[...T.querySelectorAll('.node')].find(e=>e.textContent===n),names=()=>[...T.querySelectorAll('.node')].map(e=>e.textContent).join('|');
const tabs=()=>[...document.querySelectorAll('.tab')].map(e=>e.textContent+(e.classList.contains('preview')?'*':'')+(e.classList.contains('dirty')?'!':'')).join('|');
const msg=async(id,value)=>{for(let i=0;i<20&&!document.getElementById('msg').open;i++)await wait(50);if(value!==undefined)document.getElementById('msgInput').value=value;const b=[...document.querySelectorAll('#msgRow button')].find(x=>x.value===id);b.click();await wait(250)};
const dbl=e=>{e.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));e.isConnected&&e.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2}))};
