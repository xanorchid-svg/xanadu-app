import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CONTACT_EMAIL } from '../data'

const UPDATED = 'December 8, 2026'

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="xa-page h-full overflow-y-auto bg-navy">
      <div className="flex flex-col gap-5 px-5 pt-safe pb-12">
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} className="min-h-10 self-start text-[13px] text-gold-soft">‹ Back</button>
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-display text-[34px] leading-[1.05] font-medium text-ink">{title}</h1>
          <span className="text-xs text-subtle">{`Last updated ${UPDATED}`}</span>
        </div>
        <div className="flex flex-col gap-4 text-[15px] leading-relaxed text-muted [&_h2]:m-0 [&_h2]:mt-2 [&_h2]:font-display [&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:text-ink [&_p]:m-0 [&_ul]:m-0 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
          {children}
        </div>
        <p className="m-0 text-[13px] text-subtle">Questions? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </div>
    </div>
  )
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>Xanadu ("we") connects Seekers with retreat spaces (Containers) and guides (Facilitators). This policy explains what we collect, why, and the choices you have.</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> your email address and, if you sign in with Google or Apple, your name (and, with Google, your profile photo) from that account. With Apple you can choose to hide your email; we then receive a private relay address.</li>
        <li><b>Profile details you add:</b> name, photo, region, practices, what you're seeking, and for hosts, space or practice details, trainings, references and offerings.</li>
        <li><b>Messages</b> you send to other members or to the Xanadu team.</li>
        <li><b>Your location</b>, only if you tap Use my location or Near me. It's used on your device to show what's close by on the map and calendar. It isn't saved by Xanadu and is never shown to other members.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To run your account and show your profile to other members as you've chosen.</li>
        <li>To match Seekers with spaces and experiences. An AI model reads what you write about what you're seeking and finds the best fits. This runs on our own systems; your words are not sold or used to advertise to you.</li>
        <li>To review host applications. AI may help, but a person makes every decision.</li>
        <li>To keep Xanadu safe, including acting on reports and blocks.</li>
      </ul>
      <h2>Who we share it with</h2>
      <p>We don't sell your information. We use trusted providers to run the app: Supabase (database, sign-in and storage), Vercel (hosting), and Google or Apple if you choose to sign in with them. They process data only to provide their service to us.</p>
      <h2>Listings and recommendations</h2>
      <p>The Gatherings calendar and local recommendations include details about organizers, spaces and businesses (names, what they offer, where, and public links). Event listings also show the organizer's contact details (such as a phone or WhatsApp number, or an email) as they appear on the event's flyer or public post, so you know who to reach out to and can contact the organizer directly. Anyone listed can ask us to see, correct or remove their details at {CONTACT_EMAIL}.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Edit your profile at any time from the app.</li>
        <li>Turn location off any time in your phone or browser settings.</li>
        <li>Block or report any member.</li>
        <li>Delete your account and all your data yourself, any time, from your profile (Delete my account). It happens straight away and can't be undone. You can also email us and we'll do it for you.</li>
      </ul>
      <h2>Changes</h2>
      <p>If we change this policy, we'll update the date above and tell you in the app when the change matters.</p>
    </LegalPage>
  )
}

export function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>By using Xanadu, including browsing Gatherings, or by creating an account, you agree to these terms.</p>
      <h2>Who can use Xanadu</h2>
      <p>You must be 18 or older and give accurate information about yourself, your space or your practice.</p>
      <h2>Hosts</h2>
      <ul>
        <li>Containers and Facilitators are independent. They are responsible for their spaces, offerings, safety, permits and insurance.</li>
        <li>Hosts agree to hold space with care and honesty and to make no medical claims or guaranteed outcomes.</li>
        <li>Xanadu reviews hosts before they're listed but does not guarantee any space, offering or person.</li>
      </ul>
      <h2>Community and messages</h2>
      <ul>
        <li>Be kind. No harassment, hate, spam, or pressure of any kind.</li>
        <li>Meet in public and use your own judgment when meeting people from the app.</li>
        <li>We may remove content or accounts that break these terms.</li>
      </ul>
      <h2>Gatherings and community listings</h2>
      <ul>
        <li>The Gatherings calendar lists events run by independent organizers, spaces and studios. Most listings are gathered from what organizers share publicly or in Nosara community groups, or are submitted by the community. Unless a listing says it is from a verified host, Xanadu has not reviewed the organizer or the event.</li>
        <li>Xanadu does not run, host or supervise these events and is not a party to anything you arrange with an organizer. Organizers are responsible for their events, safety, permits, prices and refunds.</li>
        <li>Dates, times, prices and details can change or be wrong. Check with the organizer before you go.</li>
        <li>You take part at your own risk and use your own judgment, especially for physical, emotional, ceremonial or intimate practices.</li>
        <li>Organizers: if a listing is yours and you'd like it corrected, claimed or removed, use the link on the event page or write to {CONTACT_EMAIL}. We act on requests promptly.</li>
        <li>Flyers and photos belong to their owners and are shown to promote their events. Owners can ask us to take them down at any time.</li>
      </ul>
      <h2>Local recommendations</h2>
      <ul>
        <li>"Looking for something else?" shows people and businesses the Nosara community has recommended. It reflects what community members said, not an endorsement or review by Xanadu.</li>
        <li>Where a recommendation includes a phone number, WhatsApp, email or website that the business or person shares publicly, we show it so you can contact them directly.</li>
        <li>If you're listed and want your listing changed or removed, write to {CONTACT_EMAIL}.</li>
      </ul>
      <h2>Volunteer exchanges and bookings</h2>
      <p>Arrangements are between you and the host. Agree on hours, stay and expectations in writing before you travel.</p>
      <h2>Wellbeing</h2>
      <p>Nothing on Xanadu is medical advice. Talk to a doctor before any practice that could affect your health.</p>
      <h2>Liability</h2>
      <p>Xanadu is provided "as is". To the extent the law allows, we aren't liable for what happens at spaces or experiences found through the app.</p>
      <h2>Changes</h2>
      <p>We may update these terms. If you keep using Xanadu after a change, you accept the new terms.</p>
    </LegalPage>
  )
}
