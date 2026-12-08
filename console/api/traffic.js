// Website traffic for the console's Traffic page, read from Vercel Web Analytics for dreamxanadu.com.
// The Vercel token stays here on the server (env VERCEL_ANALYTICS_TOKEN, set in the xanadu-console project);
// the browser never sees it. Only a verified team member (is_team(): on the team list AND signed in with
// two-step verification) gets an answer, checked with their own Supabase session on every call.
const SUPABASE = 'https://gutqzqxybcnnpwfbkjsq.supabase.co'
const KEY = 'sb_publishable_7jInxBTTLrcqSP_OgCZApA_NlZG8Mpg'
const SITE_PROJECT = 'prj_dmgQbk7Q7r89vL5BJbwjhcr1Id4Z' // Vercel project "xanadu" (dreamxanadu.com)
const TEAM = 'team_8rUiQ1OxqkdddQkoP4ydd3fi'
const API = 'https://api.vercel.com/v1/query/web-analytics/visits'

async function isTeam(jwt) {
  if (!jwt) return false
  const r = await fetch(`${SUPABASE}/rest/v1/rpc/is_team`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  return r.ok && (await r.json()) === true
}

// Vercel's docs name the breakdown both "by" and "groupBy"; try "by" first and fall back once on a 400.
async function vercel(path, params, token, byName = 'by') {
  const q = new URLSearchParams({ projectId: SITE_PROJECT, teamId: TEAM })
  for (const [k, v] of Object.entries(params)) {
    const key = k === 'by' ? byName : k
    if (Array.isArray(v)) v.forEach((x) => q.append(key, x))
    else if (v !== undefined) q.set(key, String(v))
  }
  const r = await fetch(`${API}/${path}?${q}`, { headers: { Authorization: `Bearer ${token}` } })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 400 && params.by && byName === 'by') return vercel(path, params, token, 'groupBy')
    console.error('traffic: Vercel', path, r.status, JSON.stringify(body?.error || body).slice(0, 400))
    const err = new Error(body?.error?.message || `Vercel said ${r.status}`)
    err.code = body?.error?.code || String(r.status)
    throw err
  }
  return body.data
}

// Vercel's rows carry the dimension (day, requestPath…) plus the numbers; take whichever number fields it sends.
const num = (row, ...keys) => { for (const k of keys) if (row && row[k] != null) return Number(row[k]) || 0; return 0 }
const views = (r) => num(r, 'pageviews', 'pageViews', 'total', 'count', 'visits')
const people = (r) => num(r, 'visitors', 'devices', 'uniqueVisitors', 'unique')

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  try {
    if (!(await isTeam(jwt))) { res.status(401).json({ error: 'not_team' }); return }
  } catch { res.status(502).json({ error: 'auth_unreachable' }); return }

  const token = process.env.VERCEL_ANALYTICS_TOKEN
  if (!token) { res.status(503).json({ error: 'no_token' }); return }

  const days = Math.min(90, Math.max(1, parseInt(String(req.query.days || '30'), 10) || 30))
  const until = new Date()
  const since = new Date(until.getTime() - days * 86400000)
  const range = { since: since.toISOString(), until: until.toISOString() }
  const top = (by, limit = 8) => vercel('aggregate', { ...range, by, limit }).then((rows) =>
    (rows || []).map((r) => ({ key: r[by] ?? r.key ?? '', views: views(r), visitors: people(r) })))

  try {
    const [total, daily, pages, sources, countries, devices] = await Promise.all([
      vercel('count', range),
      vercel('aggregate', { ...range, by: 'day', limit: 100 }),
      top('requestPath'),
      top('referrerHostname'),
      top('country'),
      top('deviceType', 4),
    ])
    res.status(200).json({
      days,
      since: range.since,
      total: { views: views(total), visitors: people(total) },
      daily: (daily || []).map((r) => ({ day: String(r.day ?? r.timestamp ?? '').slice(0, 10), views: views(r), visitors: people(r) })),
      pages, sources, countries, devices,
    })
  } catch (e) {
    res.status(e.code === 'web_analytics_not_enabled' ? 409 : 502).json({ error: e.code || 'vercel_error', message: e.message })
  }
}
