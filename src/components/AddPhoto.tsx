import { useState } from 'react'
import { AvatarPicker } from './edit'
import { Screen } from './ui'
import { useAuth } from '../auth'
import { uploadPhotos } from '../store'
import { friendlyError } from '../lib/supabase'

/** Everyone on Xanadu has a photo (Xan, Dec 9, 2026). Members who joined without one add it here before going on. */
export default function AddPhoto() {
  const { session, profile, updateProfile, signOut } = useAuth()
  const [photo, setPhoto] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const host = profile?.container_status === 'approved' || profile?.container_status === 'pending'
  const save = async () => {
    if (!photo || busy) return
    setBusy(true); setError('')
    try {
      const [url] = await uploadPhotos(session!.user.id, [photo])
      const err = await updateProfile({ photo_url: url })
      if (err) { setError(friendlyError(err)); setBusy(false) }
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Screen>
      <div className="flex flex-col items-center gap-5 px-6 pt-safe pb-10 text-center">
        <h1 className="m-0 mt-10 font-display text-[32px] font-medium leading-tight text-ink">Add your photo</h1>
        <p className="m-0 max-w-[340px] text-[15px] leading-relaxed text-muted">
          {host ? 'Everyone on Xanadu has a face or a logo. Add a photo of you or your space to continue.' : 'Everyone on Xanadu has a face. Add a photo of you to continue.'}
        </p>
        <AvatarPicker photo={photo} onChange={setPhoto} size={132} label="Add a photo" />
        {error && <p role="alert" className="m-0 text-[13px] text-gold-pale">{error}</p>}
        <button type="button" onClick={save} disabled={!photo || busy} className="min-h-[54px] w-full max-w-[340px] rounded-2xl bg-iri text-[15px] font-semibold text-navy disabled:opacity-50">{busy ? 'Saving…' : 'Continue'}</button>
        <button type="button" onClick={signOut} className="min-h-10 text-[13px] text-subtle">Sign out</button>
      </div>
    </Screen>
  )
}
