import { useTranslation } from 'react-i18next';
import { PageHeader, Placeholder } from './PageHeader';

export function ReportPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('report.title')} />
      <Placeholder text={t('group.placeholder')} />
    </>
  );
}
