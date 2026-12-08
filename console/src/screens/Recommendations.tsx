import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTeamQuery } from '../lib/data'
import { Search, Tabs, useToast } from '../parts'
import { Card, EmptyState, PageTitle, Spinner } from '../ui'

type Rec = {
  id: string; ask: string; category: string; specialty: string | null; name: string; about: string | null; area: string | null
  phone: string | null; email: string | null; website: string | null; instagram: string | null; google_place_id: string | null
  mentions: number; caution: string | null; source: string | null; asked_on: string | null; status: 'live' | 'review' | 'hidden'
}
type Tab = 'live' | 'review' | 'hidden'
const TABS = [{ key: 'live', label: 'On the site' }, { key: 'review', label: 'To review' }, { key: 'hidden', label: 'Hidden' }] as const

/** Costa Rican landlines (2…) are calls; mobiles and foreign numbers are WhatsApp. */
function waLink(phone: string) {
  const d = phone.replace(/\D/g, '')
  const n = d.length === 8 ? `506${d}` : d
  return n.startsWith('5062') ? `tel:+${n}` : `https://wa.me/${n}`
}

/**
 * The full "Looking for something else?" directory, phone numbers and emails included.
 * The public website and app show names, websites, Instagram and Google reviews only, with "Ask us for their number";
 * when someone asks (Inbox or networkxanadu@gmail.com), share the number from here.
 */
export default function Recommendations() {
  const list = useTeamQuery<Rec[]>('team_list_recommendations')
  const [tab, setTab] = useState<Tab>('live')
  const [q, setQ] = useState('')
  const toast = useToast()

  const counts = useMemo(() => {
    const c: Partial<Record<Tab, number>> = {}
    for (const r of list.data ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [list.data])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (list.data ?? []).filter((r) => r.status === tab
      && (!s || [r.name, r.ask, r.category, r.about, r.area, r.phone, r.email].some((v) => v?.toLowerCase().includes(s))))
  }, [list.data, tab, q])

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast.show('Copied') } catch { toast.show('Copy did not work in this browser') }
  }

  async function setStatus(r: Rec, status: Tab) {
    const { error } = await supabase.rpc('team_set_recommendation_status', { p_id: r.id, p_status: status })
    if (error) { toast.show("Couldn't change that. Try again."); return }
    list.setData((list.data ?? []).map((x) => (x.id === r.id ? { ...x, status } : x)))
    toast.show(status === 'live' ? 'Now on the site' : status === 'review' ? 'Moved to review' : 'Hidden')
  }

  const link = 'text-iri-teal underline decoration-iri-teal/40 underline-offset-[3px]'

  return (
    <div className="xa-page">
      <PageTitle eyebrow="Looking for something else?" title="Local directory">
        <Search value={q} onChange={setQ} placeholder="Search name, what was asked, phone" />
      </PageTitle>

      <p className="mb-4 max-w-2xl text-[13.5px] leading-relaxed text-subtle">
        Everything the community recommended, with contact details. The public site never shows phone numbers or emails: visitors see
        <b className="text-text"> Ask us for their number</b>, which writes to the Xanadu inbox or networkxanadu@gmail.com. Share the number from here.
      </p>

      <div className="mb-4"><Tabs tabs={TABS} value={tab} onChange={setTab} counts={counts} /></div>

      {list.error && <p className="text-[14px] text-rose">{list.error}</p>}
      {!list.data && !list.error && <div className="grid place-items-center py-16"><Spinner /></div>}
      {list.data && shown.length === 0 && <EmptyState title={q ? 'Nothing matches' : 'Nothing here'} body="Recommendations from the WhatsApp scans land here." />}

      {list.data && shown.length > 0 && (
        <Card>
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <li key={r.id} className="px-4 py-3.5 text-[13.5px] sm:px-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-semibold text-text">{r.name}</span>
                  <span className="text-faint">{r.ask}{r.specialty ? ` · ${r.specialty}` : ''} · {r.category}</span>
                  {r.mentions > 1 && <span className="text-[12px] text-gold-pale">Recommended {r.mentions}×</span>}
                  <select value={r.status} onChange={(e) => setStatus(r, e.target.value as Tab)} aria-label={`Status of ${r.name}`}
                    className="ml-auto h-8 rounded-full border border-line bg-surface px-3 text-[12.5px] text-text">
                    <option value="live">On the site</option>
                    <option value="review">To review</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </div>
                {r.about && <p className="mt-1 text-[13px] text-text/85">{r.about}</p>}
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  {r.phone && <>
                    <span className="font-medium text-text">{r.phone}</span>
                    <button type="button" className={link} onClick={() => copy(r.phone!)}>Copy</button>
                    <a href={waLink(r.phone)} target="_blank" rel="noopener" className={link}>{waLink(r.phone).startsWith('tel:') ? 'Call' : 'WhatsApp'}</a>
                  </>}
                  {r.email && <><span className="text-text">{r.email}</span><button type="button" className={link} onClick={() => copy(r.email!)}>Copy</button></>}
                  {r.website && <a href={r.website} target="_blank" rel="noopener" className={link}>Website</a>}
                  {r.instagram && <a href={`https://instagram.com/${r.instagram}`} target="_blank" rel="noopener" className={link}>@{r.instagram}</a>}
                  {!r.phone && !r.email && !r.website && !r.instagram && <span className="text-faint">No contact saved</span>}
                </div>
                {(r.area || r.source || r.asked_on) && <p className="mt-1 text-[11.5px] text-faint">{[r.area, r.source, r.asked_on].filter(Boolean).join(' · ')}</p>}
                {r.caution && <p className="mt-1 text-[12px] text-rose/90">Note: {r.caution}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {toast.node}
    </div>
  )
}
