// Bilder liegen in OneDrive gebündelt in Paketen (App/bilder/*.bin, Verzeichnis App/bilder/index.json).
// Ein Bild wird mit einer Bereichsanfrage (Range) aus seinem Paket gelesen. Antwortet der Server mit dem
// ganzen Paket statt dem Bereich, wird es einmal geladen und im Arbeitsspeicher geschnitten.
export function bildLeser({ index, paketUrl, holen = (u, o) => fetch(u, o), parallel = 6 }) {
  const ganz = {};               // Paketname -> Promise<ArrayBuffer> (nur wenn kein Range möglich)
  let laeuft = 0; const warte = [];
  async function lies(name, off, len, neuUrl) {
    const u = await paketUrl(name, neuUrl);
    if (!u) return null;
    if (ganz[name]) return new Blob([(await ganz[name]).slice(off, off + len)], { type: 'image/jpeg' });
    const r = await holen(u, { headers: { Range: `bytes=${off}-${off + len - 1}` } });
    if ((r.status === 401 || r.status === 403 || r.status === 410) && !neuUrl) return lies(name, off, len, true);  // Link abgelaufen
    if (r.status === 206) return new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
    if (r.ok) { ganz[name] = r.arrayBuffer(); return new Blob([(await ganz[name]).slice(off, off + len)], { type: 'image/jpeg' }); }
    throw new Error('Bildpaket ' + name + ': ' + r.status);
  }
  return async function hole(pfad) {
    const e = (await index())?.pakete?.[pfad];
    if (!e) return null;
    if (laeuft >= parallel) await new Promise(r => warte.push(r));
    laeuft++;
    try { return await lies(e[0], e[1], e[2]); } finally { laeuft--; warte.shift()?.(); }
  };
}
