import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { contactLink } from './events'

/**
 * Studios' daily classes (yoga, Pilates, breathwork, movement), gathered from each studio's own published schedule
 * into `studio_classes` (team-managed; everyone can read). Either a weekly slot (weekday 0 = Mon … 6 = Sun) or one
 * dated class. The Calendar shows them only when someone picks a type, under each day, so the default view stays curated.
 * The website (dreamxanadu.com/rituals) reads the same table.
 */
export type StudioClass = {
  id: string; studio: string; title: string; weekday: number | null; class_date: string | null
  start_time: string; end_time: string; teacher: string; room: string; price_note: string
  venue: string; town: string; contact: string; link: string; tags: string[]; notes: string; checked_on: string
}
export type ClassOn = StudioClass & { date: string }

const COLS = 'id,studio,title,weekday,class_date,start_time,end_time,teacher,room,price_note,venue,town,contact,link,tags,notes,checked_on'

export function useStudioClasses() {
  const [classes, setClasses] = useState<StudioClass[]>([])
  useEffect(() => {
    let live = true
    supabase.from('studio_classes').select(COLS).eq('active', true).limit(1000)
      .then(({ data }) => { if (live) setClasses((data as StudioClass[]) ?? []) })
    return () => { live = false }
  }, [])
  return classes
}

const at = (s: string) => new Date(s + 'T12:00:00')
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const minutes = (t = '') => {
  const m = t.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/)
  if (!m) return 24 * 60
  let h = Number(m[1]) % 12; if (m[3] === 'pm') h += 12
  return h * 60 + Number(m[2] ?? 0)
}

/** The classes on each date from a to b (at most 14 days). A studio's dated classes replace its weekly slots that day. */
export function classesBetween(classes: StudioClass[], a: string, b: string): ClassOn[] {
  const out: ClassOn[] = []
  const d = at(a)
  for (let i = 0; i < 14 && iso(d) <= b; i++, d.setDate(d.getDate() + 1)) {
    const day = iso(d), wd = (d.getDay() + 6) % 7
    const dated = new Set(classes.filter((c) => c.class_date === day).map((c) => c.studio))
    for (const c of classes) {
      if (c.class_date === day || (c.class_date == null && c.weekday === wd && !dated.has(c.studio))) out.push({ ...c, date: day })
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || minutes(x.start_time) - minutes(y.start_time))
}

/** One class: time, class, studio and teacher; tap for price, place, contact and the studio's own schedule. */
export function StudioClassRow({ c }: { c: ClassOn }) {
  const [open, setOpen] = useState(false)
  const contact = contactLink(c.contact)
  const email = /@/.test(c.contact)
  const checked = at(c.checked_on).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-baseline gap-3 py-2.5 text-left">
        <span className="w-[72px] flex-none text-[12px] text-gold-soft">{c.start_time}</span>
        <span className="flex min-w-0 flex-col">
          <span className="font-display text-[17px] leading-tight text-ink">{c.title}</span>
          <span className="truncate text-[12px] text-subtle">{[c.studio, c.studio === 'Bodhi Tree' ? c.room : '', c.teacher].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 pb-3 pl-[84px] text-[13px] leading-normal text-muted">
          {c.end_time && <p className="m-0"><b className="font-semibold text-text">Time</b> {c.start_time}–{c.end_time}</p>}
          <p className="m-0"><b className="font-semibold text-text">Price</b> {c.price_note || 'Ask the studio'}</p>
          <p className="m-0"><b className="font-semibold text-text">Where</b> {[c.venue, c.town].filter(Boolean).join(', ')}</p>
          {c.notes && <p className="m-0">{c.notes}</p>}
          <p className="m-0 flex flex-wrap gap-x-4 gap-y-1">
            {contact && <a href={contact} target="_blank" rel="noreferrer" className="text-gold-soft underline underline-offset-2">{email ? 'Email the studio' : 'WhatsApp the studio'}</a>}
            {c.link && <a href={c.link} target="_blank" rel="noreferrer" className="text-gold-soft underline underline-offset-2">The studio’s schedule</a>}
          </p>
          <p className="m-0 text-[11px] text-subtle">{`From ${c.studio}’s own schedule, checked ${checked}. Times can change: check with the studio.`}</p>
        </div>
      )}
    </li>
  )
}
