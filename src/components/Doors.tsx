import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { Glow, H1, Page, Screen, SeekerTabs } from './ui'

/**
 * The release gate (Dec 5, 2026). Seekers can sign in from day one, but they're "on the list" until the Xanadu team
 * opens the doors in the console. Until then they can design their way of living, browse Gatherings, spaces and
 * experiences, and talk to the Xanadu team. Who's going, reviews, Community, member messages and one-on-one sessions
 * open with the doors. Approved Containers and Facilitators, and the team, always have everything.
 * The database enforces the same rule (public.has_access).
 */

/** Pages a Seeker on the list can't open yet. */
export function waitsForDoors(path: string) {
  if (path === '/messages/team') return false
  return path.startsWith('/community') || path === '/messages/new' || /^\/messages\/[^/]+$/.test(path)
    || path === '/sessions' || path.startsWith('/service/')
}

/** Apply as a Facilitator or a Container from a Seeker account (approved hosts get everything right away). */
function ApplyLinks({ onDone }: { onDone?: () => void }) {
  const { profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  if (!profile) return null
  const status = (r: 'container' | 'facilitator') => (r === 'container' ? profile.container_status : profile.facilitator_status)
  const go = async (r: 'container' | 'facilitator') => {
    if (status(r) === 'pending') { onDone?.(); navigate('/apply/status'); return }
    setBusy(r); setError('')
    const { data, error: err } = await supabase.rpc('add_role', { p_role: r })
    if (err) { setError('Something went wrong. Please try again, or message the Xanadu team.'); setBusy(''); return }
    await refreshProfile()
    setBusy(''); onDone?.()
    navigate(data === 'setup' ? '/welcome' : '/apply/status', { replace: true })
  }
  const label = (r: 'container' | 'facilitator', name: string) => status(r) === 'pending' ? `Your ${name} application · In review` : busy === r ? '…' : `Apply free as a ${name}`
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-center text-[13px] leading-normal text-subtle">Guide sessions or hold a space? Facilitators and Containers get everything as soon as they’re approved.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!!busy} onClick={() => go('facilitator')} className="min-h-12 rounded-2xl border border-line-2 px-2 text-[13.5px] text-text">{label('facilitator', 'Facilitator')}</button>
        <button type="button" disabled={!!busy} onClick={() => go('container')} className="min-h-12 rounded-2xl border border-line-2 px-2 text-[13.5px] text-text">{label('container', 'Container')}</button>
      </div>
      {error && <p role="alert" className="m-0 text-center text-[13px] text-gold-pale">{error}</p>}
    </div>
  )
}

/** The pop-up a Seeker on the list sees when they reach for something that opens with the doors. */
export function DoorsSheet({ title = 'This opens soon ✦', onClose }: { title?: string; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-navy-deep/75" />
      <div className="xa-page relative flex w-full flex-col gap-4 rounded-t-[26px] border-t border-line bg-navy px-5 pt-5 pb-safe sm:max-w-[430px] lg:rounded-[26px] lg:border lg:pb-5">
        <div className="mx-auto h-1 w-10 rounded-full bg-line-2 lg:hidden" aria-hidden />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold tracking-[0.16em] text-gold-soft uppercase">You’re on the list</span>
          <h2 className="m-0 font-display text-[28px] leading-tight font-medium text-ink">{title}</h2>
          <p className="m-0 text-[14px] leading-normal text-muted">We’re welcoming our founding circle of spaces and guides first, so everything here is personally reviewed. When the doors open, we’ll email you and this will be waiting.</p>
        </div>
        <OpensList />
        <ApplyLinks onDone={onClose} />
        <button type="button" onClick={onClose} className="mb-4 min-h-12 rounded-2xl bg-iri text-[15px] font-semibold text-navy lg:mb-0">Keep exploring</button>
      </div>
    </div>,
    document.body,
  )
}

const OPENS = ['Who’s going to each gathering', 'Reviews from people who went', 'The community near you, and messages', 'One-on-one sessions with reviewed guides']

/** Shown in place of a page that opens with the doors. */
export function DoorsClosed() {
  return (
    <Screen footer={<SeekerTabs />}>
      <Page className="justify-center">
        <div className="flex flex-col gap-5 pt-10">
          <span className="text-xs font-semibold tracking-[0.18em] text-gold-soft uppercase">You’re on the list ✦</span>
          <H1>This opens <Glow>soon</Glow>.</H1>
          <p className="m-0 text-[15px] leading-relaxed text-muted">
            We’re gathering our founding circle of spaces and guides first, so everything you meet here is personally reviewed.
            When the doors open, we’ll email you and this will be waiting.
          </p>
          <OpensList />
          <div className="flex flex-col gap-2">
            <Link to="/calendar" className="flex min-h-[52px] items-center justify-center rounded-2xl bg-iri text-[15px] font-semibold text-navy no-underline">See what’s on in Gatherings</Link>
            <Link to="/you" className="flex min-h-12 items-center justify-center rounded-2xl border border-line-2 text-[15px] text-text no-underline">Design your way of living</Link>
            <Link to="/messages/team" className="pt-1 text-center text-[13px] text-gold-soft no-underline">Questions? Message the Xanadu team ›</Link>
          </div>
          <ApplyLinks />
        </div>
      </Page>
    </Screen>
  )
}

function OpensList() {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 rounded-[18px] bg-surface p-4 text-[14px] text-text">
      {OPENS.map((o) => <li key={o} className="flex gap-2"><span className="text-gold-soft">✦</span>{o}</li>)}
    </ul>
  )
}

/** The card at the top of Discover while a Seeker is on the list. */
export function OnTheList() {
  const { profile, access } = useAuth()
  if (!profile || profile.role !== 'seeker' || access) return null
  return (
    <Link to="/you" className="ring-iri flex flex-col gap-1.5 rounded-[20px] bg-surface p-4 text-text no-underline">
      <span className="text-xs font-semibold tracking-[0.16em] text-gold-soft uppercase">You’re on the list ✦</span>
      <span className="font-display text-[22px] leading-tight text-ink">Your place is held.</span>
      <span className="text-[13px] leading-normal text-subtle">
        Explore Gatherings and design your way of living now. Reviews, who’s going and the community open with the doors, and we’ll email you.
      </span>
    </Link>
  )
}

/** In place of a section that opens with the doors (reviews): tap for the pop-up. */
export function OpensWithDoors({ what }: { what: string }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
      <span className="font-display text-[20px] leading-tight text-ink">{what}</span>
      <span className="text-[13px] leading-normal text-subtle">Opens when Xanadu opens its doors to you. You’re on the list, and we’ll email you.</span>
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 self-start text-[13px] text-gold-pale underline-offset-2 hover:underline">{`See ${what.toLowerCase()}`}</button>
      {open && <DoorsSheet title={`${what} opens soon ✦`} onClose={() => setOpen(false)} />}
    </section>
  )
}

/** "Who's going" for a Seeker on the list: the buttons are there, and tapping them explains the doors. */
export function OnListGoing({ over }: { over: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-[22px] leading-tight text-ink">{over ? 'Who went' : 'Who’s going'}</span>
        <span className="text-[13px] text-subtle">{over ? 'See who went and what they thought.' : 'Say you’re going and see who else will be there.'}</span>
      </div>
      {!over && <button type="button" onClick={() => setOpen(true)} className="min-h-12 rounded-2xl bg-iri text-[15px] font-semibold text-navy">I’m going</button>}
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 text-[13px] text-gold-pale underline-offset-2 hover:underline">{over ? 'See who went and reviews' : 'See who’s going'}</button>
      {open && <DoorsSheet title={over ? 'Who went and reviews open soon ✦' : 'Who’s going opens soon ✦'} onClose={() => setOpen(false)} />}
    </section>
  )
}
