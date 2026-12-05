import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from './PageHeader';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('notFound.title')} />
      <Link to="/" className="inline-flex rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">
        {t('notFound.goHome')}
      </Link>
    </>
  );
}
