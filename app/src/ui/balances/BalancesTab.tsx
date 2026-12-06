import { motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '../../core/money';
import { groupSummaryMessage, memberMessage, waLink } from '../../core/whatsapp';
import type { Group, Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Placeholder } from '../pages/PageHeader';
import { openWhatsApp, type Finance } from './finance';

interface BalancesTabProps {
  group: Group;
  members: Member[];
  finance: Finance;
}

export function BalancesTab({ group, members, finance }: BalancesTabProps) {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const { balances, transfers, names } = finance;
  if (balances.length === 0) return <Placeholder text={t('balances.empty')} />;

  const money = (n: number) => formatAmount(n, group.currency, lang);
  const max = Math.max(...balances.map((b) => Math.abs(b.net)));
  const byId = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="grid gap-4">
      <StaggerList className="grid gap-3">
        {balances.map((b) => {
          const m = byId.get(b.memberId);
          const name = names.get(b.memberId) ?? '';
          const deleted = finance.deletedIds.has(b.memberId);
          const pct = max > 0 ? (Math.abs(b.net) / max) * 100 : 0;
          const tone = b.net > 0 ? 'text-pos' : b.net < 0 ? 'text-neg' : 'text-muted';
          return (
            <StaggerItem key={b.memberId}>
              <Card data-testid="balance-row" className="grid gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={name} muted={deleted || m?.leftAt !== undefined} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="truncate">{name}</span>
                      {deleted && <span data-testid="deleted-marker" className="shrink-0 rounded-full border border-line bg-card-2 px-2 py-0.5 text-xs font-semibold text-muted">{t('members.deleted')}</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {t('balances.paid')} <span className="tabular">{money(b.paid)}</span> · {t('balances.share')} <span className="tabular">{money(b.share)}</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p data-testid="balance-net" className={`tabular font-bold ${tone}`}>
                      {b.net > 0 ? '+' : b.net < 0 ? '−' : ''}{money(Math.abs(b.net))}
                    </p>
                    <p className={`text-xs ${tone}`}>
                      {b.net > 0 ? t('balances.owed') : b.net < 0 ? t('balances.owes') : t('balances.settled')}
                    </p>
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-card-2" aria-hidden="true">
                  <motion.div data-testid="balance-bar" className={`h-full rounded-full ${b.net >= 0 ? 'bg-pos' : 'bg-neg'}`}
                    initial={{ width: reduce ? `${pct}%` : '0%' }} animate={{ width: `${pct}%` }}
                    transition={reduce ? { duration: 0 } : { duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </div>
                <div>
                  <button type="button" className={ghostButtonClass} aria-label={t('balances.whatsappTo', { name })}
                    onClick={() => openWhatsApp(waLink(m?.phone, memberMessage(group.name, b, transfers, names, group.currency, lang)))}>
                    {t('balances.whatsapp')}
                  </button>
                </div>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerList>
      <button type="button" className={primaryButtonClass}
        onClick={() => openWhatsApp(waLink(undefined, groupSummaryMessage(group.name, balances, transfers, names, group.currency, lang)))}>
        {t('balances.shareSummary')}
      </button>
    </div>
  );
}
