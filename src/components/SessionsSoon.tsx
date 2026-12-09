import { Link } from 'react-router-dom'
import { useAuth } from '../auth'

/**
 * One-on-one sessions are paused for Seekers (Dec 8, 2026) until Facilitators post theirs.
 * "Post yours" takes a Facilitator to their sessions, and anyone else to the Facilitator application.
 */
export function PostYours({ className = '' }: { className?: string }) {
  const { profile } = useAuth()
  const cls = `font-semibold text-gold-soft no-underline ${className}`
  return profile?.role === 'facilitator'
    ? <Link to="/facilitator/sessions" className={cls}>Post yours ›</Link>
    : <a href="https://dreamxanadu.com/apply/facilitator" target="_blank" rel="noreferrer noopener" className={cls}>Post yours ›</a>
}

export default function SessionsSoon() {
  return (
    <div className="flex flex-col gap-0.5 rounded-[18px] bg-surface px-4 py-3.5">
      <span className="text-[15px] font-semibold text-ink">One-on-one sessions <span className="ml-1 align-middle text-[11px] font-semibold tracking-[0.14em] text-gold-soft uppercase">Coming soon</span></span>
      <span className="text-[13px] text-subtle">Bodywork, guidance, private classes and more. Offer sessions? <PostYours /></span>
    </div>
  )
}
