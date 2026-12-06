import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { formatAmount } from '../../core/money';
import { buildWorkbook, workbookFileName } from '../../export/excel';
import { shareOrDownload } from '../../export/download';
import { getGroup, listExpenses, listMembers, listSettlements } from '../../data/repo';
import { deriveFinance } from '../balances/finance';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { useToast } from '../components/toastContext';
import { emojiOf } from '../expenses/categories';
import { Placeholder } from '../pages/PageHeader';
import { useLive } from '../useLive';
import './print.css';

export function ReportPage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { id = '' } = useParams();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());
  const data = useLive(async () => {
    const group = await getGroup(id);
    if (!group || group.deleted) return null;
    return {
      group,
      members: await listMembers(id),
      expenses: await listExpenses(id),
      settlements: await listSettlements(id),
    };
  }, [id]);

  if (data === undefined) return <Placeholder text={t('report.loading')} />;
  if (data === null) return <Placeholder text={t('group.notFound')} />;

  const { group, members, expenses, settlements } = data;
  const finance = deriveFinance(members, expenses, settlements);
  const money = (n: number) => formatAmount(n, group.currency, lang);
  const fmtDate = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  const name = (mid: string) => finance.names.get(mid) ?? '';
  const total = expenses.reduce((s, e) => s + e.amountMinor, 0);

  const exportExcel = async () => {
    setBusy(true);
    try {
      const blob = await buildWorkbook(group, members, expenses, settlements, lang);
      await shareOrDownload(blob, workbookFileName(group.name, now));
    } catch {
      toast.show({ message: t('report.exportFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-3">
      <div className="no-print mb-4 grid gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButtonClass} onClick={() => window.print()}>{t('report.savePdf')}</button>
          <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void exportExcel()}>{t('report.exportExcel')}</button>
        </div>
        <p className="text-xs text-muted">{t('report.pdfHint')}</p>
      </div>

      <article className="report-paper" data-testid="report">
        <header className="report-header">
          <p className="text-xs font-semibold opacity-80">{t('app.name')}</p>
          <h1 dir="auto" className="text-2xl font-bold">{group.icon} {group.name}</h1>
          <p className="text-xs opacity-80">{t('report.exportedOn')}: {fmtDate.format(now)} · {group.currency}</p>
        </header>
        <div className="report-body">
          <section className="report-section">
            <h2>{t('report.expenses')}</h2>
            <table className="report-table">
              <thead>
                <tr>
                  <th>{t('report.date')}</th><th>{t('report.description')}</th><th>{t('report.payer')}</th>
                  <th>{t('report.participants')}</th><th className="num">{t('report.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="report-muted">{fmtDate.format(e.occurredAt)}</td>
                    <td dir="auto">{emojiOf(e.category)} {e.description || t(`expenses.categories.${e.category}`)}</td>
                    <td dir="auto">{name(e.payerId)}</td>
                    <td dir="auto">{e.forAll ? t('report.everyone') : e.participantIds.map(name).join(lang === 'ar' ? '، ' : ', ')}</td>
                    <td className="num">{money(e.amountMinor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={4}>{t('report.total')}</td><td data-testid="report-total" className="num">{money(total)}</td></tr>
              </tfoot>
            </table>
          </section>

          <section className="report-section">
            <h2>{t('report.balances')}</h2>
            <table className="report-table">
              <thead>
                <tr>
                  <th>{t('report.member')}</th><th className="num">{t('balances.paid')}</th>
                  <th className="num">{t('balances.share')}</th><th className="num">{t('report.net')}</th>
                </tr>
              </thead>
              <tbody>
                {finance.balances.map((b) => (
                  <tr key={b.memberId}>
                    <td dir="auto">{name(b.memberId)}</td>
                    <td className="num">{money(b.paid)}</td>
                    <td className="num">{money(b.share)}</td>
                    <td className="num" dir="ltr">{b.net > 0 ? '+' : b.net < 0 ? '−' : ''}{money(Math.abs(b.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="report-section">
            <h2>{t('report.transfers')}</h2>
            {finance.transfers.length === 0 ? <p className="report-muted">{t('settle.allSettled')}</p> : (
              <table className="report-table">
                <thead><tr><th>{t('report.from')}</th><th>{t('report.to')}</th><th className="num">{t('report.amount')}</th></tr></thead>
                <tbody>
                  {finance.transfers.map((tr, i) => (
                    <tr key={i}>
                      <td dir="auto">{name(tr.fromId)}</td><td dir="auto">{name(tr.toId)}</td>
                      <td className="num">{money(tr.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {settlements.length > 0 && (
            <section className="report-section">
              <h2>{t('report.completed')}</h2>
              <table className="report-table">
                <thead><tr><th>{t('report.date')}</th><th>{t('report.from')}</th><th>{t('report.to')}</th><th className="num">{t('report.amount')}</th></tr></thead>
                <tbody>
                  {settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="report-muted">{fmtDate.format(s.occurredAt)}</td>
                      <td dir="auto">{name(s.fromId)}</td><td dir="auto">{name(s.toId)}</td>
                      <td className="num">{money(s.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
