import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CloudProvider, ProviderId } from '../../data/cloud';
import { primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';

/** Simple service marks in each service's colour (generic shapes, not the official logos). */
export function ProviderMark({ id, size = 36 }: { id: ProviderId; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true, focusable: false } as const;
  if (id === 'google') {
    return (
      <svg {...common}>
        <rect width="36" height="36" rx="10" fill="#e8f0fe" />
        <path d="M14.5 8h7l8 13.5-3.5 6h-15L7.5 21.5Z" fill="none" stroke="#1a73e8" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14.5 8 22 21.5H7.5M21.5 8 14 21.5M11 27.5l3.5-6h15" fill="none" stroke="#34a853" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === 'dropbox') {
    return (
      <svg {...common}>
        <rect width="36" height="36" rx="10" fill="#e6efff" />
        <path d="m12 9-6 4 6 4 6-4Zm12 0-6 4 6 4 6-4ZM12 17l-6 4 6 4 6-4Zm12 0-6 4 6 4 6-4Zm-12 9.5 6 4 6-4" fill="#0061ff" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect width="36" height="36" rx="10" fill="#e5f1fb" />
      <path d="M11 26a5 5 0 0 1-.6-9.96A7.5 7.5 0 0 1 24.6 14 5.5 5.5 0 0 1 25 26Z" fill="#0078d4" />
    </svg>
  );
}

interface GuideProps {
  provider: CloudProvider | null;
  onClose: () => void;
  /** Hidden when the guide is opened just to read (already connected). */
  onConnect?: (p: CloudProvider) => Promise<void>;
}

/** Step-by-step instructions for connecting one cloud service, with the connect button at the end. */
export function CloudGuideSheet({ provider, onClose, onConnect }: GuideProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const id = provider?.id;
  const steps = id ? (t(`settings.sync.cloud.providers.${id}.steps`, { returnObjects: true }) as string[]) : [];
  const notes = id ? (t(`settings.sync.cloud.providers.${id}.notes`, { returnObjects: true }) as string[]) : [];
  const available = provider?.configured() ?? false;

  const connect = async () => {
    if (!provider || !onConnect) return;
    setBusy(true);
    try {
      await onConnect(provider);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={provider !== null} onClose={onClose} title={provider ? t('settings.sync.cloud.connect', { service: provider.name }) : ''}
      footer={provider && onConnect ? (
        <>
          {!available && <p role="note" className="mb-2 text-center text-sm text-muted">{t('settings.sync.cloud.notAvailable')}</p>}
          <button type="button" className={primaryButtonClass} disabled={!available || busy} onClick={() => void connect()}>
            {t('settings.sync.cloud.connect', { service: provider.name })}
          </button>
        </>
      ) : undefined}>
      {provider && (
        <div className="grid gap-5 pt-1" data-testid={`cloud-guide-${provider.id}`}>
          <div className="flex items-center gap-3">
            <ProviderMark id={provider.id} size={44} />
            <div>
              <p className="font-semibold">{provider.name}</p>
              <p className="text-sm text-muted">{t(`settings.sync.cloud.providers.${provider.id}.tagline`)}</p>
            </div>
          </div>

          <section>
            <h3 className="mb-2 text-sm font-semibold">{t('settings.sync.cloud.stepsTitle')}</h3>
            <ol className="grid gap-2.5">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-[0.95rem] leading-relaxed">
                  <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent">{i + 1}</span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-line bg-bg p-3.5">
            <h3 className="mb-2 text-sm font-semibold">{t('settings.sync.cloud.goodToKnow')}</h3>
            <ul className="grid list-disc gap-1.5 ps-5 text-sm leading-relaxed text-muted">
              {notes.map((n, i) => <li key={i}>{n}</li>)}
              <li>{t('settings.sync.cloud.otherDevices')}</li>
            </ul>
          </section>

          <section>
            <h3 className="mb-1 text-sm font-semibold">{t('settings.sync.cloud.troubleTitle')}</h3>
            <p className="text-sm leading-relaxed text-muted">{t('settings.sync.cloud.trouble')}</p>
          </section>
        </div>
      )}
    </Sheet>
  );
}
