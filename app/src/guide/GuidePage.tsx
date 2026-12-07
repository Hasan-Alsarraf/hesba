import { Fragment, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '../core/money';
import { Card } from '../ui/components/Card';
import { StaggerItem, StaggerList } from '../ui/components/StaggerList';
import { PageHeader } from '../ui/pages/PageHeader';
import ar from './ar.md?raw';
import en from './en.md?raw';
import { inlineRuns, parseGuide, type Block } from './markdown';

const SOURCES = { ar, en } as const;

function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineRuns(text).map((r, i) => (r.bold ? <strong key={i} className="font-semibold text-ink">{r.text}</strong> : <Fragment key={i}>{r.text}</Fragment>))}
    </>
  );
}

function BlockView({ block }: { block: Block }): ReactNode {
  switch (block.type) {
    case 'h3':
      return <h3 className="mt-4 mb-1.5 font-semibold text-accent-2">{block.text}</h3>;
    case 'p':
      return <p className="my-2 leading-7 text-ink/90"><Inline text={block.text} /></p>;
    case 'ul':
      return (
        <ul className="my-2 list-disc space-y-1.5 ps-5 leading-7 text-ink/90 marker:text-accent">
          {block.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}
        </ul>
      );
    case 'ol':
      return (
        <ol className="my-2 list-decimal space-y-1.5 ps-5 leading-7 text-ink/90 marker:font-semibold marker:text-accent">
          {block.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}
        </ol>
      );
  }
}

export function GuidePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const doc = useMemo(() => parseGuide(SOURCES[lang]), [lang]);

  // Not a hash link: the app uses a hash router, so jump by scrolling instead.
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById(`guide-${id}`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <>
      <PageHeader title={t('guide.title')} subtitle={t('guide.subtitle')} />
      <nav aria-label={t('guide.contents')} className="mb-4">
        <Card>
          <h2 className="mb-2 font-semibold">{t('guide.contents')}</h2>
          <ol className="grid gap-1 text-sm">
            {doc.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#guide-${s.id}`} onClick={jump(s.id)}
                  className="flex gap-2 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-card-2 hover:text-ink">
                  <span className="tabular w-6 shrink-0 text-accent">{(i + 1).toLocaleString(intlLocale(lang))}</span>
                  <span>{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </Card>
      </nav>
      <StaggerList as="div" className="grid gap-4" key={lang}>
        {doc.sections.map((s) => (
          <StaggerItem as="div" key={s.id}>
            <Card>
              <section id={`guide-${s.id}`} aria-labelledby={`guide-h-${s.id}`} className="scroll-mt-20">
                <h2 id={`guide-h-${s.id}`} className="mb-1 text-xl font-bold">{s.title}</h2>
                {s.blocks.map((b, i) => <BlockView key={i} block={b} />)}
              </section>
            </Card>
          </StaggerItem>
        ))}
      </StaggerList>
    </>
  );
}
