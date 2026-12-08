import { WEB_ORIGIN } from '../../lib/native'
import { useState } from 'react'
import { RolesCard } from '../../components/Roles'
import { ImportCard, mergeSpace, type SpaceImport } from '../../components/Import'
import { Link } from 'react-router-dom'
import { ContainerTabs, Reviews, Screen, Switch } from '../../components/ui'
import { AddPhotosButton, EditFooter, LocationFields, PhotoGallery, PracticePicker, SignOutButton, TextArea, TextField } from '../../components/edit'
import { Loading, useAuth } from '../../auth'
import { IconPhoto } from '../../components/icons'
import { StatusPill, dateRange } from '../../components/OfferingCard'
import { useOfferings, useSpaceProfile, type SpaceProfile as SP } from '../../store'
import { LANDSCAPES, placeLabel, PRACTICES, SHOW_LANDSCAPES, STAYS } from '../../data'
import { LandChip, LifestylePicker } from '../../components/Lifestyle'

const h2 = 'm-0 font-display text-[22px] font-semibold text-ink'

/** The Container's public space page, seen and edited by its owner. */
export default function SpaceProfile() {
  const [space, save, loading] = useSpaceProfile()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<SP>(space)
  const [error, setError] = useState('')
  const [shareNote, setShareNote] = useState('')
  const { profile } = useAuth()
  const { offerings } = useOfferings()
  const approved = profile?.container_status === 'approved'
  const set = <K extends keyof SP>(k: K, v: SP[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const startEdit = () => { setDraft(space); setError(''); setEditing(true) }

  if (editing) {
    const commit = async () => { setBusy(true); const err = await save(draft); setBusy(false); if (err) setError(err); else setEditing(false) }
    return (
      <Screen footer={<EditFooter onCancel={() => setEditing(false)} onSave={commit} error={error} busy={busy} />}>
        <div className="flex flex-col gap-5 px-5 pt-safe pb-8">
          <h1 className="m-0 font-display text-[32px] font-medium text-ink">Edit space</h1>
          <ImportCard<SpaceImport> kind="space" onFilled={(f) => setDraft((d) => mergeSpace(d, f))} onPhotos={(u) => setDraft((d) => ({ ...d, photos: [...d.photos, ...u] }))} />
          <PhotoGallery photos={draft.photos} onChange={(p) => set('photos', p)} />
          <TextField label="Space name" value={draft.name} onChange={(v) => set('name', v)} />
          <LocationFields value={draft} onChange={(v) => setDraft((d) => ({ ...d, ...v }))} />
          <TextArea label="About your space" value={draft.about} onChange={(v) => set('about', v)} rows={5}
            placeholder="The land, the spirit of the place and who it's for." />
          <PracticePicker label="Practices you host" options={PRACTICES} value={draft.practices} onChange={(v) => set('practices', v)} />
          <section className="flex flex-col gap-3.5">
            <h2 className={h2}>Life here</h2>
            <LifestylePicker host value={draft.lifestyle} onChange={(v) => set('lifestyle', v)} />
          </section>
          <section className="flex flex-col gap-3.5">
            <h2 className={h2}>The details</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <TextField label="Sleeps" value={draft.sleeps} onChange={(v) => set('sleeps', v)} placeholder="e.g. 16" />
              <TextField label="Practice space holds" value={draft.mats} onChange={(v) => set('mats', v)} placeholder="e.g. 20 mats" />
            </div>
            <TextField label="Room types" value={draft.rooms} onChange={(v) => set('rooms', v)} placeholder="e.g. Private rooms and shared dorms" />
            <TextField label="Kitchen and meals" value={draft.kitchen} onChange={(v) => set('kitchen', v)} placeholder="e.g. Plant-based, on-site chef" />
            <TextField label="Getting here" value={draft.gettingHere} onChange={(v) => set('gettingHere', v)} placeholder="e.g. 5 min walk to the beach" />
          </section>
          <section className="flex flex-col gap-3.5">
            <h2 className={h2}>Volunteer exchange</h2>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4">
              <span className="flex flex-col gap-0.5"><span className="text-[15px] font-semibold text-ink">We welcome volunteers</span><span className="text-xs text-subtle">Seekers looking for a work exchange will be matched with you</span></span>
              <Switch on={draft.volunteerExchange} onChange={(v) => set('volunteerExchange', v)} label="We welcome volunteers" />
            </div>
            {draft.volunteerExchange && (
              <TextArea label="What volunteers do and receive" value={draft.volunteerDetails} onChange={(v) => set('volunteerDetails', v)} rows={4}
                placeholder="e.g. 25 hours a week in the garden or kitchen, for a shared room, meals and free classes. 1 month minimum." />
            )}
          </section>
        </div>
      </Screen>
    )
  }

  const addPhotos = async (urls: string[]) => { setError(''); const err = await save({ ...space, photos: [...space.photos, ...urls].slice(0, 8) }); if (err) setError(err) }
  if (loading) return <Loading label="Loading your space…" />
  const share = async () => {
    setShareNote('')
    if (!approved || !space.id) { setShareNote('Your share link opens once the Xanadu team has welcomed your space.'); return }
    const url = `${WEB_ORIGIN}/space/${space.id}`
    try {
      if (navigator.share) { await navigator.share({ title: space.name, text: `${space.name} on Xanadu`, url }); return }
      await navigator.clipboard.writeText(url)
      setShareNote('Link copied. Members can open it after signing in.')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShareNote(`Your link: ${url}`)
    }
  }
  const facts: [string, string][] = [
    [space.sleeps.trim() ? `Sleeps ${space.sleeps.trim()}` : 'Sleeps [N]', space.rooms.trim() || '[Room types]'],
    ['Practice space', space.mats.trim() ? `Holds ${space.mats.trim()}` : 'Holds [N] mats'],
    ['Kitchen', space.kitchen.trim() || '[Meal style]'],
    ['Getting here', space.gettingHere.trim() || '[Nearest airport or beach]'],
  ]
  const cover = space.photos[0]

  return (
    <Screen footer={<ContainerTabs />}>
      <div className={`relative flex h-[260px] flex-col justify-between px-4 pt-safe pb-4 ${cover ? '' : 'border-b [border-image:linear-gradient(90deg,#f4a3a8,#f6c98b,#9fd8b8,#8fc7e8,#b9a6ec)_1] [border-bottom-color:transparent] bg-surface-2'}`}>
        {cover && <img decoding="async" src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="relative flex justify-end gap-2">
          <button type="button" onClick={share} className="min-h-10 rounded-full bg-navy/75 px-3.5 text-[13px] text-text">Share</button>
          <button type="button" onClick={startEdit} className="min-h-10 rounded-full bg-iri px-3.5 text-[13px] font-semibold text-navy">Edit space</button>
        </div>
        <AddPhotosButton onAdd={addPhotos}
          className={`relative flex min-h-11 items-center gap-2 self-center rounded-full px-4 text-sm ${cover ? 'bg-navy/75 text-text' : 'border border-slate text-muted'}`}>
          <IconPhoto />{cover ? `Add photos (${space.photos.length} of 8)` : 'Add photos'}
        </AddPhotosButton>
        <span />
      </div>
      {space.photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-5 pt-3">
          {space.photos.slice(1).map((p, i) => <img decoding="async" loading="lazy" key={i} src={p} alt={`Space photo ${i + 2}`} className="h-16 w-16 flex-none rounded-xl object-cover" />)}
        </div>
      )}

      <div className="flex flex-col gap-6 px-5 pt-5 pb-7">
        {error && <p role="alert" className="m-0 text-[13px] text-gold-pale">{error}</p>}
        {shareNote && <p role="status" className="m-0 rounded-xl bg-surface px-3.5 py-2.5 text-[13px] break-all text-muted">{shareNote}</p>}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="m-0 font-display text-[32px] font-medium text-ink">{space.name.trim() || '[Your space name]'}</h1>
            <span className="ring-iri rounded-full px-2 py-1 text-xs text-gold-pale">Founding member</span>
          </div>
          <span className="text-sm text-muted">{`Retreat space · ${placeLabel(space) || '[Town, country]'}`}</span>
          <span className="flex flex-wrap gap-x-3 text-[13px]">
            <a href="#reviews" className="text-subtle no-underline">No reviews yet</a>
            {space.id && <Link to={`/space/${space.id}`} className="no-underline">Preview as guests see it ›</Link>}
          </span>
        </div>
        <p className={`m-0 text-[15px] leading-relaxed whitespace-pre-line ${space.about.trim() ? 'text-muted' : 'text-subtle'}`}>
          {space.about.trim() || "[In your own words: the land, the spirit of the space and who it's for.]"}
        </p>

        <section className="flex flex-col gap-2.5">
          <h2 className={h2}>We host</h2>
          {space.practices.length
            ? <div className="flex flex-wrap gap-2">{space.practices.map((p) => <span key={p} className="rounded-full border border-line-2 px-3 py-1.5 text-[13px] text-text">{p}</span>)}</div>
            : <span className="text-[13px] text-subtle">[Practices you host, e.g. yoga, breathwork, sound]</span>}
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className={h2}>Life here</h2>
          {space.lifestyle.length ? (
            <>
              <div className="flex flex-wrap gap-2">{LANDSCAPES.filter((l) => SHOW_LANDSCAPES && space.lifestyle.includes(l)).map((l) => <LandChip key={l} name={l} on />)}</div>
              <span className="text-[13px] text-muted">{[STAYS.filter((x) => space.lifestyle.includes(x)).join(' · '), space.lifestyle.includes('Work remotely') ? 'Good for remote work' : ''].filter(Boolean).join(' · ')}</span>
            </>
          ) : <button type="button" onClick={startEdit} className="self-start text-left text-[13px] text-subtle">Add what you welcome (classes, stays, community living) and remote work. Seekers are matched on these. <span className="text-iri font-semibold">Add ›</span></button>}
        </section>

        {space.volunteerExchange && (
          <section className="flex flex-col gap-2 rounded-[18px] bg-plum p-4">
            <h2 className={h2}>Volunteer exchange</h2>
            <p className="m-0 text-[14px] leading-relaxed whitespace-pre-line text-muted">{space.volunteerDetails.trim() || '[What volunteers do and receive]'}</p>
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <h2 className={h2}>The space</h2>
          <div className="grid grid-cols-2 gap-2">
            {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-0.5 rounded-[14px] bg-surface p-3.5"><span className="text-sm font-semibold text-ink">{k}</span><span className="text-xs text-subtle">{v}</span></div>)}
          </div>
        </section>

        <Reviews kind="space" id={space.id || undefined}
          emptyText="Seekers who go to gatherings at your space can review it afterwards. Reviews appear here once your space is welcomed into Xanadu." />

        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between"><h2 className={h2}>Aligned facilitators</h2><span className="text-xs text-subtle">Only you see this</span></div>
          <span className="text-[13px] leading-normal text-subtle">As facilitators join Xanadu, we'll suggest those aligned with your space so you can request an intro.</span>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className={h2}>Upcoming here</h2>
          {offerings.map((o) => (
            <Link key={o.id} to={`/container/offering?id=${o.id}`} className="flex items-center justify-between gap-3 rounded-[14px] bg-surface p-3.5 text-text no-underline">
              <span className="flex min-w-0 flex-col gap-0.5"><span className="truncate text-sm font-semibold text-ink">{o.title || 'Untitled offering'}</span><span className="text-xs text-subtle">{dateRange(o)}</span></span>
              <StatusPill status={o.status} />
            </Link>
          ))}
          <Link to="/container/new" className="flex items-center justify-between rounded-[14px] ring-rainbow p-3.5 text-text no-underline">
            <span className="text-sm text-muted">{offerings.length ? 'Create another offering' : 'No offerings yet · Create one'}</span><span className="text-gold-soft">›</span>
          </Link>
        </section>

        <RolesCard />
        <SignOutButton />
      </div>
    </Screen>
  )
}
