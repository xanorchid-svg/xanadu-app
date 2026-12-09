import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { inviteVenue, uploadPhotos, useOfferings, useSpaceProfile } from '../../store'
import { useAuth } from '../../auth'
import { CoverPicker } from '../../components/edit'
import { GuidePicker, NO_VENUE, VenuePicker, type Venue } from '../../components/People'
import { useSpaces } from '../../store'
import { Chip, Field, inputCls, Switch } from '../../components/ui'
import { IconClose } from '../../components/icons'
import { formatLabel, PRACTICES } from '../../data'
import { VolunteerFields } from '../../components/Volunteer'
import { ImportCard, type OfferingImport } from '../../components/Import'

const STEP_NAMES = ['Basics', 'Dates & spots', 'Held for you', 'Review']
const FORMATS = ['Retreat', 'Training', 'Drop-in'] as const
const INCLUDED = [
  ['stay', 'Stay', 'Rooms or shared dorms on site'],
  ['meals', 'Meals', 'Guests share dietary needs at sign-up'],
  ['schedule', 'Daily schedule', 'Sessions, rest and free time by day'],
  ['outings', 'Outings', 'Hikes, surf or beach trips that guests opt into'],
  ['transport', 'Airport transport', 'From the nearest airport'],
] as const

/**
 * Four-step builder for a new retreat, training or class. Containers build it for their space and can add
 * the Facilitator who leads it; Facilitators build it, lead it, and choose where it's held.
 */
export default function NewOffering() {
  const { session, profile } = useAuth()
  const asGuide = profile?.role === 'facilitator'
  const base = asGuide ? '/facilitator' : '/container'
  const [guideId, setGuideId] = useState<string | null>(null)
  const [params] = useSearchParams()
  // started from a space page ("Hold an offering here")
  const [venue, setVenue] = useState<Venue>(() => (params.get('space') ? { ...NO_VENUE, spaceId: params.get('space') } : NO_VENUE))
  const [cover, setCover] = useState('')
  const { spaces } = useSpaces()
  const [step, setStep] = useState(1)
  const [format, setFormat] = useState<(typeof FORMATS)[number]>('Retreat')
  const [title, setTitle] = useState('')
  const [practices, setPractices] = useState<string[]>([])
  const [spots, setSpots] = useState(12)
  const [inc, setInc] = useState<Record<string, boolean>>({ stay: true, meals: true, schedule: true, outings: false, transport: false })
  const [description, setDescription] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [price, setPrice] = useState('')
  const [volunteer, setVolunteer] = useState(false)
  const [volunteerDetails, setVolunteerDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { create } = useOfferings()
  const [space] = useSpaceProfile()

  const next = () => {
    setError('')
    if (step === 1 && !title.trim()) { setError('Please give your offering a title.'); return }
    if (step === 1 && !practices.length) { setError('Please choose at least one practice.'); return }
    if (step === 2 && !start) { setError('Please choose a start date.'); return }
    if (step === 2 && end && end < start) { setError('The end date is before the start date.'); return }
    if (step === 2 && price && !(Number(price) >= 0)) { setError('Please enter the price as a number, e.g. 850.'); return }
    if (step === 2 && asGuide && !venue.spaceId && !venue.name.trim()) { setError('Please choose where it’s held, or name the venue.'); return }
    if (step === 2 && asGuide && venue.invite.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(venue.invite.trim())) { setError('That venue email doesn’t look right.'); return }
    if (step < 4) { setStep(step + 1); return }
    submit()
  }

  const submit = async () => {
    // every event needs a flyer or photo before it goes live (Xan, Dec 8); a space's own photo counts
    if (!cover && !heldAt?.photos?.[0]) { setError('Add a flyer or photo so people can see your event.'); return }
    setBusy(true)
    let coverUrl = ''
    try { [coverUrl = ''] = cover ? await uploadPhotos(session!.user.id, [cover]) : [] } catch { setBusy(false); setError('We couldn’t upload the cover photo. Please try again.'); return }
    const { id, error } = await create({
      title: title.trim(), format, practices, description: description.trim(),
      start_date: start || null, end_date: end || start || null, spots,
      price_usd: price ? Number(price) : null, included: inc,
      volunteer_exchange: volunteer, volunteer_details: volunteer ? volunteerDetails.trim().slice(0, 600) : '',
      cover_url: coverUrl,
      ...(asGuide
        ? { facilitator_id: session!.user.id, space_id: venue.spaceId, venue_name: venue.spaceId ? '' : venue.name.trim(), venue_place: venue.spaceId ? '' : venue.place.trim() }
        : { facilitator_id: guideId }),
    })
    if (error) { setBusy(false); setError(error); return }
    if (asGuide && !venue.spaceId && venue.invite.trim() && id) await inviteVenue(id, venue.invite)
    setBusy(false)
    navigate(`${base}/offering?id=${id}`, { replace: true })
  }

  // don't lose a half-written offering by accident
  const close = () => {
    const started = title.trim() || description.trim() || practices.length || start || price
    if (!started || window.confirm('Leave without submitting? What you\'ve written here won\'t be saved.')) { if (window.history.length > 1) navigate(-1); else navigate(base) }
  }
  // what Xanadu read from a website or flyer; the host checks each step before submitting
  const fillFrom = (f: OfferingImport) => {
    if (f.format) setFormat(f.format)
    if (f.title?.trim()) setTitle(f.title.trim())
    if (f.practices?.length) setPractices((xs) => [...new Set([...xs, ...f.practices!.filter((p) => PRACTICES.includes(p as (typeof PRACTICES)[number]))])])
    if (f.description?.trim()) setDescription(f.description.trim())
    if (f.start_date && /^\d{4}-\d{2}-\d{2}$/.test(f.start_date)) setStart(f.start_date)
    if (f.end_date && /^\d{4}-\d{2}-\d{2}$/.test(f.end_date)) setEnd(f.end_date)
    if (f.spots && f.spots > 0) setSpots(Math.round(f.spots))
    if (f.price_usd != null && f.price_usd >= 0) setPrice(String(f.price_usd))
    if (f.included) setInc((x) => ({ ...x, ...Object.fromEntries(Object.entries(f.included!).filter(([, v]) => typeof v === 'boolean')) }))
    if (f.volunteer_exchange) { setVolunteer(true); if (f.volunteer_details?.trim()) setVolunteerDetails(f.volunteer_details.trim()) }
  }
  const togglePractice = (p: string) => setPractices((xs) => (xs.includes(p) ? xs.filter((x) => x !== p) : [...xs, p]))
  const box = (on: boolean) => `min-h-12 rounded-xl border text-sm ${on ? 'border-transparent bg-iri font-semibold text-navy' : 'border-line-2 text-text'}`
  const heldAt = asGuide ? spaces.find((x) => x.id === venue.spaceId) : space.name.trim() ? space : null
  const placeName = asGuide ? (heldAt?.name || venue.name.trim() || 'Where it’s held') : space.name.trim() || 'Your space'
  const kicker = [formatLabel(format), ...(practices.length ? practices.slice(0, 2) : ['[Practices]'])].join(' · ')
  const h1 = 'm-0 font-display text-[32px] leading-[1.05] font-medium text-ink'

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-col gap-3.5 border-b border-[#1F2B3E] px-5 pt-safe pb-3.5">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Close" onClick={close} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text"><IconClose /></button>
          <span className="text-[13px] text-subtle">{`Step ${step} of 4 · ${STEP_NAMES[step - 1]}`}</span>
          <span className="w-11 text-right text-[13px] text-subtle">Draft</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {STEP_NAMES.map((n, i) => <span key={n} className={`h-1 rounded-full ${i < step ? 'bg-iri' : 'bg-line'}`} />)}
        </div>
      </header>

      <main className="xa-page flex flex-1 flex-col gap-[18px] overflow-y-auto px-5 py-[22px]">
        {step === 1 && (
          <>
            <h1 className={h1}>What are you offering?</h1>
            <ImportCard<OfferingImport> kind="offering" onFilled={fillFrom} onFlyer={setCover} />
            <div className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Format</span>
              <div className="grid grid-cols-3 gap-2">{FORMATS.map((f) => <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={box(format === f)}>{formatLabel(f)}</button>)}</div>
            </div>
            <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Ocean Breath Weekend" className={inputCls} /></Field>
            <div className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Practices (helps Seekers find you)</span>
              <div className="flex flex-wrap gap-2">{PRACTICES.filter((p) => p !== 'Trainings').map((p) => <Chip key={p} on={practices.includes(p)} onClick={() => togglePractice(p)}>{p}</Chip>)}</div>
            </div>
            <Field label="Description"><textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will people experience? Who is it for?" className={`${inputCls} resize-none py-3`} /></Field>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className={h1}>When, who and how many</h1>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Starts"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${inputCls} px-3 text-sm [color-scheme:dark]`} /></Field>
              <Field label="Ends"><input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={`${inputCls} px-3 text-sm [color-scheme:dark]`} /></Field>
            </div>
            <div className="flex items-center justify-between rounded-[14px] bg-surface-2 px-4 py-3.5">
              <span className="text-[15px] text-ink">Spots</span>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Fewer spots" onClick={() => setSpots((s) => Math.max(1, s - 1))} className="h-11 w-11 rounded-xl border border-line-2 text-xl text-text">−</button>
                <span className="min-w-7 text-center text-lg font-semibold text-ink" aria-live="polite">{spots}</span>
                <button type="button" aria-label="More spots" onClick={() => setSpots((s) => s + 1)} className="h-11 w-11 rounded-xl border border-line-2 text-xl text-text">+</button>
              </div>
            </div>
            <Field label="Price per person (USD)"><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="e.g. 850" className={inputCls} /></Field>
            {asGuide ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] text-muted">Where it’s held</span>
                <VenuePicker value={venue} onChange={setVenue} />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] text-muted">Facilitator (optional)</span>
                <GuidePicker value={guideId} onChange={setGuideId} />
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <h1 className={h1}>What's held for guests</h1>
            <p className="-mt-2 m-0 text-sm text-subtle">Xanadu turns these into the guest's schedule, meals list and outing sign-ups.</p>
            {INCLUDED.map(([k, label, sub]) => (
              <div key={k} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-4 py-3.5">
                <div className="flex flex-1 flex-col gap-0.5"><span className="text-[15px] font-semibold text-ink">{label}</span><span className="text-xs text-subtle">{sub}</span></div>
                <Switch on={inc[k]} onChange={(v) => setInc((x) => ({ ...x, [k]: v }))} label={label} />
              </div>
            ))}
            <VolunteerFields on={volunteer} details={volunteerDetails} onChange={(v, t) => { setVolunteer(v); setVolunteerDetails(t) }} />
          </>
        )}

        {step === 4 && (
          <>
            <h1 className={h1}>Looks beautiful</h1>
            <div className="flex flex-col overflow-hidden rounded-[22px] bg-plum">
              <CoverPicker photo={cover} fallback={heldAt?.photos[0]} onChange={setCover} />
              <div className="flex flex-col gap-1.5 px-[18px] pt-4 pb-[18px]">
                <span className="text-xs text-gold-soft">{kicker}</span>
                <span className="font-display text-2xl text-ink">{title.trim() || '[Your title]'}</span>
                <span className="text-[13px] text-muted">{`${placeName} · ${start ? new Date(start + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Dates'} · ${spots} spots`}</span>
              </div>
            </div>
            <p className="m-0 rounded-xl bg-surface px-3.5 py-3 text-[13px] leading-normal text-muted">The Xanadu team reviews every new offering before it goes live, usually within a day.</p>
          </>
        )}
      </main>

      <footer className="flex flex-col gap-2 border-t border-[#1F2B3E] bg-navy-deep px-5 pt-3.5 pb-safe">
        {error && <p role="alert" className="m-0 text-center text-[13px] text-gold-pale">{error}</p>}
        <div className="flex gap-2.5">
          <button type="button" disabled={step === 1} onClick={() => { setError(''); setStep((s) => Math.max(1, s - 1)) }}
            className="min-h-[54px] rounded-2xl border border-line-2 px-5 text-[15px] text-text disabled:text-[#5B6780]">Back</button>
          <button type="button" disabled={busy} onClick={next}
            className="min-h-[54px] flex-1 rounded-2xl bg-iri text-[15px] font-semibold text-navy disabled:opacity-70">
            {step < 4 ? 'Continue' : busy ? 'Submitting…' : 'Submit for review'}
          </button>
        </div>
      </footer>
    </div>
  )
}
