import { useTranslation } from 'react-i18next';
import { PageHeader, Placeholder } from './PageHeader';

export function MembersPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('members.title')} />
      <Placeholder text={t('group.placeholder')} />
    </>
  );
}
