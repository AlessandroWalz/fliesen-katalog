// Bilder liegen in OneDrive gebündelt in Paketen (App/bilder/*.bin, Verzeichnis App/bilder/index.json).
// Ein Bild wird mit einer Bereichsanfrage (Range) aus seinem Paket gelesen. Klappt das nicht (Browser blockt die
// Anfrage, z. B. Safari, oder der Server liefert das ganze Paket), wird das Paket einmal ganz geladen
// (über ganzHolen, denselben Weg wie katalog.json) und im Arbeitsspeicher geschnitten.
export function bildLeser({ index, paketUrl, ganzHolen, holen = (u, o) => fetch(u, o), parallel = 6, melde = () => {} }) {
  const ganz = {};               // Paketname -> Promise<ArrayBuffer>
  let rangeGeht = true;          // nach dem ersten Fehlschlag nur noch ganze Pakete
  let laeuft = 0; const warte = [];
  const stueck = (buf, off, len) => new Blob([buf.slice(off, off + len)], { type: 'image/jpeg' });
  function paketGanz(name) {
    ganz[name] ??= ganzHolen(name).catch(e => { delete ganz[name]; throw e; });
    return ganz[name];
  }
  async function bereich(name, off, len, neuUrl) {
    const u = await paketUrl(name, neuUrl);
    if (!u) return null;
    const r = await holen(u, { headers: { Range: `bytes=${off}-${off + len - 1}` } });
    if ((r.status === 401 || r.status === 403 || r.status === 410) && !neuUrl) return bereich(name, off, len, true);  // Link abgelaufen
    if (r.status === 206) return new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
    if (r.ok) { ganz[name] ??= r.arrayBuffer(); return stueck(await ganz[name], off, len); }
    throw new Error('Status ' + r.status);
  }
  async function lies(name, off, len) {
    if (ganz[name]) return stueck(await ganz[name], off, len);
    if (rangeGeht) {
      try { const b = await bereich(name, off, len); if (b) return b; }
      catch (e) { melde('Bereichsabruf ' + name + ' fehlgeschlagen, lade ganzes Paket: ' + (e?.message || e)); }
      rangeGeht = false;
    }
    return stueck(await paketGanz(name), off, len);
  }
  return async function hole(pfad) {
    const e = (await index())?.pakete?.[pfad];
    if (!e) return null;
    if (laeuft >= parallel) await new Promise(r => warte.push(r));
    laeuft++;
    try { return await lies(e[0], e[1], e[2]); } finally { laeuft--; warte.shift()?.(); }
  };
}
