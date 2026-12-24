// Wspólne pomocniki testów pisania w dokumencie. run.mjs dokleja je przed każdym testem visual-*.
const cm=document.querySelector('.CodeMirror').CodeMirror, P=document.getElementById('paper'), S=getSelection();
const NEW=()=>{for(const b of mdApp.tabs.list)b.dirty=false;mdApp.run('file.new')};
const set=async t=>{document.activeElement.blur();NEW();cm.replaceSelection(t);await wait(180)};
const find=(txt,from=0)=>{const w=document.createTreeWalker(P,4);while(w.nextNode()){const i=w.currentNode.data.indexOf(txt);if(i>=0)return [w.currentNode,i]}throw Error('brak '+txt)};
const sel=(txt)=>{P.focus();const [n,i]=find(txt);S.setBaseAndExtent(n,i,n,i+txt.length)};
const at=(txt,end=true)=>{P.focus();const [n,i]=find(txt);S.collapse(n,end?i+txt.length:i)};
const type=t=>document.execCommand('insertText',false,t);
const cmd=c=>{const b=document.querySelector('[data-cmd="'+c+'"]');b.click()};
const key=(k,o={})=>{const e=new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...o});(S.anchorNode?.nodeType===3?S.anchorNode.parentElement:S.anchorNode||P).dispatchEvent(e);if(!e.defaultPrevented&&k==='Enter')document.execCommand(o.shiftKey?'insertLineBreak':'insertParagraph');return e.defaultPrevented};
const val=async()=>{await wait(300);return cm.getValue()};
const T=async(n,init,pre,exp)=>{await set(init);await pre();const r=await val();ok(n,r===exp,r)};
