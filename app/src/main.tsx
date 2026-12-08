import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './ui/theme.css'
import App from './ui/App'
import { listExpenses, listGroups, listMembers, listSettlements, repo } from './data/repo'
import { startSync } from './data/syncService'
import { requestPersistentStorage } from './data/persist'
import { loadSettings } from './ui/settings/settingsStore'
import { clearPin } from './ui/lock/lockStore'
import { listenForInstall } from './ui/install/installState'

loadSettings().catch((err: unknown) => {
  // IndexedDB unavailable: keep the boot/default settings (already applied) and carry on.
  console.error('Failed to load settings', err)
})

// A "forgot PIN" sign-in with Dropbox comes back here: proving the account removes the PIN.
startSync((r) => { if (r.ok && r.purpose === 'pinReset') void clearPin() })

// Keep the browser's install event for our own "Install the app" buttons (it fires early).
listenForInstall()

// Ask the browser not to evict our local data on its own (best effort, silent).
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV) {
  // Dev-only hook so e2e tests can seed and inspect data.
  (window as unknown as { __hesba: unknown }).__hesba = { repo, listGroups, listMembers, listExpenses, listSettlements }
}
