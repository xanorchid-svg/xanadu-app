import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { Glow, H1, Page, Screen, SeekerTabs } from './ui'

/**
 * The sessions gate (Dec 5, 2026). Every member can say they're going, see who's going, read and leave reviews,
 * join Community and message. Only one-on-one sessions are "coming soon" until the Xanadu team opens them in the
 * console (Settings -> One-on-one sessions), once Facilitators are on Xanadu offering their services.
 * Approved Containers and Facilitators, and the team, can always see them. The database enforces the same rule
 * (public.sessions_access, my_access()).
 */

/** Pages that wait for sessions to open. */
export function waitsForDoors(path: string) {
  return path === '/sessions' || path.startsWith('/service/')
}

/** Apply as a Facilitator from a Seeker account. */
function ApplyAsFacilitator() {
  const { profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!profile) return null
  const pending = profile.facilitator_status === 'pending'
  const go = async () => {
    if (pending) { navigate('/apply/status'); return }
    setBusy(true); setError('')
    const { data, error: err } = await supabase.rpc('add_role', { p_role: 'facilitator' })
    if (err) { setError('Something went wrong. Please try again, or message the Xanadu team.'); setBusy(false); return }
    await refreshProfile()
    navigate(data === 'setup' ? '/welcome' : '/apply/status', { replace: true })
  }
  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
      <span className="font-display text-[22px] leading-tight text-ink">Want to offer a session?</span>
      <span className="text-[13px] leading-normal text-subtle">Apply as a Facilitator: tell us what you hold (one-on-one sessions, classes or retreats) and how to reach you. Applying is free, and every guide is personally reviewed.</span>
      <button type="button" disabled={busy} onClick={go} className="mt-1 min-h-12 rounded-2xl bg-iri text-[15px] font-semibold text-navy">
        {pending ? 'Your application · In review' : busy ? '…' : 'Apply as a Facilitator'}
      </button>
      {error && <p role="alert" className="m-0 text-[13px] text-gold-pale">{error}</p>}
    </div>
  )
}

/** Shown in place of the Sessions pages until they open. */
export function DoorsClosed() {
  return (
    <Screen footer={<SeekerTabs />}>
      <Page className="justify-center">
        <div className="flex flex-col gap-5 pt-10">
          <span className="text-xs font-semibold tracking-[0.18em] text-gold-soft uppercase">Coming soon ✦</span>
          <H1>One-on-one <Glow>sessions</Glow>.</H1>
          <p className="m-0 text-[15px] leading-relaxed text-muted">
            Bodywork, guidance, private classes and more, with guides Xanadu has personally reviewed. We’re welcoming our
            first Facilitators now, and we’ll let you know once sessions are live.
          </p>
          <ApplyAsFacilitator />
          <div className="flex flex-col gap-2">
            <Link to="/calendar" className="flex min-h-12 items-center justify-center rounded-2xl border border-line-2 text-[15px] text-text no-underline">See what’s on this week</Link>
            <Link to="/messages/team" className="pt-1 text-center text-[13px] text-gold-soft no-underline">Questions? Message the Xanadu team ›</Link>
          </div>
        </div>
      </Page>
    </Screen>
  )
}

/** The welcome card at the top of Discover: start with the gatherings. */
export function OnTheList() {
  const { profile, access } = useAuth()
  if (!profile || profile.role !== 'seeker' || access) return null
  return (
    <Link to="/calendar" className="ring-iri flex flex-col gap-1.5 rounded-[20px] bg-surface p-4 text-text no-underline">
      <span className="text-xs font-semibold tracking-[0.16em] text-gold-soft uppercase">Welcome to Xanadu ✦</span>
      <span className="font-display text-[22px] leading-tight text-ink">Find your gathering this week.</span>
      <span className="text-[13px] leading-normal text-subtle">
        Say you’re going, see who else will be there, and read what people thought. One-on-one sessions are coming soon. <span className="text-gold-soft">See what’s on ›</span>
      </span>
    </Link>
  )
}
