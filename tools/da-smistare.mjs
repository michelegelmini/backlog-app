// Aggiunge titoli "da smistare" a Watch → Discover → To sort (status hidden + ext.toSort).
// Uso: node tools/da-smistare.mjs <file chiave> <lista.json> <etichetta>
// lista.json: [{ "title": "The Green Mile", "year": 1999, "kind": "film" }, ...]
// La chiave si legge dal file (riga con il link https://…/#sync=… o la sola chiave) e non viene mai stampata.
// Salta i titoli già in libreria (stesso id del catalogo o stesso titolo e anno ±1).
import { readFileSync } from 'node:fs'

const [keyFile, listFile, label = 'list'] = process.argv.slice(2)
if (!keyFile || !listFile) { console.error('uso: node tools/da-smistare.mjs <file chiave> <lista.json> <etichetta>'); process.exit(1) }
const line = readFileSync(keyFile, 'utf8').split('\n').map((l) => l.trim()).find((l) => /#sync=|^[A-Za-z0-9]{16,64}$/.test(l)) ?? ''
const m = /^(https:\/\/[^#\s]+?)\/?#sync=([A-Za-z0-9]{16,64})$/.exec(line)
const base = m ? m[1] : process.env.BACKLOG_SERVER
const key = m ? m[2] : line
if (!base || !key) { console.error('chiave o indirizzo mancanti'); process.exit(1) }

const api = async (path, body) => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
  return r.json()
}
const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim()
const today = new Date().toISOString().slice(0, 10)

const list = JSON.parse(readFileSync(listFile, 'utf8'))
const st = await api('/api/state')
const lib = Object.values(st.items).filter((i) => !i.deleted && i.kind !== 'game')
const out = [], skipped = [], missing = []
for (const w of list) {
  const kind = w.kind ?? 'film'
  const known = (x) => x.kind === kind && norm(x.title) === norm(w.title) && (!w.year || !x.year || Math.abs(x.year - w.year) <= 1)
  if (lib.some(known)) { skipped.push(w.title); continue }
  let hits = []
  try { hits = await api(`/api/watch/search?kind=${kind}&q=${encodeURIComponent(w.title)}`) } catch (e) { console.log('ricerca:', w.title, e.message) }
  const h = hits.find((x) => norm(x.title) === norm(w.title) && (!w.year || !x.year || Math.abs(x.year - w.year) <= 1))
    ?? hits.find((x) => w.year && x.year && Math.abs(x.year - w.year) <= 1)
  if (h && lib.some((x) => x.ext?.motnId === h.motnId)) { skipped.push(w.title); continue }
  if (!h) missing.push(w.title)
  const id = h ? `${kind}-m${h.motnId}` : `${kind}-s-${label}-${norm(w.title).replace(/ /g, '-')}`
  out.push({
    id, kind, title: h?.title ?? w.title, year: h?.year ?? w.year, status: 'hidden', statusByUser: true, addedAt: today,
    cover: h?.cover, genres: h?.genres, runtime: h?.runtime, about: h?.about,
    ext: { ...(h ? { motnId: h.motnId } : {}), toSort: label }, watch: h ? { at: today, opts: h.opts } : undefined, t: Date.now(),
  })
  await new Promise((r) => setTimeout(r, 400))
}
if (out.length) await api('/api/state/items', { items: Object.fromEntries(out.map((i) => [i.id, JSON.parse(JSON.stringify(i))])) })
console.log(`aggiunti ${out.length}, già in libreria ${skipped.length}, non trovati nel catalogo ${missing.length}`)
if (skipped.length) console.log('già in libreria:', skipped.join('; '))
if (missing.length) console.log('non trovati:', missing.join('; '))
