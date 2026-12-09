import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth'
import './index.css'
import { registerSW } from 'virtual:pwa-register'
import { isNative } from './lib/native'

// Phones pick up new versions on their own: check whenever Xanadu is opened or comes back to the front,
// and reload into the new version as soon as it's ready (the iPhone app updates through the App Store instead).
if (!isNative && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) }
      document.addEventListener('visibilitychange', check)
      setInterval(check, 30 * 60 * 1000)
    },
  })
}

// Safety net: if this phone is running an old saved copy, clear the saved copy and reload into the live version.
// Runs on open and whenever Xanadu comes back to the front. Leaves the service worker (and notifications) in place.
declare const __BUILD_ID__: string
async function freshen() {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return
    const { id } = (await r.json()) as { id?: string }
    if (!id || id === __BUILD_ID__) return
    const key = `xa-freshened-${id}`
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
    const reg = await navigator.serviceWorker?.getRegistration?.()
    await reg?.update().catch(() => {})
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
    window.location.reload()
  } catch { /* offline or private mode: try again next time */ }
}
if (!isNative) {
  freshen()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') freshen() })
}

// Don't restore the old scroll position on refresh; pages always open at the top
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
window.scrollTo(0, 0)

// Keep the screen locked at 100%: iOS Safari ignores user-scalable=no, so block pinch gestures directly
const noZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', noZoom)
document.addEventListener('gesturechange', noZoom)
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
