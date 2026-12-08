/**
 * Shared constants. Live data (spaces, offerings, saved items) comes from Supabase via src/store.ts.
 */

/** What a Seeker can say they're seeking (sign-up and profile). */
export const SEEKER_ALIGN = ['Yoga', 'Breathwork', 'Meditation', 'Sound', 'Music', 'Ecstatic dance', 'Acro', 'Kirtan', 'Bodywork & therapy', 'Family constellations', 'Trainings', "Women's retreats", "Men's retreats", 'Community gatherings', 'Permaculture', 'Residencies'] // 'Recovery programs' paused (Dec 5, 2026)

/**
 * Way of living. Seekers say how they want to take part; spaces say what they welcome.
 * The same words are stored on both sides (profiles.lifestyle, spaces.lifestyle) so matching can pair them up.
 * Xanadu is the hub for all of it: one class, regular sessions, a stay of any length, or making it home.
 * Live offerings that are drop-ins also count as "A class or session" in matching.
 */
export const STAYS = ['A class or session', 'Weekly or monthly sessions', 'A weekend', '1–3 weeks', 'A month or more', 'A season', 'Community living'] as const
export const WORK_STYLES = ['Work remotely', 'Volunteer exchange', 'Just be, no work'] as const
/** How an offering's format reads to members ('Drop-in' is stored, 'Class or session' is shown). */
export const formatLabel = (f: string) => (f === 'Drop-in' ? 'Class or session' : f)

/** Landscapes (beach, jungle, mountains...) are paused everywhere while Xanadu is only in Nosara (Xan, Dec 8, 2026). Set true when it grows. */
export const SHOW_LANDSCAPES = false
export const LANDSCAPES = ['Beach', 'Ocean', 'Jungle', 'Mountains', 'Desert', 'Forest', 'Countryside', 'Town', 'City'] as const

/** Each landscape picks up one colour from the logo's iridescence. */
export const LANDSCAPE_HUE: Record<string, string> = {
  Beach: '#E6CDA6', Ocean: '#7FB3C2', Jungle: '#86A06A', Mountains: '#8C95C9', Desert: '#D9A67E',
  Forest: '#6E9A7E', Countryside: '#B7B470', Town: '#C8A0C4', City: '#A58BD6',
}

export type Role = 'Seeker' | 'Container' | 'Facilitator'

export const PRACTICES = [
  'Yoga', 'Breathwork', 'Meditation', 'Sound', 'Ecstatic dance', 'Kirtan', 'Bodywork & therapy', 'Trainings', "Women's", "Men's",
  'Residencies',
  // 'Recovery programs' is paused for now (Xan, Dec 5, 2026)
] as const

/**
 * Destinations hosts choose from (they can also type another country).
 * Regions are suggestions for the state, province or island field; hosts can type any.
 */
export const DESTINATIONS: { country: string; regions: string[] }[] = [
  { country: 'Costa Rica', regions: ['Guanacaste', 'Puntarenas', 'Limón', 'San José'] },
  { country: 'United States', regions: ['California', 'Colorado', 'Hawaii', 'New Mexico'] },
  { country: 'Indonesia', regions: ['Bali'] },
  { country: 'Peru', regions: ['Sacred Valley', 'Cusco', 'Lima'] },
  { country: 'Argentina', regions: ['Buenos Aires', 'Patagonia', 'Mendoza'] },
  { country: 'Portugal', regions: ['Lisbon', 'Algarve', 'Sintra', 'Madeira'] },
  { country: 'Mexico', regions: ['Oaxaca', 'Tulum', 'Baja California Sur'] },
]

/** "Ubud, Bali, Indonesia" · "Boulder, Colorado" (US states stand on their own) · "Nosara, Costa Rica" */
export function placeLabel(p: { town?: string; region?: string; country?: string }) {
  const town = p.town?.trim(), region = p.region?.trim(), country = p.country?.trim()
  const parts = [town, region, region && country === 'United States' ? '' : country].filter(Boolean) as string[]
  return parts.filter((x, i) => parts.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(', ')
}

export const CONTACT_EMAIL = 'networkxanadu@gmail.com'

export const ROLE_HOME: Record<Role, string> = {
  Seeker: '/discover',
  Container: '/container',
  Facilitator: '/facilitator',
}
