// Pamięć przeglądarki na większe rzeczy: uchwyt folderu i czcionki użytkownika.
// mdDb('readonly' | 'readwrite', (magazyn) => żądanie) zwraca wynik żądania.
window.mdDb = (mode, fn) => new Promise((ok, fail) => {
  const o = indexedDB.open('mdedit', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  o.onerror = () => fail(o.error);
  o.onsuccess = () => {
    const t = o.result.transaction('kv', mode), r = fn(t.objectStore('kv'));
    t.oncomplete = () => { o.result.close(); ok(r.result); };
    t.onerror = t.onabort = () => { o.result.close(); fail(t.error); };
  };
});
