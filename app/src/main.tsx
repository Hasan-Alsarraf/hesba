import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './ui/theme.css'
import App from './ui/App'
import { listGroups, listMembers, repo } from './data/repo'
import { loadSettings } from './ui/settings/settingsStore'

loadSettings().catch((err: unknown) => {
  // IndexedDB unavailable: keep the boot/default settings (already applied) and carry on.
  console.error('Failed to load settings', err)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV) {
  // Dev-only hook so e2e tests can seed data (e.g. expenses) before the expense UI exists.
  (window as unknown as { __hesba: unknown }).__hesba = { repo, listGroups, listMembers }
}
