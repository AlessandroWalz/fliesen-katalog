// IndexedDB als einfacher Schlüssel-Wert-Speicher. Hält Katalog, Briefpapier, Warenkorb, Kunden und Anmeldung
// auf dem Gerät, damit die App auch offline läuft.
const NAME = 'fliesen-katalog';
let dbp = null;

function oeffnen() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); location.reload(); }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}

const anfrage = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function hole(key) {
  const d = await oeffnen();
  return anfrage(d.transaction('kv').objectStore('kv').get(key));
}

export async function setze(key, wert) {
  const d = await oeffnen();
  const t = d.transaction('kv', 'readwrite');
  t.objectStore('kv').put(wert, key);
  return new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}

export async function loesche(key) {
  const d = await oeffnen();
  const t = d.transaction('kv', 'readwrite');
  t.objectStore('kv').delete(key);
  return new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
