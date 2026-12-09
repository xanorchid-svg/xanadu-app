import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import type { Role } from './data'
import AddPhoto from './components/AddPhoto'
import { DoorsClosed, waitsForDoors } from './components/Doors'

export type DbRole = 'seeker' | 'container' | 'facilitator'
export type Training = { title: string; school: string; year: string }

/** One row of public.profiles */
export type Profile = {
  id: string
  role: DbRole
  status: 'active' | 'pending' | 'approved' | 'declined'
  onboarded: boolean
  name: string
  photo_url: string
  town: string
  region: string
  practices: string[]
  about: string
  languages: string
  trainings: Training[]
  prefs: string[]
  notify: boolean
  launch_notify: boolean
  chart_early: boolean
  open_to_spaces: boolean
  community_visible: boolean
  seeking: string
  lifestyle: string[]
  heard_from: string
  email_messages: boolean
  /** each hosting role's own review status; null = never applied */
  container_status: 'pending' | 'approved' | 'declined' | null
  facilitator_status: 'pending' | 'approved' | 'declined' | null
  /** set while the member is setting up an extra role (so they can cancel back) */
  prev_role: DbRole | null
  /** the team's note when it asked for changes to that role's application (null otherwise) */
  container_changes: string | null
  facilitator_changes: string | null
  /** false until the member has seen the one-time welcome screen after that role was approved */
  container_welcomed: boolean
  facilitator_welcomed: boolean
}

/** Where a hosting role stands: in review (with or without a change note), declined, or approved. */
export function hostState(p: Profile, r: 'container' | 'facilitator' = p.role === 'facilitator' ? 'facilitator' : 'container') {
  const status = r === 'container' ? p.container_status : p.facilitator_status
  const note = r === 'container' ? p.container_changes : p.facilitator_changes
  const welcomed = r === 'container' ? p.container_welcomed : p.facilitator_welcomed
  return { status, note, welcomed: welcomed !== false }
}

export const toDbRole = (r: Role): DbRole => r.toLowerCase() as DbRole
export const toRole = (r: DbRole): Role => (r === 'seeker' ? 'Seeker' : r === 'container' ? 'Container' : 'Facilitator')
export const HOME: Record<DbRole, string> = { seeker: '/discover', container: '/container', facilitator: '/facilitator' }

type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** full access: Xanadu's doors are open, or this member is an approved host or on the team. Seekers wait "on the list" until then. */
  access: boolean
  refreshProfile: () => Promise<Profile | null>
  updateProfile: (patch: Partial<Profile>) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

async function fetchProfile(userId: string): Promise<Profile | null> {
  // the profile row is created by a database trigger at sign-up; retry briefly in case it's a moment behind
  for (let i = 0; i < 4; i++) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (data) return data as Profile
    await new Promise((r) => setTimeout(r, 400))
  }
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [access, setAccess] = useState(false)

  const checkAccess = useCallback(async (signedIn: boolean) => {
    if (!signedIn) { setAccess(false); return }
    const { data } = await supabase.rpc('my_access')
    setAccess(data === true)
  }, [])

  const load = useCallback(async (s: Session | null) => {
    setSession(s)
    const [p] = await Promise.all([s ? fetchProfile(s.user.id) : Promise.resolve(null), checkAccess(!!s)])
    setProfile(p)
    setLoading(false)
  }, [checkAccess])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') { setLoading(true); load(s) }
      else setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const refreshProfile = useCallback(async () => {
    if (!session) return null
    const [p] = await Promise.all([fetchProfile(session.user.id), checkAccess(true)])
    setProfile(p)
    return p
  }, [session, checkAccess])

  const updateProfile = useCallback(async (patch: Partial<Profile>) => {
    if (!session) return 'You are signed out. Please sign in again.'
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', session.user.id).select('*').single()
    if (error) return error.message
    setProfile(data as Profile)
    return null
  }, [session])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }, [])

  return <AuthContext.Provider value={{ session, profile, loading, access, refreshProfile, updateProfile, signOut }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export function Loading({ label = 'Opening Xanadu…' }: { label?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-navy">
      <img decoding="async" src="/xanadu-mark.webp" alt="" className="h-20 w-auto animate-pulse opacity-80" />
      <span className="text-sm text-subtle">{label}</span>
    </div>
  )
}

/** Remembers the page a signed-out member opened (e.g. a shared space link) so sign-in can take them back to it. */
const RETURN_KEY = 'xa-return-to'
export function rememberReturn(path: string) { try { sessionStorage.setItem(RETURN_KEY, path) } catch { /* private mode */ } }
/** Where to go after sign-in: the remembered page, else the member's home. */
export function takeReturn(fallback: string) {
  try {
    const p = sessionStorage.getItem(RETURN_KEY)
    sessionStorage.removeItem(RETURN_KEY)
    if (p && p.startsWith('/') && !p.startsWith('//')) return p
  } catch { /* private mode */ }
  return fallback
}

/** Guards a page: must be signed in, set up, and the right kind of member. */
export function RequireRole({ role, children, guests = false }: { role: DbRole | 'any'; children: ReactNode; guests?: boolean }) {
  const { session, profile, loading, access } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  // the Calendar and event pages are open to visitors without an account; everything else asks them to sign in
  if (!session && guests) return <>{children}</>
  if (!session) { rememberReturn(location.pathname + location.search); return <Navigate to="/?mode=signin" replace /> }
  if (!profile) return <Loading label="Setting up your account…" />
  if (!profile.onboarded) return <Navigate to="/welcome" replace />
  // everyone has a photo: members who joined without one (e.g. on the website) add it first
  if (!profile.photo_url) return <AddPhoto />
  if (role !== 'any' && profile.role !== role) return <Navigate to={HOME[profile.role]} replace />
  // On the list: until the doors open, a Seeker's Community, member messages and one-on-one sessions wait
  if (profile.role === 'seeker' && !access && waitsForDoors(location.pathname)) return <DoorsClosed />
  // Trust first: a Container or Facilitator can't use any hosting part of Xanadu until the team has personally
  // reviewed and approved them. Until then the review page is all they see (plus their thread with the team,
  // and their application form when the team asks for changes). After approval, a one-time welcome screen.
  if (profile.role !== 'seeker') {
    const path = location.pathname
    const { status, welcomed } = hostState(profile)
    if (status !== 'approved') {
      if (!['/apply/status', '/apply/update', '/messages/team'].includes(path)) return <Navigate to="/apply/status" replace />
    } else if (!welcomed && path !== '/welcome-in') {
      return <Navigate to="/welcome-in" replace />
    }
  }
  return <>{children}</>
}
