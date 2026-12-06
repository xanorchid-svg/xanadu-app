import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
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

/** A small note in place of a section that opens with the doors (who's going, reviews). */
export function OpensWithDoors({ what }: { what: string }) {
  return (
    <section className="flex flex-col gap-1 rounded-[20px] bg-surface p-4">
      <span className="font-display text-[20px] leading-tight text-ink">{what}</span>
      <span className="text-[13px] leading-normal text-subtle">Opens when Xanadu opens its doors to you. You’re on the list, and we’ll email you.</span>
    </section>
  )
}
