import { useTranslation } from 'react-i18next';
import { PageHeader, Placeholder } from './PageHeader';

export function GuidePage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('guide.title')} />
      <Placeholder text={t('guide.intro')} />
    </>
  );
}
