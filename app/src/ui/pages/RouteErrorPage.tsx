import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Root errorElement: shown instead of React Router's developer screen if a page throws. */
export function RouteErrorPage() {
  const { t } = useTranslation();
  return (
    <main role="alert" data-testid="route-error" className="mx-auto grid min-h-dvh max-w-xl content-center gap-4 px-6 text-center">
      <h1 className="text-[1.75rem] leading-tight font-bold">{t('routeError.title')}</h1>
      <p className="leading-relaxed text-muted">{t('routeError.body')}</p>
      <Link to="/" className="mx-auto inline-flex rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">
        {t('routeError.back')}
      </Link>
    </main>
  );
}
