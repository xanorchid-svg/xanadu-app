import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Card, EmptyState, PageTitle, Spinner } from '../ui'

type Row = { key: string; views: number; visitors: number }
type Day = { day: string; views: number; visitors: number }
type Traffic = {
  days: number; since: string
  total: { views: number; visitors: number }
  daily: Day[]; pages: Row[]; sources: Row[]; countries: Row[]; devices: Row[]
}

const RANGES = [7, 30, 90] as const
const BAR = '#7F8CDB'

/** Friendly names for the website's paths */
const PAGE: Record<string, string> = { '/': 'Home', '/gatherings': 'Gatherings', '/share': 'List your gathering', '/rituals': 'Gatherings (old link)' }
const pageName = (p: string) => PAGE[p] ?? (p.startsWith('/event/') ? `Event · ${p.slice(7, 15)}…` : p || '(unknown)')
const sourceName = (s: string) => {
  if (!s) return 'Direct or WhatsApp'
  const h = s.replace(/^www\./, '').replace(/^l\.|^lm\.|^m\./, '')
  if (h.includes('instagram')) return 'Instagram'
  if (h.includes('facebook')) return 'Facebook'
  if (h.includes('google')) return 'Google'
  if (h.includes('whatsapp')) return 'WhatsApp'
  if (h.includes('dreamxanadu.com')) return 'Xanadu (app or site)'
  return h
}
const countryName = (c: string) => {
  try { return c ? new Intl.DisplayNames(undefined, { type: 'region' }).of(c.toUpperCase()) ?? c : 'Unknown' } catch { return c || 'Unknown' }
}
const deviceName = (d: string) => ({ mobile: 'Phone', desktop: 'Laptop / desktop', tablet: 'Tablet' } as Record<string, string>)[d?.toLowerCase()] ?? (d || 'Other')

/** Same-name rows (e.g. l.instagram.com and instagram.com) are added together */
function merge(rows: Row[], name: (k: string) => string) {
  const m = new Map<string, Row>()
  for (const r of rows) {
    const k = name(r.key)
    const o = m.get(k)
    m.set(k, o ? { key: k, views: o.views + r.views, visitors: o.visitors + r.visitors } : { ...r, key: k })
  }
  return [...m.values()].sort((a, b) => b.views - a.views)
}

export default function Traffic() {
  const [days, setDays] = useState<number>(30)
  const [data, setData] = useState<Traffic | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setData(null); setProblem(null)
    ;(async () => {
      const { data: s } = await supabase.auth.getSession()
      const r = await fetch(`/api/traffic?days=${days}`, { headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` } })
      const body = await r.json().catch(() => ({}))
      if (!live) return
      if (r.ok) setData(body as Traffic)
      else setProblem(body?.error ?? 'error')
    })().catch(() => live && setProblem('network'))
    return () => { live = false }
  }, [days])

  return (
    <div className="xa-page">
      <PageTitle eyebrow="dreamxanadu.com" title="Traffic">
        <div className="flex gap-1 rounded-full bg-surface/60 p-1 ring-1 ring-line" role="group" aria-label="Time range">
          {RANGES.map((d) => (
            <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
              className={`h-8 rounded-full px-3.5 text-[13px] font-semibold ${days === d ? 'ring-iri bg-surface text-ink' : 'text-subtle hover:text-text'}`}>
              {d} days
            </button>
          ))}
        </div>
      </PageTitle>

      {problem && <Problem code={problem} />}
      {!data && !problem && <div className="grid place-items-center py-20"><Spinner /></div>}

      {data && (data.total.views === 0 ? (
        <EmptyState title="No visits counted yet" body="Analytics is on. Visits show up here a few minutes after people open dreamxanadu.com." />
      ) : (
        <>
          <Card className="mb-3 grid grid-cols-2 divide-x divide-line">
            <Big n={data.total.visitors} label="Visitors" sub="different people (counted per device, per day)" />
            <Big n={data.total.views} label="Page views" sub={`${(data.total.views / Math.max(1, data.total.visitors)).toFixed(1)} pages per visitor`} />
          </Card>
          <Card className="mb-3 p-5">
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[.16em] text-faint">Visitors per day</h2>
            <DayChart days={fill(data.daily, data.days)} />
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            <List title="Top pages" rows={merge(data.pages, pageName)} />
            <List title="Where they came from" rows={merge(data.sources, sourceName)} />
            <List title="Countries" rows={merge(data.countries, countryName)} />
            <List title="Devices" rows={merge(data.devices, deviceName)} />
          </div>
          <p className="mt-4 text-[12px] leading-relaxed text-faint">From Vercel Web Analytics. No cookies, and no one is identified. Visitors who block trackers aren’t counted, so real numbers run a little higher. Links opened from WhatsApp usually show as direct.</p>
        </>
      ))}
    </div>
  )
}

function Problem({ code }: { code: string }) {
  const msg: Record<string, [string, string]> = {
    web_analytics_not_enabled: ['Analytics is off', 'Turn it on in Vercel: open the xanadu project → Analytics → Enable. Counting starts from then.'],
    no_token: ['One step left', 'Add a Vercel access token as VERCEL_ANALYTICS_TOKEN in the xanadu-console project’s Environment Variables, then redeploy.'],
    not_team: ['Not signed in', 'Sign in again with two-step verification to see traffic.'],
  }
  const [t, b] = msg[code] ?? ['Couldn’t load traffic', 'Vercel didn’t answer. Refresh in a minute to try again.']
  return <EmptyState title={t} body={b} />
}

function Big({ n, label, sub }: { n: number; label: string; sub: string }) {
  return (
    <div className="p-5">
      <p className="font-display text-[44px] leading-none text-ink">{n.toLocaleString()}</p>
      <p className="mt-2 text-[13px] font-semibold text-subtle">{label}</p>
      <p className="mt-1 text-[11.5px] text-faint">{sub}</p>
    </div>
  )
}

/** Every day in the range, with zero for days nobody came */
function fill(rows: Day[], days: number): Day[] {
  const by = new Map(rows.map((r) => [r.day, r]))
  const out: Day[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
    out.push(by.get(d) ?? { day: d, views: 0, visitors: 0 })
  }
  return out
}

function DayChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...days.map((d) => d.visitors))
  const W = 600, H = 150, pad = days.length > 40 ? 0.5 : 2
  const bw = W / days.length
  const label = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const h = hover !== null ? days[hover] : null
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label="Visitors per day" onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" strokeWidth="1" />
        {days.map((d, i) => {
          const bh = d.visitors ? Math.max(3, (d.visitors / max) * (H - 8)) : 0
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${label(d.day)}: ${d.visitors} visitors, ${d.views} views`}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              {bh > 0
                ? <rect x={i * bw + pad} y={H - bh} width={Math.max(1.5, bw - pad * 2)} height={bh} rx={Math.min(3, bw / 4)} fill={BAR} opacity={hover === null || hover === i ? 1 : 0.45} />
                : <rect x={i * bw + pad} y={H - 2} width={Math.max(1.5, bw - pad * 2)} height="2" fill="var(--color-line-2)" />}
            </g>
          )
        })}
        <text x="0" y={H + 15} fill="var(--color-faint)" fontSize="11">{label(days[0].day)}</text>
        <text x={W} y={H + 15} fill="var(--color-faint)" fontSize="11" textAnchor="end">Today</text>
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-xl bg-navy-deep/95 px-3 py-2 text-[12px] shadow-xl ring-1 ring-line-2"
          style={{ left: `clamp(0px, calc(${((hover! + 0.5) / days.length) * 100}% - 70px), calc(100% - 140px))`, width: 140 }}>
          <p className="font-semibold text-ink">{label(h.day)}</p>
          <p className="text-subtle">{h.visitors} visitors</p>
          <p className="text-subtle">{h.views} page views</p>
        </div>
      )}
    </div>
  )
}

function List({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.views))
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[.16em] text-faint">{title}</h2>
      {rows.length === 0 ? <p className="text-[13.5px] text-subtle">Nothing yet.</p> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="mb-1 flex justify-between gap-3 text-[13px]"><span className="truncate text-text">{r.key}</span><span className="shrink-0 font-semibold text-ink">{r.views.toLocaleString()}</span></div>
              <div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full" style={{ width: `${(r.views / max) * 100}%`, background: BAR }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
