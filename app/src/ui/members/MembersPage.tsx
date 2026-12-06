import { useState } from 'react';
import { memberMessage, waLink } from '../../core/whatsapp';
import { deriveFinance, openWhatsApp } from '../balances/finance';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import {
  getGroup, listExpenses, listMembers, listSettlements, previewJoinFromStart, repo, RepoError,
} from '../../data/repo';
import type { Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass } from '../components/fields';
import { Fab } from '../components/Fab';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Sheet } from '../components/Sheet';
import { PageHeader, Placeholder } from '../pages/PageHeader';
import { useToast } from '../components/toastContext';
import { useLive } from '../useLive';
import { JoinModeDialog } from './JoinModeDialog';
import { MemberForm, type MemberValues } from './MemberForm';

export function MembersPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const toast = useToast();
  const guard = (p: Promise<unknown>) => { p.catch(() => toast.show({ message: t('members.actionFailed') })); };
  const data = useLive(async () => {
    const group = await getGroup(id);
    if (!group || group.deleted) return null;
    const members = await listMembers(id);
    const expenses = await listExpenses(id);
    const finance = deriveFinance(members, expenses, await listSettlements(id));
    return { group, members, expenseCount: expenses.length, finance };
  }, [id]);

  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const sendWhatsApp = (m: Member) => {
    if (!data) return;
    const { finance, group } = data;
    const b = finance.balances.find((x) => x.memberId === m.id)
      ?? { memberId: m.id, paid: 0, share: 0, sent: 0, received: 0, net: 0 };
    openWhatsApp(waLink(m.phone, memberMessage(group.name, b, finance.transfers, finance.names, group.currency, lang)));
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Member | undefined>();
  const [join, setJoin] = useState<{ open: boolean; values: MemberValues; affected: number }>(
    { open: false, values: { name: '', phone: '' }, affected: 0 });
  const [deleting, setDeleting] = useState<{ open: boolean; member?: Member; blocked: boolean }>({ open: false, blocked: false });

  if (data === null) return <Placeholder text={t('group.notFound')} />;

  const openAdd = () => { setEditing(undefined); setFormOpen(true); };
  const openEdit = (m: Member) => { setEditing(m); setFormOpen(true); };

  const submitForm = async (values: MemberValues) => {
    setFormOpen(false);
    if (editing) {
      await repo.updateMember(editing.id, values);
    } else if ((data?.expenseCount ?? 0) > 0) {
      setJoin({ open: true, values, affected: await previewJoinFromStart(id) });
    } else {
      await repo.addMember(id, values, 'now');
    }
  };

  const chooseJoin = async (mode: 'now' | 'fromStart') => {
    setJoin((j) => ({ ...j, open: false }));
    await repo.addMember(id, join.values, mode);
  };

  const confirmDelete = async () => {
    if (!deleting.member) return;
    try {
      await repo.deleteMember(deleting.member.id);
      setDeleting((d) => ({ ...d, open: false }));
    } catch (e) {
      if (e instanceof RepoError && e.code === 'MEMBER_HAS_RECORDS') setDeleting((d) => ({ ...d, blocked: true }));
      else throw e;
    }
  };

  const leaveInstead = async () => {
    if (!deleting.member) return;
    setDeleting((d) => ({ ...d, open: false }));
    await repo.leaveMember(deleting.member.id, Date.now());
  };

  return (
    <>
      <PageHeader title={t('members.title')} subtitle={data?.group.name} />

      {data && data.members.length === 0 && <Placeholder text={t('members.empty')} />}
      {data && data.members.length > 0 && (
        <StaggerList className="grid gap-3">
          {data.members.map((m) => {
            const left = m.leftAt !== undefined;
            return (
              <StaggerItem key={m.id}>
                <Card data-testid="member-row" className="grid gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} muted={left} />
                    <div className={`min-w-0 flex-1 ${left ? 'opacity-70' : ''}`}>
                      <p className="truncate font-semibold">{m.name}</p>
                      {m.phone && <p dir="ltr" className="tabular truncate text-start text-sm text-muted">{m.phone}</p>}
                    </div>
                    {left && <span className="rounded-full border border-line bg-card-2 px-2.5 py-0.5 text-xs font-semibold text-muted">{t('members.left')}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={ghostButtonClass} onClick={() => openEdit(m)}>{t('members.edit')}</button>
                    {left
                      ? <button type="button" className={ghostButtonClass} onClick={() => guard(repo.rejoinMember(m.id))}>{t('members.rejoin')}</button>
                      : <button type="button" className={ghostButtonClass} onClick={() => guard(repo.leaveMember(m.id, Date.now()))}>{t('members.leave')}</button>}
                    <button type="button" className={ghostButtonClass} aria-label={t('balances.whatsappTo', { name: m.name })}
                      onClick={() => sendWhatsApp(m)}>{t('balances.whatsapp')}</button>
                    <button type="button" className={`${ghostButtonClass} text-neg`}
                      onClick={() => setDeleting({ open: true, member: m, blocked: false })}>{t('members.delete')}</button>
                  </div>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerList>
      )}

      <Fab label={t('members.add')} onClick={openAdd} />
      <MemberForm open={formOpen} onClose={() => setFormOpen(false)} member={editing} onSubmit={(v) => guard(submitForm(v))} />
      <JoinModeDialog open={join.open} name={join.values.name} affected={join.affected}
        onChoose={(mode) => guard(chooseJoin(mode))} onClose={() => setJoin((j) => ({ ...j, open: false }))} />
      <Sheet open={deleting.open} onClose={() => setDeleting((d) => ({ ...d, open: false }))}
        title={t('members.deleteTitle', { name: deleting.member?.name ?? '' })}>
        {deleting.blocked ? (
          <>
            <p role="alert" className="leading-relaxed text-neg">{t('members.hasRecords', { name: deleting.member?.name ?? '' })}</p>
            <button type="button" onClick={() => guard(leaveInstead())}
              className="mt-5 w-full rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">{t('members.leaveInstead')}</button>
          </>
        ) : (
          <>
            <p className="leading-relaxed text-muted">{t('members.deleteBody')}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className={`${ghostButtonClass} py-3`}
                onClick={() => setDeleting((d) => ({ ...d, open: false }))}>{t('members.cancel')}</button>
              <button type="button" onClick={() => guard(confirmDelete())}
                className="rounded-xl bg-neg px-3 py-3 font-semibold text-on-accent">{t('members.deleteConfirm')}</button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
