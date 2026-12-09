import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import SessionsSoon from '../../components/SessionsSoon'
import { useSessionsOpen } from '../../sessions'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { Chip, EmptyState, H1, Page, Screen, SeekerTabs, Segmented } from '../../components/ui'
import { IconBack, IconCalendar, IconNext } from '../../components/icons'
import ExperienceCard from '../../components/ExperienceCard'
import CommunityEventCard from '../../components/CommunityEventCard'
import FoundingInvite from '../../components/FoundingInvite'
import { GuestBar, GuestInvite, MembersLink } from '../../components/Guest'
import { useAuth } from '../../auth'
import { CATEGORIES, DAY_PARTS, KIDS_TYPE, SCHOOLS, classesBetween, contactLink, crNow, overToday, kidsOnly, inCategory, partOfDay, safeLink, typesLabel, useCommunityEvents, useStudioClasses, type ClassSlot, type CommunityEvent } from '../../events'
import TypePicker from '../../components/TypePicker'
import { specialBetween, specialOn, type SpecialDay } from '../../specialDays'
import { useListings, type Listing } from '../../store'
import type { Pin } from '../../components/EventMap'
import { fmtMiles, locate, miles, NOSARA_CENTER, ORIGINS, spotOf, useMyLocation, type Origin, type Spot } from '../../places'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const at = (s: string) => new Date(s + 'T12:00:00')
const add = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const shift = (s: string, n: number) => iso(add(at(s), n))
function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  return add(x, -((x.getDay() + 6) % 7)) // weeks start on Monday
}
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => at(s).toLocaleDateString('en-US', o)
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** "6:30 pm" → minutes after midnight (unknown times sort last). */
const minutes = (t = '') => {
  const m = t.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/)
  if (!m) return 24 * 60
  let h = Number(m[1]) % 12; if (m[3] === 'pm') h += 12
  return h * 60 + Number(m[2] ?? 0)
}

/** Reviewed experiences and community events share the calendar. */
type Item = Listing | CommunityEvent
const isCommunity = (e: Item): e is CommunityEvent => 'submitted_by' in e && 'tags' in e
/** The venue to name a pin by: its own name when we know the spot, otherwise the area. */
const placeName = (e: Item, s: Spot) => (s.exact ? (isCommunity(e) ? e.venue : e.space?.name || e.venue_name) : '') || s.label
const timeOf = (e: Item) => (isCommunity(e) ? e.start_time : '')
/** Overlaps these dates? */
const overlaps = (e: Item, a: string, b: string) => !!e.start_date && e.start_date <= b && (e.end_date || e.start_date) >= a

/** Moons and the sky in violet, holidays in gold, celebrations in teal. */
const tagCls = (x: SpecialDay) => x.kind === 'moon' || x.kind === 'sky' ? 'border-iri-violet/40 bg-iri-violet/10 text-ink'
  : x.kind === 'holiday' ? 'border-gold/40 bg-gold/10 text-gold-pale' : 'border-iri-teal/40 bg-iri-teal/10 text-ink'

type Quick = '' | 'Coming up' | 'Today' | 'Tomorrow' | 'This weekend' | 'This week' | 'Next 2 weeks' | 'This month'
const QUICK: Quick[] = ['Coming up', 'Today', 'Tomorrow', 'This weekend', 'This week', 'Next 2 weeks', 'This month']
type Mode = 'One day' | 'Date range'
/** How far: any distance, or within this many miles. */
const EventMap = lazy(() => import('../../components/EventMap'))
const RADII = [1, 3, 5, 10, 25] as const
const spotKey = (s: Spot) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`
/** Yoga and Pilates sit at the front of "I'm looking for": one tap shows the studios' classes for the chosen dates. */
const QUICK_TYPES = [{ label: 'Yoga', type: 'Yoga' }, { label: 'Pilates', type: 'Pilates & mobility' }]
const STUDIO_TAGGED = new Set(QUICK_TYPES.map((q) => q.type))
/** Places that hold classes without a fixed timetable: a pin and how to book, shown once one of their types is picked. */
const BY_REQUEST = [
  { name: 'Esh Hotel', venue: 'Esh Hotel & Spa', town: 'Playa Guiones', types: ['Yoga', 'Pilates & mobility', 'Breathwork', 'Martial arts'], contact: '+506 8722 5999', label: 'yoga, Pilates & more', link: 'https://eshhotel.com/wellness.html',
    note: 'Adults-only hotel with daily yoga, Pilates, breathwork, weight training and Brazilian Jiu Jitsu, plus Vitalis Spa (massage, sauna, cold plunge). No public timetable: classes are mainly for guests, so message them to ask about joining as a visitor.' },
  { name: 'Black Cat Pelada', venue: 'Black Cat Studio, Tribu Plaza', town: 'Playa Pelada', types: ['Pilates & mobility'], contact: 'info@bcspilates.com', label: 'reformer Pilates', link: 'https://www.bcspilates.com/pelada-book',
    note: 'Reformer Pilates, 6 per class: Strength (3 levels), Jump and Deep Stretch. Open Mon–Fri 7:30 am–5:30 pm, Sat 8:30–11:30 am, Sun 8:30–10:30 am. Drop-in $50 visitors, $40 locals, $30 Ticos (+13% IVA).' },
  { name: 'Black Cat Guiones', venue: 'Black Cat Studio Guiones', town: 'Playa Guiones', types: ['Pilates & mobility'], contact: 'info@bcspilates.com', label: 'reformer Pilates', link: 'https://www.bcspilates.com/guiones',
    note: 'Reformer Pilates, 5 per class: Strength levels 1 and 2. Drop-in $50 visitors, $30 Ticos (+13% IVA). New clients start in Level 1.' },
  { name: 'Olas Verdes', venue: 'Olas Verdes Hotel', town: 'Playa Guiones', types: ['Yoga'], contact: '+506 8460 1111', label: 'yoga by reservation', link: 'https://www.olasverdeshotel.com/experience/',
    note: 'Daily yoga on their deck by reservation. Message them at least 24 hours ahead (2 people minimum, 1 hour).' },
]
const classSpot = (c: ClassSlot) => locate(c.venue ?? '', c.town ?? '')

/**
 * What's on, as a list by day. Opens on today and the next three days.
 * "When" chips answer the common questions in one tap; "Pick dates" opens a month to choose
 * one day or a date range, chosen up front so two taps never turn into a range by surprise.
 * "I'm looking for" takes several types at once: an event shows if it fits any of them.
 */
export default function Calendar() {
  // Nosara's clock, refreshed every minute so finished classes and gatherings drop off today's list
  const [clock, setClock] = useState(() => crNow())
  useEffect(() => { const id = setInterval(() => setClock(crNow()), 60000); return () => clearInterval(id) }, [])
  const today = clock.date
  const [params] = useSearchParams()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(() => shift(today, 3))
  const [quick, setQuick] = useState<Quick>('Coming up')
  const [cats, setCats] = useState<string[]>(() => (params.get('type') ?? '').split(',').filter((t) => CATEGORIES.some((c) => c.label === t)))
  const [times, setTimes] = useState<string[]>([])
  const [studio, setStudio] = useState<string | null>(null)
  const [place, setPlace] = useState('Everywhere')
  const [picking, setPicking] = useState(false)
  const [radius, setRadius] = useState<number | null>(null)
  const [fromKey, setFromKey] = useState('guiones')
  const [view, setView] = useState<'List' | 'Map'>(() => (params.get('view') === 'map' ? 'Map' : 'List'))
  const [pin, setPin] = useState<string | null>(null)
  const [big, setBig] = useState(false)
  useEffect(() => { // full-screen map: hold the page still, Esc closes
    if (!big) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setBig(false) }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', key) }
  }, [big])
  const loc = useMyLocation()
  const { listings, loading } = useListings()
  const { events } = useCommunityEvents({ kids: true })
  const { session } = useAuth()
  const guest = !session
  const sessionsOpen = useSessionsOpen()
  // the studios' weekly timetables join in once a type is picked (Yoga, Pilates…), never in the everyday feed
  const studioClasses = useStudioClasses(cats.length > 0)

  const countries = Array.from(new Set(listings.map((e) => e.space?.country.trim()).filter(Boolean) as string[])).sort()
  const all: Item[] = [
    ...listings.filter((e) => e.start_date && (place === 'Everywhere' || e.space?.country === place)),
    // kids' programs show only once Kids & family is picked
    ...events.filter((e) => e.start_date && (!kidsOnly(e) || cats.includes(KIDS_TYPE))),
  ].sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? '') || minutes(timeOf(a)) - minutes(timeOf(b)))
  const typedAll = cats.length ? all.filter((e) => cats.some((c) => inCategory(e, c))) : all
  // a time of day keeps only what has a start time in that part of the day
  const typed = times.length ? typedAll.filter((e) => times.includes(partOfDay(timeOf(e)))) : typedAll
  // where each is held, and how far that is from the chosen spot
  const origin: Origin = (fromKey === 'me' && loc.me) || ORIGINS.find((o) => o.key === fromKey) || ORIGINS[0]
  const spots = useMemo(() => new Map(all.map((e) => [e.id, spotOf(e)] as const)), [all.map((e) => e.id).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const far = (e: Item) => { const s = spots.get(e.id); return s ? miles(origin, s) : null }
  const dated = radius ? typed.filter((e) => { const d = far(e); return d !== null && d <= radius }) : typed
  const unplaced = radius ? typed.filter((e) => !spots.get(e.id)).length : 0
  const nearMe = async () => { if (await loc.ask()) setFromKey('me') }
  // once we know where they are, measure from them (they can still pick a part of Nosara)
  // (unless they're far from Nosara, say planning from home: then keep measuring from Guiones)
  const away = loc.me ? miles(loc.me, NOSARA_CENTER) : 0
  useEffect(() => { if (loc.me && miles(loc.me, NOSARA_CENTER) <= 30) setFromKey('me') }, [loc.me])
  const fromLabel = origin.key === 'me' ? 'you' : origin.label
  const askCard = !loc.me && !loc.skipped && loc.supported && loc.state !== 'denied'
  const has = (label: string) => all.some((e) => inCategory(e, label)) || events.some((e) => kidsOnly(e) && inCategory(e, label))
    || STUDIO_TAGGED.has(label) || studioClasses.some((c) => (c.tags ?? []).includes(label))

  /** Quick periods: one tap for the common questions ("what's on this weekend?"). */
  const choose = (q: Quick) => {
    setQuick(q); setPicking(false)
    const t = at(today), dow = t.getDay() // 0 Sun … 6 Sat
    const set = (a: string, b: string) => { setFrom(a); setTo(b) }
    if (q === 'Coming up') return set(today, shift(today, 3))
    if (q === 'Today') return set(today, today)
    if (q === 'Tomorrow') { const d = shift(today, 1); return set(d, d) }
    if (q === 'This weekend') {
      const fri = dow === 0 ? add(t, -2) : dow === 6 ? add(t, -1) : add(t, 5 - dow)
      const a = iso(fri) < today ? today : iso(fri)
      return set(a, iso(add(fri, 2)))
    }
    if (q === 'This week') return set(today, iso(add(startOfWeek(t), 6)))
    if (q === 'Next 2 weeks') return set(today, shift(today, 13))
    if (q === 'This month') return set(today, iso(new Date(t.getFullYear(), t.getMonth() + 1, 0, 12)))
  }

  // finished earlier today (Costa Rica time): off the list. Several-day events stay until their last day.
  const doneToday = (e: Item) => isCommunity(e) && e.start_date === today && (e.end_date || e.start_date) === today && overToday(e, clock.min, 90)
  const on = dated.filter((e) => overlaps(e, from, to) && !doneToday(e))
  // studio classes on the chosen dates, at the chosen times, of the chosen types
  const classAll = cats.length
    ? classesBetween(studioClasses, from, to)
      .filter((c) => (c.tags ?? []).some((t) => cats.includes(t)))
      .filter((c) => !times.length || times.includes(partOfDay(c.start_time)))
      .filter((c) => { if (!radius) return true; const s = classSpot(c); return !!s && miles(origin, s) <= radius })
      .filter((c) => c.date !== today || !overToday(c, clock.min, 60))
    : []
  const studioCounts = [...classAll.reduce((m, c) => m.set(c.studio, (m.get(c.studio) ?? 0) + 1), new Map<string, number>())]
    .sort((x, y) => y[1] - x[1])
  const classesOn = studio ? classAll.filter((c) => c.studio === studio) : classAll
  const classDays = new Map<string, ClassSlot[]>()
  for (const c of classesOn) classDays.set(c.date, [...(classDays.get(c.date) ?? []), c])
  // after the chosen dates: what's next, so a quiet day never ends in a dead end
  const next = on.length < 4 ? dated.filter((e) => e.start_date! > to).slice(0, 5) : []
  const period = from === to
    ? from === today ? 'Today' : from === shift(today, 1) ? 'Tomorrow' : fmt(from, { weekday: 'long', month: 'long', day: 'numeric' })
    : `${fmt(from, { weekday: 'short', month: 'short', day: 'numeric' })} – ${fmt(to, { weekday: 'short', month: 'short', day: 'numeric' })}`

  // the list, by day: an event that began earlier shows under the first day of the chosen dates
  const byDay = new Map<string, Item[]>()
  for (const e of on) {
    const d = e.start_date! < from ? from : e.start_date!
    byDay.set(d, [...(byDay.get(d) ?? []), e])
  }
  const days = [...new Set([...byDay.keys(), ...classDays.keys()])].sort()
  const specials = specialBetween(from, to)
  const dayLabel = (d: string) => (d === today ? `Today · ${fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })}`
    : d === shift(today, 1) ? `Tomorrow · ${fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })}`
      : fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }))
  const bare = (e: Item) => (isCommunity(e) ? <CommunityEventCard key={e.id} e={e} /> : <ExperienceCard key={e.id} e={e} />)
  const card = (e: Item) => {
    const s = spots.get(e.id), d = far(e)
    if ((!radius && origin.key !== 'me') || !s || d === null) return bare(e)
    return (
      <div key={e.id} className="flex flex-col gap-1">
        <span className="pl-1 text-[12px] text-gold-soft">{`${fmtMiles(d)}${d >= 0.15 ? ` from ${fromLabel}` : ''} · ${s.label}`}</span>
        {bare(e)}
      </div>
    )
  }

  // the map: one pin per place, for what's on in the chosen dates
  const pins: Pin[] = []
  const atPin = new Map<string, Item[]>()
  for (const e of on) {
    const s = spots.get(e.id)
    if (!s) continue
    const k = spotKey(s)
    if (!atPin.has(k)) { atPin.set(k, []); pins.push({ key: k, spot: s, count: 0, title: '' }) }
    atPin.get(k)!.push(e)
  }
  const classPin = new Map<string, ClassSlot[]>()
  for (const c of classesOn) {
    const s = classSpot(c)
    if (!s) continue
    const k = spotKey(s)
    if (!atPin.has(k)) { atPin.set(k, []); pins.push({ key: k, spot: s, count: 0, title: '' }) }
    classPin.set(k, [...(classPin.get(k) ?? []), c])
  }
  const requestPin = new Map<string, (typeof BY_REQUEST)[number]>()
  for (const b of BY_REQUEST) {
    if (!b.types.some((t) => cats.includes(t))) continue
    const s = locate(b.venue, b.town)
    if (!s || (radius && miles(origin, s) > radius)) continue
    const k = spotKey(s)
    if (!atPin.has(k)) { atPin.set(k, []); pins.push({ key: k, spot: s, count: 0, title: '' }) }
    requestPin.set(k, b)
  }
  for (const p of pins) {
    const list = atPin.get(p.key)!
    const cls = classPin.get(p.key) ?? []
    const req = requestPin.get(p.key)
    if (req && !list.length && !cls.length) { p.title = `${req.name} · ${req.label}`; continue }
    p.count = list.length + cls.length
    p.title = !cls.length ? (list.length === 1 ? list[0].title : `${list.length} · ${placeName(list[0], p.spot)}`)
      : `${cls[0].studio}${new Set(cls.map((c) => c.studio)).size > 1 ? ' & more' : ''} · ${cls.length} class${cls.length > 1 ? 'es' : ''}${list.length ? ` and ${list.length} more` : ''}`
  }
  const offMap = on.filter((e) => !spots.get(e.id)).length
  const pinned = pin ? atPin.get(pin) ?? [] : []
  const pinnedClasses = pin ? classPin.get(pin) ?? [] : []
  const pinnedRequest = pin ? requestPin.get(pin) : undefined
  const pinnedSpot = pin ? pins.find((p) => p.key === pin)?.spot : undefined
  const mapProps = {
    pins, picked: pin, onPick: setPin, origin: radius || origin.key === 'me' ? origin : null, radius,
    onLocate: loc.supported ? nearMe : undefined, locating: loc.state === 'asking',
  }
  // what's at the picked pin: a swipeable strip right under the map, so you never lose the map
  const placeStrip = pinnedSpot && (pinned.length > 0 || pinnedClasses.length > 0 || pinnedRequest) ? (
    <section className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-display text-[19px] leading-tight text-ink">{pinned.length ? placeName(pinned[0], pinnedSpot) : pinnedClasses.length ? [...new Set(pinnedClasses.map((c) => c.studio))].join(' & ') : pinnedRequest?.name}</span>
          <span className="truncate text-[12px] text-subtle">{[pinnedSpot.exact ? pinnedSpot.label : `Around ${pinnedSpot.label}`, `${fmtMiles(miles(origin, pinnedSpot))} from ${fromLabel}`, `${pinned.length + pinnedClasses.length} on`].join(' · ')}</span>
        </div>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${pinnedSpot.lat},${pinnedSpot.lng}`} target="_blank" rel="noreferrer"
          className="flex min-h-9 flex-none items-center rounded-full border border-line-2 px-3 text-[12px] text-text no-underline">Directions</a>
      </div>
      {pinnedRequest && (
        <div className="flex flex-col gap-2 rounded-[18px] border border-line-2 bg-surface px-4 py-3.5">
          <span className="text-[14px] leading-snug text-text">{pinnedRequest.note}</span>
          <span className="flex flex-wrap gap-3 text-[13px]">
            {contactLink(pinnedRequest.contact) && <a href={contactLink(pinnedRequest.contact)!} target="_blank" rel="noreferrer" className="font-semibold text-gold-soft">{pinnedRequest.contact.includes('@') ? 'Email' : 'Message'} {pinnedRequest.name}</a>}
            <a href={pinnedRequest.link} target="_blank" rel="noreferrer" className="font-semibold text-gold-soft">{pinnedRequest.name.startsWith('Black Cat') ? 'Book a class ↗' : 'Their website ↗'}</a>
          </span>
        </div>
      )}
      {pinnedClasses.length > 0 && <ClassList list={pinnedClasses} showDate={from !== to} />}
      {pinned.length > 0 && <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1">
        {pinned.map((e) => {
          return (
            <div key={e.id} className="snap-start">
              {isCommunity(e) ? <CommunityEventCard e={e} wide={false} />
                : <div className="w-[300px]"><ExperienceCard e={e} /></div>}
            </div>
          )
        })}
      </div>}
    </section>
  ) : null

  return (
    <Screen footer={guest ? <GuestBar /> : <SeekerTabs />}>
      <Page className="gap-4">
        <div className="flex items-end justify-between gap-3">
          <H1>Calendar</H1>
          {guest
            ? <MembersLink to="/events/new" title="Join free to share an event" body="Members share the gatherings they love, and the community calendar grows from there." className="mb-1 flex min-h-10 flex-none items-center rounded-full border border-line-2 px-3.5 text-[13px] text-text">+ Share an event</MembersLink>
            : <Link to="/events/new" className="mb-1 flex min-h-10 flex-none items-center rounded-full border border-line-2 px-3.5 text-[13px] text-text no-underline">+ Share an event</Link>}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs tracking-[0.14em] text-subtle uppercase">I’m looking for</span>
            <span className="text-[12px] text-faint">{cats.length ? typesLabel(cats) : 'Pick as many as you like'}</span>
          </div>
          <TypePicker value={cats} onChange={(v) => { setCats(v); setStudio(null) }} has={has} quick={QUICK_TYPES} />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs tracking-[0.14em] text-subtle uppercase">When</span>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5" role="group" aria-label="Choose a period">
            {QUICK.map((q) => <Chip key={q} solid on={quick === q} onClick={() => choose(q)}>{q}</Chip>)}
          </div>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5" role="group" aria-label="Time of day">
            <Chip on={!times.length} onClick={() => setTimes([])}>Any time</Chip>
            {DAY_PARTS.map((t) => (
              <Chip key={t.label} on={times.includes(t.label)} onClick={() => setTimes((cur) => cur.includes(t.label) ? cur.filter((x) => x !== t.label) : [...cur, t.label])}>
                {t.label}<span className="ml-1 opacity-60">{t.hint}</span>
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs tracking-[0.14em] text-subtle uppercase">How far</span>
            {radius ? <span className="text-[12px] text-faint">{`Within ${radius} mi of ${fromLabel}`}</span>
              : loc.me ? <span className="text-[12px] text-faint">{away > 30 ? `📍 You’re ${fmtMiles(away)} from Nosara` : '📍 Using your location'}</span> : null}
          </div>
          {askCard && (
            <div className="flex flex-col gap-2.5 rounded-[18px] border border-line-2 bg-surface px-4 py-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold text-ink">📍 See what’s near you</span>
                <span className="text-[13px] leading-snug text-subtle">Allow your location to see how far each event is and where you are on the map. It stays on your phone; Xanadu doesn’t save it.</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={nearMe} disabled={loc.state === 'asking'}
                  className="min-h-10 rounded-xl bg-iri px-4 text-[13px] font-semibold text-navy disabled:opacity-60">{loc.state === 'asking' ? 'Finding you…' : 'Use my location'}</button>
                <button type="button" onClick={loc.skip} className="min-h-10 px-3 text-[13px] text-subtle">Not now</button>
              </div>
            </div>
          )}
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5" role="group" aria-label="Choose a distance">
            <Chip solid on={!radius} onClick={() => setRadius(null)}>Any distance</Chip>
            {RADII.map((r) => <Chip key={r} solid on={radius === r} onClick={() => setRadius(r)}>{`${r} mi`}</Chip>)}
          </div>
          {radius && (
            <div className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-0.5" role="group" aria-label="Measure from">
              <span className="flex-none text-[12px] text-subtle">From</span>
              <Chip on={fromKey === 'me' && !!loc.me} onClick={() => (loc.me ? setFromKey('me') : nearMe())}>{loc.state === 'asking' ? 'Finding you…' : loc.me ? '📍 You' : '📍 Use my location'}</Chip>
              {ORIGINS.map((o) => <Chip key={o.key} on={fromKey === o.key} onClick={() => setFromKey(o.key)}>{o.label}</Chip>)}
            </div>
          )}
          {loc.state === 'denied' && <span className="text-[12px] text-gold-soft">Location is off for Xanadu. To turn it on, allow location for Xanadu in your phone’s settings. Meanwhile, distances are measured from a part of Nosara.</span>}
          {loc.state === 'error' && <span className="text-[12px] text-gold-soft">We couldn’t find you just now. Measure from a part of Nosara instead.</span>}
        </div>

        {countries.length > 1 && (
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
            {['Everywhere', ...countries].map((r) => <Chip key={r} solid on={place === r} onClick={() => setPlace(r)}>{r}</Chip>)}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 rounded-[18px] bg-surface px-4 py-3">
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-display text-[20px] leading-tight text-ink">{period}</span>
            <span className="text-[12px] text-subtle">{loading ? 'Finding what’s on…' : `${on.length + classesOn.length} on${cats.length ? ` · ${typesLabel(cats)}` : ''}${times.length ? ` · ${times.join(', ').toLowerCase()}` : ''}`}</span>
          </div>
          <button type="button" onClick={() => setPicking((p) => !p)} aria-expanded={picking}
            className={`flex min-h-10 flex-none items-center gap-1.5 rounded-full border px-3.5 text-[13px] ${picking ? 'border-gold bg-gold/15 text-gold-pale' : 'border-line-2 text-text'}`}>
            <IconCalendar size={16} />{picking ? 'Close' : 'Pick dates'}
          </button>
        </div>

        <Segmented options={['List', 'Map'] as const} value={view} onChange={(v) => { setView(v); setPin(null) }} label="Show as a list or on a map" />

        {cats.includes(KIDS_TYPE) && <Schooling />}

        {/* the studios with classes in these dates: tap one to see only its timetable (and its pin on the map) */}
        {studioCounts.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs tracking-[0.14em] text-subtle uppercase">Studios with classes</span>
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5" role="group" aria-label="Studios">
              <Chip solid on={!studio} onClick={() => setStudio(null)}>{`All studios · ${classAll.length}`}</Chip>
              {studioCounts.map(([name, n]) => <Chip key={name} solid on={studio === name} onClick={() => { setStudio(studio === name ? null : name); setPin(null) }}>{`${name} · ${n}`}</Chip>)}
            </div>
          </div>
        )}

        {/* special days in these dates: moons, eclipses, solstices, holidays. Tap one to see that day */}
        {specials.length > 0 && (
          <div className="-mx-5 -mt-2 flex gap-1.5 overflow-x-auto px-5 pb-0.5" role="list" aria-label="Special days">
            {specials.map((x) => (
              <button key={x.date + x.label} type="button" role="listitem" onClick={() => { setFrom(x.date); setTo(x.date); setQuick(''); setPicking(false) }}
                className={`flex min-h-8 flex-none items-center gap-1.5 rounded-full border px-3 text-[12px] ${tagCls(x)}`}>
                <span aria-hidden>{x.icon}</span>{x.label}<span className="opacity-60">{from === to ? '' : ` · ${fmt(x.date, { weekday: 'short', day: 'numeric' })}`}</span>
              </button>
            ))}
          </div>
        )}

        {picking && (
          <DatePicker today={today} from={from} to={to} dated={dated}
            onDone={(a, b) => { setFrom(a); setTo(b); setQuick(''); setPicking(false) }} />
        )}

        {!loading && view === 'Map' && (
          <div className="flex flex-col gap-3">
            {!big && (
              <div className="relative">
                <Suspense fallback={<div className="h-[300px] w-full animate-pulse rounded-[20px] bg-surface" />}>
                  <EventMap {...mapProps} mode="inline" className="h-[300px]" />
                </Suspense>
                <button type="button" onClick={() => setBig(true)} aria-label="Open the map full screen"
                  className="absolute top-3 right-3 z-[500] flex min-h-9 items-center gap-1.5 rounded-full border border-line-2 bg-navy/90 px-3 text-[13px] text-text shadow-lg backdrop-blur">⤢ Expand</button>
              </div>
            )}
            {placeStrip}
            <span className="text-[12px] text-faint">
              {pins.length ? `${on.length + classesOn.length - offMap} on at ${pins.length} ${pins.length === 1 ? 'place' : 'places'}. Tap a pin to see what’s there; pinch to zoom, or Expand to explore.` : 'Nothing on the map for these dates. Try a longer period or another type.'}
              {offMap > 0 && ` ${offMap} more ${offMap === 1 ? 'has' : 'have'} no location yet.`}
              {' '}Dashed pins show the area; the host shares the exact spot.
            </span>
          </div>
        )}

        {big && createPortal(
          <div className="fixed inset-0 z-[60] flex flex-col bg-navy" role="dialog" aria-modal="true" aria-label="Map of what’s on">
            <div className="flex items-center justify-between gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-display text-[20px] leading-tight text-ink">{period}</span>
                <span className="text-[12px] text-subtle">{`${on.length + classesOn.length - offMap} on at ${pins.length} ${pins.length === 1 ? 'place' : 'places'}`}</span>
              </div>
              <button type="button" onClick={() => setBig(false)} className="flex min-h-10 flex-none items-center rounded-full border border-line-2 px-4 text-[13px] text-text">Done</button>
            </div>
            <div className="relative min-h-0 flex-1">
              <Suspense fallback={<div className="h-full w-full animate-pulse bg-surface" />}>
                <EventMap {...mapProps} mode="full" />
              </Suspense>
            </div>
            <div className="px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
              {placeStrip ?? <span className="text-[13px] text-subtle">Tap a pin to see what’s on there.</span>}
            </div>
          </div>, document.body,
        )}

        {loading || view === 'Map' ? null : days.length > 0 ? (
          <div className="flex flex-col gap-5">
            {days.map((d) => (
              <section key={d} className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs tracking-[0.14em] text-subtle uppercase">{dayLabel(d)}</span>
                  {specialOn(d).map((x) => <span key={x.label} className={`rounded-full border px-2 py-0.5 text-[11px] ${tagCls(x)}`}>{`${x.icon} ${x.label}`}</span>)}
                </div>
                {(byDay.get(d) ?? []).map((e) => (e.start_date! < from
                  ? <div key={e.id} className="flex flex-col gap-1"><span className="pl-1 text-[12px] text-gold-soft">{`Already started · runs until ${fmt(e.end_date || e.start_date!, { month: 'short', day: 'numeric' })}`}</span>{card(e)}</div>
                  : card(e)))}
                {classDays.has(d) && <ClassList list={classDays.get(d)!} title={byDay.has(d) ? 'Studio classes' : ''} />}
              </section>
            ))}
          </div>
        ) : (
          <EmptyState icon={<IconCalendar size={36} />} title={cats.length ? `No ${typesLabel(cats).toLowerCase()} on these dates` : radius ? `Nothing within ${radius} mi on these dates` : 'Nothing on these dates'}
            action={<button type="button" onClick={() => setPicking(true)} className="flex min-h-11 items-center text-sm font-semibold text-gold-soft">Pick other dates</button>}>
            {times.length ? 'Try another time of day, a longer period or another type.' : all.length ? 'Try a longer period, another type, or see what’s coming up next below.' : 'When spaces and Facilitators publish classes, circles and retreats, they’ll show up here by day. Seen a poster for something nearby? Share it.'}
          </EmptyState>
        )}

        {!loading && view === 'List' && unplaced > 0 && (
          <button type="button" onClick={() => setRadius(null)} className="-mt-1 self-start text-[13px] text-gold-soft">{`${unplaced} more ${unplaced === 1 ? 'has' : 'have'} no location yet · show any distance`}</button>
        )}

        {!loading && view === 'List' && next.length > 0 && (
          <section className="mt-1 flex flex-col gap-2.5">
            <span className="text-xs tracking-[0.14em] text-subtle uppercase">Coming up after</span>
            {next.map((e) => (
              <div key={e.id} className="flex flex-col gap-1">
                <span className="pl-1 text-[12px] text-gold-soft">{fmt(e.start_date!, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                {card(e)}
              </div>
            ))}
          </section>
        )}

        {!loading && !sessionsOpen && <SessionsSoon />}
        {!loading && sessionsOpen && (
          guest ? (
            <MembersLink to="/sessions" title="Sessions are for members" body="Massage, guidance, private classes, private chefs and more, with practitioners Xanadu has welcomed. Join free to see them." className="flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3.5 text-text">
              <span className="text-[15px] font-semibold text-ink">Looking for one-on-one? ›</span>
              <span className="text-[13px] text-subtle">Massage, guidance, private classes and more. Join free to see Sessions.</span>
            </MembersLink>
          ) : (
          <Link to="/sessions" className="flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3.5 text-text no-underline">
            <span className="text-[15px] font-semibold text-ink">Looking for one-on-one? ›</span>
            <span className="text-[13px] text-subtle">Massage, guidance, private classes and more, with practitioners Xanadu has welcomed.</span>
          </Link>)
        )}
        {!loading && <FoundingInvite />}
        {/* "Looking for something else?" card paused (Dec 8, 2026) — Local services under review
        <Link to="/local" className="ring-iri flex items-center justify-between gap-3 rounded-[18px] bg-plum/70 px-4 py-3.5 no-underline">
          <span className="flex flex-col gap-0.5">
            <span className="font-display text-[19px] leading-tight text-ink">Looking for something else?</span>
            <span className="text-[13px] text-subtle">What the Nosara community recommends, from IV drips to mechanics</span>
          </span>
          <span className="text-iri-teal">›</span>
        </Link>
        */}
        {guest && <GuestInvite />}
      </Page>
    </Screen>
  )
}

/** The month, opened from "Pick dates": choose one day, or a first and last day. */
function DatePicker({ today, from, to, dated, onDone }: { today: string; from: string; to: string; dated: Item[]; onDone: (a: string, b: string) => void }) {
  const [mode, setMode] = useState<Mode>(from === to ? 'One day' : 'Date range')
  const [start, setStart] = useState('') // range mode: the first day, waiting for the last
  const [month, setMonth] = useState(() => { const d = at(from); return new Date(d.getFullYear(), d.getMonth(), 1, 12) })
  const thisMonth = new Date(at(today).getFullYear(), at(today).getMonth(), 1, 12)
  const busy = (d: string) => dated.filter((e) => overlaps(e, d, d)).length

  const tap = (d: string) => {
    if (mode === 'One day') return onDone(d, d)
    if (!start || d < start) { setStart(d); return }
    onDone(start, d)
  }
  // while choosing a range only the first day shows; otherwise the current choice
  const a = mode === 'Date range' && start ? start : from
  const b = mode === 'Date range' && start ? start : to

  const first = month
  const grid = startOfWeek(first)
  const weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => add(grid, i))
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12))

  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
      <Segmented options={['One day', 'Date range'] as const} value={mode} onChange={(m) => { setMode(m); setStart('') }} label="Choose one day or a date range" />
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[20px] leading-tight text-ink">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <div className="flex items-center gap-1 text-muted">
          <button type="button" aria-label="Previous month" disabled={month <= thisMonth} onClick={() => move(-1)} className="flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-30"><IconBack size={18} /></button>
          <button type="button" aria-label="Next month" onClick={() => move(1)} className="flex h-11 w-11 items-center justify-center rounded-xl"><IconNext /></button>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-7 text-center text-[11px] text-subtle">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((d) => {
            const id = iso(d)
            const past = id < today
            const inMonth = d.getMonth() === month.getMonth()
            const ends = id === a || id === b
            const between = a !== b && id > a && id < b
            const n = past ? 0 : busy(id)
            const sp = inMonth ? specialOn(id) : []
            return (
              <button key={id} type="button" disabled={past} onClick={() => tap(id)} aria-pressed={ends}
                aria-label={`${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${sp.length ? `, ${sp.map((x) => x.label).join(', ')}` : ''}${n ? `, ${n} on` : ''}`}
                className={`flex h-11 flex-col items-center justify-center gap-0.5 text-[14px] disabled:opacity-30 ${between ? 'bg-iri-violet/15' : ''} ${id === a && a !== b ? 'rounded-l-[12px] bg-iri-violet/15' : ''} ${id === b && a !== b ? 'rounded-r-[12px] bg-iri-violet/15' : ''}`}>
                <span className={`relative flex h-8 w-8 items-center justify-center rounded-full ${ends ? 'bg-iri font-semibold text-navy' : id === today ? 'ring-1 ring-gold/70 text-ink' : inMonth ? 'text-text' : 'text-faint'}`}>
                  {d.getDate()}
                  {sp[0] && <span aria-hidden className="absolute -top-1.5 -right-2 text-[10px] leading-none">{sp[0].icon}</span>}
                </span>
                <span className="flex h-[5px] gap-[3px]">
                  {Array.from({ length: Math.min(3, n) }, (_, i) => <span key={i} className="h-[5px] w-[5px] rounded-full bg-iri-strong" />)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <span className="text-[12px] text-gold-soft">
        {mode === 'One day' ? 'Tap a day to see what’s on.' : start ? `From ${fmt(start, { weekday: 'short', month: 'short', day: 'numeric' })}. Now tap the last day.` : 'Tap the first day, then the last day.'}
      </span>
      <span className="text-[11px] text-faint">Dots show days with something on. 🌕 full moon · 🌑 new moon · 🇨🇷 holiday.</span>
    </div>
  )
}

/** Schools for families here for a season: shown whenever Kids & family is picked. */
function Schooling() {
  return (
    <section className="flex flex-col gap-2" aria-label="Schooling">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs tracking-[0.14em] text-subtle uppercase">Schooling</span>
        <span className="text-[12px] text-faint">For families here for a season</span>
      </div>
      <div className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-0.5">
        {SCHOOLS.map((s) => (
          <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer"
            className="ring-iri flex w-[78%] max-w-[300px] flex-none snap-start flex-col gap-1 rounded-[18px] bg-surface px-4 py-3.5 text-text no-underline">
            <span className="text-[12px] font-semibold text-gold-soft">{s.kind}</span>
            <span className="font-display text-[19px] leading-tight text-ink">{s.name}</span>
            <span className="text-[13px] leading-snug text-subtle">{s.about}</span>
            <span className="text-[12px] text-faint">{s.ages} · {s.where}</span>
            <span className="mt-auto pt-1 text-[13px] font-semibold text-iri-teal">Visit their website ↗</span>
          </a>
        ))}
      </div>
    </section>
  )
}

/** A day's studio classes by time: tap one for price, where, and how to reach the studio. */
function ClassList({ list, title = '', showDate = false }: { list: ClassSlot[]; title?: string; showDate?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1.5">
      {title && <span className="pl-1 text-[12px] text-gold-soft">{`${title} · ${list.length}`}</span>}
      <ul className="flex flex-col divide-y divide-line-2 overflow-hidden rounded-[18px] border border-line-2 bg-surface">
        {list.map((c) => {
          const k = c.id + c.date
          const isOpen = open === k
          const contact = c.contact ? contactLink(c.contact) : null
          const site = c.link ? safeLink(c.link) : null
          return (
            <li key={k}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left">
                <span className="w-[74px] flex-none text-[13px] font-semibold text-gold-pale">
                  {showDate && <span className="block text-[11px] font-normal text-subtle">{fmt(c.date, { weekday: 'short', day: 'numeric' })}</span>}
                  {c.start_time || 'Time TBC'}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] leading-snug text-ink">{c.title}</span>
                  <span className="truncate text-[12px] text-subtle">{[c.studio + (c.room && c.studio === 'Bodhi Tree' ? ` · ${c.room}` : ''), c.teacher].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-col gap-1.5 px-4 pb-3.5 pl-[102px] text-[13px] text-text">
                  {c.end_time && <span><b className="text-subtle">Until</b> {c.end_time}</span>}
                  <span><b className="text-subtle">Price</b> {c.price_note || 'Ask the studio'}</span>
                  <span><b className="text-subtle">Where</b> {[c.venue, c.town].filter(Boolean).join(', ')}</span>
                  {c.notes && <span className="text-subtle">{c.notes}</span>}
                  <span className="flex flex-wrap gap-3 pt-0.5">
                    {contact && <a href={contact} target="_blank" rel="noreferrer" className="font-semibold text-gold-soft">Message the studio</a>}
                    {site && <a href={site} target="_blank" rel="noreferrer" className="font-semibold text-gold-soft">Their schedule ↗</a>}
                  </span>
                  <span className="text-[11px] text-faint">{`From ${c.studio}’s own schedule${c.checked_on ? `, checked ${fmt(c.checked_on, { month: 'short', day: 'numeric' })}` : ''}. Times can change: check with the studio.`}</span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
