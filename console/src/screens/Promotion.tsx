import { useState } from 'react'
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { useToast } from '../parts'
import { Button, Card, PageTitle } from '../ui'

// Promotion → Messages: ready-to-send WhatsApp messages in Xan's voice (Dec 2026).
// Words between *stars* show as bold in WhatsApp. Edit a message here before sending; edits aren't saved.
type Message = { key: string; title: string; where: string; body: string }

const MESSAGES: Message[] = [
  {
    key: 'intro',
    title: 'Introducing Xanadu',
    where: 'Post first in each community group, before any gathering posts.',
    body: `Hi everyone! I'd love to introduce you to *Xanadu* ✨

It's a new home for the community, and it's finally live here in Nosara. Xanadu is built around trust: every guide and every space is personally reviewed before they join, so you always know who's holding you.

_xa·na·du: an idyllic place of great beauty._ That's the whole idea: helping you build your own idyllic paradise, aligned to you, and the people and places that help you get there.

It brings together three kinds of people:

• *Seekers*, looking for a class, a circle, a retreat or a new way of living
• *Facilitators*, the guides who hold them
• *Containers*, the spaces they're held in

Right now you can see gatherings around Nosara in one calendar (dance, breathwork, sound, women's circles, retreats and more), no account needed: dreamxanadu.com/gatherings

If you'd like to add or claim your gathering, please do so on the site: dreamxanadu.com/list-your-gathering. We're here to help you connect with the right people, so message me (Xan) if you have any questions.

Create a free account to see personal reviews, build your alignment, and connect with others in the community. Applying is free too if you guide or hold a space. Come find your "xanadu" ✨

Please share this with anyone you think would love Xanadu: a facilitator you love, a friend, or a space that should be on it. Together, we grow 🤍`,
  },
  {
    key: 'intro-medium',
    title: 'Introducing Xanadu (medium)',
    where: 'Same message, chat-sized. Use it where long posts get skipped.',
    body: `Hi everyone, it's Xan!

I'd love to introduce you to *Xanadu*, a home for building your own idyllic paradise, aligned to you, here in Nosara ✨

It starts with selected gatherings around town in one place: circles, dance, sound, retreats, family & kids, yoga and more.
www.dreamxanadu.com/gatherings

Sign up as a seeker, or apply as a facilitator or container, to find the gatherings and services aligned to you and get the most out of Xanadu:

*Seekers:* save gatherings, see who's going, read real reviews and build your alignment.

*Facilitators:* share your classes and retreats, post your one-on-one services and grow your community.

*Containers (spaces):* list your space and gatherings and connect with aligned guides.

Xanadu is built on trust. Every facilitator and container is personally reviewed, and reviews are built by the community.

You can join or apply right from that page, and message me with any questions. We grow together 🤍`,
  },
]

const TABS = [{ key: 'messages', label: 'Messages' }] as const

export default function Promotion() {
  const { tab } = useParams()
  if (!tab) return <Navigate to="/promotion/messages" replace />
  return (
    <div className="xa-page">
      <PageTitle eyebrow="Promotion" title="Messages" />
      <p className="-mt-3 mb-5 max-w-2xl text-[14px] text-subtle">Ready to send from the Xanadu WhatsApp number. Copy one, or open it straight in WhatsApp and pick the chat or group.</p>
      <div role="tablist" className="mb-6 flex gap-1.5">
        {TABS.map((t) => (
          <NavLink key={t.key} to={`/promotion/${t.key}`} role="tab"
            className={({ isActive }) => `inline-flex h-9 items-center rounded-full px-4 text-[13.5px] font-semibold no-underline ${isActive ? 'bg-iri text-navy' : 'bg-surface/70 text-subtle ring-1 ring-line hover:text-text'}`}>
            {t.label}
          </NavLink>
        ))}
      </div>
      <div className="grid gap-5">
        {MESSAGES.map((m) => <MessageCard key={m.key} m={m} />)}
      </div>
    </div>
  )
}

function MessageCard({ m }: { m: Message }) {
  const toast = useToast()
  const [text, setText] = useState(m.body)
  const edited = text !== m.body
  async function copy() {
    try { await navigator.clipboard.writeText(text); toast.show('Copied. Paste it into WhatsApp.') }
    catch { toast.show('Could not copy') }
  }
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-[22px] text-ink">{m.title}</h2>
          <p className="mt-0.5 text-[13px] text-faint">{m.where}</p>
        </div>
        {edited && <button onClick={() => setText(m.body)} className="text-[13px] font-semibold text-gold-soft">Undo my edits</button>}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(24, text.split('\n').length + 2)}
        className="w-full resize-y rounded-xl bg-navy-deep/60 p-4 text-[14.5px] leading-relaxed text-text ring-1 ring-line focus:outline-none focus:ring-gold-soft"
        aria-label={`${m.title} message`} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={copy}>Copy message</Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
          className="inline-flex h-11 items-center justify-center rounded-full bg-surface-2 px-5 text-[14px] font-semibold text-text no-underline ring-1 ring-line-2 hover:bg-surface">
          Open in WhatsApp
        </a>
      </div>
      <p className="mt-3 text-[12px] text-faint">Words between *stars* show in bold in WhatsApp, and _underscores_ in italics.</p>
    </Card>
  )
}
