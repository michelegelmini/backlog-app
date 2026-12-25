// Notifiche Apple (APNs) con la chiave .p8 creata da Michele nel sito Apple Developer (incollata in Settings, mai nel codice).
const HOST = { production: 'https://api.push.apple.com', development: 'https://api.sandbox.push.apple.com' }
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)))

export function checkP8(p8) {
  return /-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----/.test(p8 ?? '')
}

// token JWT firmato ES256 (valido un'ora per Apple: se ne fa uno nuovo a ogni invio)
async function jwt({ p8, keyId, teamId }) {
  const der = Uint8Array.from(atob(p8.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = enc({ alg: 'ES256', kid: keyId }) + '.' + enc({ iss: teamId, iat: Math.floor(Date.now() / 1000) })
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head))
  return head + '.' + b64url(sig)
}

/** Manda un avviso a tutti i dispositivi. keys: chiavi per ambiente (development = build col cavo, production = TestFlight/App Store, both).
 *  Restituisce i token da togliere (app disinstallata) e gli errori */
export async function push(keys, devices, { title, body, link, item }) {
  const list = Array.isArray(keys) ? keys : [{ ...keys, env: 'both' }]
  const auths = {}
  const gone = [], errors = [], log = []
  for (const d of devices) {
    const cfg = list.find((k) => k.env === d.env) ?? list.find((k) => k.env === 'both')
    if (!cfg) { errors.push(`no Apple key for ${d.env === 'development' ? 'Sandbox' : 'Production'}`); continue }
    const auth = (auths[cfg.keyId] ??= 'bearer ' + (await jwt(cfg)))
    const r = await fetch(`${HOST[d.env] ?? HOST.production}/3/device/${d.token}`, {
      method: 'POST',
      headers: { authorization: auth, 'apns-topic': d.topic, 'apns-push-type': 'alert', 'apns-priority': '10', 'content-type': 'application/json' },
      body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, ...(item ? { item } : link ? { link } : {}) }),
    })
    log.push(`${d.platform}/${d.env}: ${r.status}${r.headers.get('apns-id') ? ' ' + r.headers.get('apns-id').slice(0, 8) : ''}`)
    if (r.ok) continue
    const reason = (await r.json().catch(() => ({}))).reason ?? 'HTTP ' + r.status
    if (r.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered') gone.push(d.token)
    else errors.push(reason)
  }
  return { gone, errors, log }
}
