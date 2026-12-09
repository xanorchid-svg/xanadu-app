import { inputCls } from './ui'

/** How a gathering repeats (Xan, Dec 9, 2026). Every date becomes its own listing, kept 3 months ahead. */
export type Repeat = { freq: '' | 'weekly' | 'biweekly' | 'monthly_date' | 'monthly_weekday'; weekdays: number[]; ends: 'never' | 'date' | 'count'; ends_on: string; count: string }
export const NO_REPEAT: Repeat = { freq: '', weekdays: [], ends: 'never', ends_on: '', count: '' }

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
/** ISO weekday (1 = Monday) of a yyyy-mm-dd date */
const isoDay = (iso: string) => { const d = new Date(`${iso}T12:00:00`); return ((d.getDay() + 6) % 7) + 1 }

/** What to send to create_event_series, or null when it doesn't repeat. */
export function repeatArgs(r: Repeat) {
  if (!r.freq) return null
  return {
    p_freq: r.freq,
    p_weekdays: r.freq === 'weekly' || r.freq === 'biweekly' ? r.weekdays : [],
    p_ends_on: r.ends === 'date' && r.ends_on ? r.ends_on : null,
    p_count: r.ends === 'count' && Number(r.count) > 0 ? Math.min(200, Math.round(Number(r.count))) : null,
  }
}

export default function RepeatPicker({ value: r, onChange, start }: { value: Repeat; onChange: (r: Repeat) => void; start: string | null }) {
  const day = start ? isoDay(start) : 0
  const dom = start ? Number(start.slice(8, 10)) : 0
  const nth = dom ? Math.ceil(dom / 7) : 0
  const set = (p: Partial<Repeat>) => onChange({ ...r, ...p })
  const pickFreq = (freq: Repeat['freq']) => set({ freq, weekdays: (freq === 'weekly' || freq === 'biweekly') && day ? (r.weekdays.length ? r.weekdays : [day]) : r.weekdays })
  const toggle = (n: number) => set({ weekdays: r.weekdays.includes(n) ? r.weekdays.filter((x) => x !== n || n === day) : [...r.weekdays, n].sort() })
  const pill = (on: boolean) => `min-h-9 rounded-full px-3 text-[13px] ${on ? 'bg-iri font-semibold text-navy' : 'border border-line-2 text-muted'}`
  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] text-muted">Repeats</span>
        <select value={r.freq} onChange={(e) => pickFreq(e.target.value as Repeat['freq'])} className={`${inputCls} px-3 text-sm`}>
          <option value="">Doesn’t repeat</option>
          <option value="weekly">Every week</option>
          <option value="biweekly">Every 2 weeks</option>
          <option value="monthly_date" disabled={!start}>{start ? `Every month on the ${ord(dom)}` : 'Every month on the same date'}</option>
          <option value="monthly_weekday" disabled={!start || nth > 4}>{start ? `Every month on the ${ord(nth)} ${DAY_NAMES[day - 1]}` : 'Every month on the same weekday'}</option>
        </select>
      </label>
      {(r.freq === 'weekly' || r.freq === 'biweekly') && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="On these days">
          {DAYS.map((label, i) => <button key={label} type="button" aria-pressed={r.weekdays.includes(i + 1)} onClick={() => toggle(i + 1)} className={pill(r.weekdays.includes(i + 1))}>{label}</button>)}
        </div>
      )}
      {r.freq && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Ends</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => set({ ends: 'never' })} className={pill(r.ends === 'never')}>Keeps going</button>
            <button type="button" onClick={() => set({ ends: 'date' })} className={pill(r.ends === 'date')}>On a date</button>
            <button type="button" onClick={() => set({ ends: 'count' })} className={pill(r.ends === 'count')}>After a number of times</button>
          </div>
          {r.ends === 'date' && <input type="date" value={r.ends_on} min={start ?? undefined} onChange={(e) => set({ ends_on: e.target.value })} aria-label="Last date" className={`${inputCls} px-3 text-sm [color-scheme:dark]`} />}
          {r.ends === 'count' && <input type="number" inputMode="numeric" min={2} max={200} value={r.count} onChange={(e) => set({ count: e.target.value })} placeholder="e.g. 8" aria-label="How many times" className={`${inputCls} px-3 text-sm`} />}
          <span className="text-[12px] text-faint">Each date shows on the calendar, three months ahead at a time.</span>
        </div>
      )}
    </div>
  )
}
