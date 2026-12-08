import { useEffect, useMemo, useState } from 'react'
import { Chip, Eyebrow, H1, Page, Screen, SeekerTabs } from '../../components/ui'
import { IconSearch } from '../../components/icons'
import { GuestBar } from '../../components/Guest'
import { useAuth } from '../../auth'
import { supabase } from '../../lib/supabase'
import { Link } from 'react-router-dom'
import { CONTACT_EMAIL } from '../../data'

/**
 * Looking for something else? What the Nosara community recommends when someone asks in the WhatsApp groups.
 * Same table as the website (public.community_recommendations); only 'live' rows are readable.
 */
type Rec = {
  id: string; ask: string; category: string; name: string; about: string; area: string
  website: string; instagram: string; google_place_id: string; mentions: number; has_contact: boolean
}
const ORDER = ['Health & healing', 'Bodywork & beauty', 'Movement & practice', 'Kids & family', 'Pets', 'Home & repairs', 'Cars & getting around', 'Food & shops', 'Stays & spaces']

/** Phone numbers and emails stay with the Xanadu team (they came from the community groups); members ask us for them. */
const askText = (r: Rec) => `Hi Xanadu, could you share the contact for ${r.name} (${r.ask})? Thank you!`
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return 'Website' } }

function RecRow({ r, signedIn }: { r: Rec; signedIn: boolean }) {
  const link = 'text-[13px] text-iri-teal underline decoration-iri-teal/40 underline-offset-[3px]'
  return (
    <li className="flex flex-col gap-1 border-t border-line pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <b className="text-[15px] font-semibold text-ink">{r.name}</b>
        {r.mentions > 1 && <span className="flex-none text-[11.5px] text-gold-pale">Recommended {r.mentions}×</span>}
      </div>
      {r.about && <p className="m-0 text-[14px] leading-relaxed text-muted">{r.about}</p>}
      {r.area && <span className="text-[12.5px] text-faint">{r.area}</span>}
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
        {r.website && <a href={r.website} target="_blank" rel="noopener" className={link}>{host(r.website)}</a>}
        {r.instagram && <a href={`https://instagram.com/${r.instagram}`} target="_blank" rel="noopener" className={link}>@{r.instagram}</a>}
        {r.google_place_id && <a href={`https://www.google.com/maps/place/?q=place_id:${r.google_place_id}`} target="_blank" rel="noopener" className={link}>Google reviews</a>}
        {r.has_contact && (signedIn
          ? <Link to={`/messages/team?draft=${encodeURIComponent(askText(r))}`} className={link}>Ask us for their number</Link>
          : <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Contact for ${r.name}`)}&body=${encodeURIComponent(askText(r))}`} className={link}>Ask us for their number</a>)}
      </div>
    </li>
  )
}

export default function Local() {
  const { session } = useAuth()
  const [rows, setRows] = useState<Rec[] | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())

  useEffect(() => {
    let live = true
    supabase.from('community_recommendations')
      .select('id, ask, category, name, about, area, website, instagram, google_place_id, mentions, has_contact')
      .eq('status', 'live')
      .then(({ data }) => { if (live) setRows((data as Rec[]) ?? []) })
    return () => { live = false }
  }, [])

  const asks = useMemo(() => {
    const s = q.trim().toLowerCase()
    const by = new Map<string, { ask: string; category: string; recs: Rec[] }>()
    for (const r of rows ?? []) {
      if (cat && r.category !== cat) continue
      if (s && ![r.ask, r.name, r.about, r.area, r.category].join(' ').toLowerCase().includes(s)) continue
      if (!by.has(r.ask)) by.set(r.ask, { ask: r.ask, category: r.category, recs: [] })
      by.get(r.ask)!.recs.push(r)
    }
    const list = [...by.values()]
    list.forEach((a) => a.recs.sort((x, y) => y.mentions - x.mentions || x.name.localeCompare(y.name)))
    const weight = (a: { recs: Rec[] }) => a.recs.reduce((n, r) => n + r.mentions, 0)
    return list.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || weight(b) - weight(a))
  }, [rows, q, cat])
  const cats = useMemo(() => ORDER.filter((c) => (rows ?? []).some((r) => r.category === c)), [rows])
  const searching = !!q.trim()
  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n })

  return (
    <Screen footer={session ? <SeekerTabs /> : <GuestBar />}>
      <Page className="gap-4">
        <div className="flex flex-col gap-2">
          <Eyebrow>Asked and answered in Nosara</Eyebrow>
          <H1>Looking for something else?</H1>
          <p className="m-0 text-[14.5px] leading-relaxed text-muted">When someone in town asks for an IV drip, a chiropractor or an honest mechanic, the community answers. Here’s who they keep recommending.</p>
        </div>

        <label className="flex min-h-12 items-center gap-2.5 rounded-full border border-gold/40 bg-surface-2 px-4 text-gold-soft focus-within:border-iri-violet">
          <IconSearch />
          <span className="sr-only">Search what the community recommends</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="IV drip, chiropractor, vet…" enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-faint" />
        </label>

        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          <Chip on={!cat} solid onClick={() => setCat('')}>All</Chip>
          {cats.map((c) => <Chip key={c} on={cat === c} solid onClick={() => setCat(cat === c ? '' : c)}>{c}</Chip>)}
        </div>

        {searching && rows && <p className="m-0 text-[13px] text-gold-pale">{asks.reduce((n, a) => n + a.recs.length, 0)} for “{q.trim()}”</p>}
        {!rows && <p className="m-0 text-sm text-faint">Loading what the community recommends…</p>}
        {rows && !asks.length && <p className="m-0 text-sm text-muted">Nothing yet for that. Ask the community, and we’ll add what they say.</p>}

        <div className="flex flex-col gap-2.5">
          {asks.map((a) => {
            const shown = searching || open.has(a.ask)
            return (
              <article key={a.ask} className={`overflow-hidden rounded-[18px] bg-plum/70 ${shown ? 'ring-iri' : ''}`}>
                <button type="button" aria-expanded={shown} onClick={() => toggle(a.ask)} className="flex w-full flex-col gap-1 px-4 py-3.5 text-left">
                  <span className="text-[10.5px] tracking-[0.2em] text-gold-soft uppercase">{a.category}</span>
                  <span className="font-display text-[20px] leading-tight text-ink">{a.ask}</span>
                  <span className="text-[13px] text-subtle">{a.recs.length === 1 ? a.recs[0].name : `${a.recs.length} recommendations`} <span className="text-iri-teal">{shown ? '−' : '+'}</span></span>
                </button>
                {shown && <ul className="m-0 flex list-none flex-col gap-3 px-4 pb-4">{a.recs.map((r) => <RecRow key={r.id} r={r} signedIn={!!session} />)}</ul>}
              </article>
            )
          })}
        </div>
        <p className="m-0 text-center text-[12.5px] text-faint">From the Nosara community WhatsApp groups.</p>
      </Page>
    </Screen>
  )
}
