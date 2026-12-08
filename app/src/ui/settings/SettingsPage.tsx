import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Tabs } from '../components/Tabs';
import { AppSection } from '../install/AppSection';
import { PageHeader } from '../pages/PageHeader';
import { THEMES, type Language } from './settingsStore';
import { ContactSection } from './ContactSection';
import { DeletedTripsSection } from './DeletedTripsSection';
import { PinSection } from './PinSection';
import { SyncSection } from './SyncSection';
import { useSettings } from './useSettings';

const LANGS: readonly Language[] = ['ar', 'en'];

/** e.g. "الثلاثاء 8 ديسمبر 2026، 1:52 م" (Kuwait time, Latin digits as elsewhere in the app). */
const releaseDate = (lang: string) => new Date(__BUILD_TIME__).toLocaleString(lang === 'ar' ? 'ar-KW-u-nu-latn' : 'en-GB', {
  timeZone: 'Asia/Kuwait', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { language, theme, setLanguage, setTheme } = useSettings();

  return (
    <>
      <PageHeader title={t('settings.title')} />
      <StaggerList className="grid gap-4">
        <StaggerItem>
          <Card>
            <h2 className="mb-3 font-semibold">{t('settings.language')}</h2>
            <Tabs label={t('settings.language')} value={language}
              items={LANGS.map((l) => ({ value: l, label: t(`settings.languages.${l}`) }))}
              onChange={(l) => void setLanguage(l)} />
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card>
            <h2 className="mb-3 font-semibold">{t('settings.theme')}</h2>
            <Tabs label={t('settings.theme')} value={theme}
              items={THEMES.map((v) => ({ value: v, label: t(`settings.themes.${v}`) }))}
              onChange={(v) => void setTheme(v)} />
            <p className="mt-3 text-xs text-muted">{t('settings.themeAutoHint')}</p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <AppSection />
        </StaggerItem>
        <StaggerItem>
          <SyncSection />
        </StaggerItem>
        <StaggerItem>
          <DeletedTripsSection />
        </StaggerItem>
        <StaggerItem>
          <PinSection />
        </StaggerItem>
        <StaggerItem>
          <ContactSection />
        </StaggerItem>
      </StaggerList>
      <p className="mt-6 text-center text-sm">
        <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener" className="text-muted underline underline-offset-4 hover:text-ink">
          {t('settings.privacy')}
        </a>
      </p>
      <div className="mt-3 text-center text-xs text-muted" data-testid="app-version">
        <p className="font-semibold"><bdi dir="ltr">V {__APP_VERSION__}</bdi></p>
        <p className="mt-0.5">{t('settings.released', { date: releaseDate(i18n.language) })}</p>
      </div>
    </>
  );
}
