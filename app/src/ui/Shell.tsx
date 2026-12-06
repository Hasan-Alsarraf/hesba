import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useOutlet } from 'react-router';
import { BackIcon, GuideIcon, LogoMark, SettingsIcon } from './components/icons';
import { pageVariants } from './components/motion';
import { SyncBadge } from './components/SyncBadge';
import { pageKey } from './pageKey';

function IconLink({ to, label, children, active }: { to: string; label: string; children: React.ReactNode; active: boolean }) {
  return (
    <Link to={to} aria-label={label} title={label} aria-current={active ? 'page' : undefined}
      className={`grid size-10 place-items-center rounded-full border transition-colors duration-200 ${active ? 'border-accent/50 bg-card text-accent' : 'border-line bg-card/70 text-muted hover:text-ink'}`}>
      {children}
    </Link>
  );
}

function TopBar() {
  const { t } = useTranslation();
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const atHome = pathname === '/';
  // 'default' means this is the first entry in the app's history: going back would leave the app.
  const goBack = () => (key === 'default' ? navigate('/') : navigate(-1));

  return (
    <header className="no-print sticky top-0 z-20 pt-safe backdrop-blur-xl" style={{ background: 'color-mix(in oklab, var(--bg) 78%, transparent)' }}>
      <div className="mx-auto flex h-16 max-w-xl items-center gap-3 px-4">
        {!atHome && (
          <button type="button" onClick={goBack} aria-label={t('nav.back')} title={t('nav.back')}
            className="grid size-10 place-items-center rounded-full border border-line bg-card/70 text-ink transition-colors hover:bg-card">
            <BackIcon size={20} />
          </button>
        )}
        <Link to="/" className="flex items-center gap-2.5" aria-label={t('nav.home')}>
          <LogoMark size={30} />
          <span className="text-xl font-bold tracking-tight text-sunset">{t('app.name')}</span>
        </Link>
        <nav className="ms-auto flex items-center gap-2">
          <SyncBadge />
          <IconLink to="/guide" label={t('nav.guide')} active={pathname === '/guide'}><GuideIcon size={20} /></IconLink>
          <IconLink to="/settings" label={t('nav.settings')} active={pathname === '/settings'}><SettingsIcon size={20} /></IconLink>
        </nav>
      </div>
    </header>
  );
}

export function Shell() {
  const location = useLocation();
  const outlet = useOutlet();

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Sunset glow behind the top of every screen. */}
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-x-0 top-0 -z-0 h-72 opacity-60"
        style={{ background: 'radial-gradient(60% 100% at 50% 0%, var(--glow), transparent 70%)' }} />
      <TopBar />
      <AnimatePresence mode="wait" initial={false}>
        <motion.main key={pageKey(location.pathname)} variants={pageVariants} initial="initial" animate="enter" exit="exit"
          className="relative mx-auto w-full max-w-xl px-4 pt-2"
          style={{ paddingBottom: 'calc(7rem + var(--safe-bottom))' }}>
          {outlet}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
