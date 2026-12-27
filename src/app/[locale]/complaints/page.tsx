'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@/i18n/routing';
import { useAuthStore } from '@/store/auth-store';
import { apiClient } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { DemoNotice } from '@/components/demo-notice';

type Ticket = {
  id: string; category: string; reference?: string; status: string; description: string;
  assignedToMe: boolean; createdAt: string;
  history: { message: string; status: string; createdAt: string }[];
};

const categories = ['ENROLLMENT','POLICY','PAYMENT','DUPLICATE','CLAIM_DELAY','DECISION','AGENT','PRIVACY','TECHNICAL','OTHER'];
const field = 'block w-full rounded-xl border border-brand-border bg-white px-3 py-2 text-sm';
const panel = 'space-y-3 rounded-xl border border-brand-border bg-white p-5 shadow-card';

export default function ComplaintsPage() {
  const user = useAuthStore(state => state.user);
  const admin = user?.role === 'PLATFORM_ADMIN';
  const t = useTranslations('safety');
  const [page, setPage] = useState(0);
  const [reference, setReference] = useState('');
  const tickets = useQuery({
    queryKey: ['complaints', user?.id, page],
    enabled: !!user,
    queryFn: async () => (await apiClient.get<Ticket[]>('/complaints', { params: { page } })).data,
  });
  const submit = useMutation({
    mutationFn: async ({ form, id }: { form: HTMLFormElement; id?: string }) => {
      const url = id ? `/complaints/${id}/updates` : '/complaints';
      const { data } = await apiClient.post<string>(url, Object.fromEntries(new FormData(form)));
      form.reset();
      return data;
    },
    onSuccess: id => { setReference(id); setPage(0); void tickets.refetch(); },
  });
  return <>
    <DemoNotice />
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8 text-brand-primary-dark">
      <Link className="underline" href={user ? admin ? '/admin/dashboard' : '/dashboard' : '/login'}>{user ? t('back') : t('signIn')}</Link>
      <h1 className="text-2xl font-bold">{t('help')}</h1>
      <p className="text-sm">{t('complaintNote')}</p>
      {user?.role === 'CITIZEN' && <form className={panel} onSubmit={e => {
        e.preventDefault(); submit.mutate({ form: e.currentTarget });
      }}>
        <label className="block">{t('category')}<select className={field} name="category">
          {categories.map(key => <option value={key} key={key}>{t(key)}</option>)}
        </select></label>
        <label className="block">{t('reference')}<input className={field} maxLength={100} name="reference" /></label>
        <label className="block">{t('description')}<textarea className={field} name="description" required minLength={8} maxLength={2000}/></label>
        <Button disabled={submit.isPending} type="submit">{t('save')}</Button>
      </form>}
      {reference && <p role="status" className="break-all font-mono">{reference}</p>}
      {(tickets.isError || submit.isError) && <Alert variant="error">{t('error')}</Alert>}
      {tickets.isLoading && <p>{t('loading')}</p>}
      {tickets.data?.length === 0 && <p>{t('empty')}</p>}
      {tickets.data?.map(ticket => {
        const states = ticket.status === 'CLOSED' ? ['ESCALATED'] : admin
          ? ['IN_REVIEW','AWAITING_CUSTOMER','ESCALATED','RESOLVED', ...(ticket.status === 'RESOLVED' ? ['CLOSED'] : [])]
          : ticket.status === 'AWAITING_CUSTOMER' ? ['IN_REVIEW','ESCALATED'] : ['ESCALATED'];
        return <article key={ticket.id} className={panel + ' break-words'}>
          <h2 className="font-semibold">{t(ticket.category)} · {t(ticket.status)}</h2>
          <p className="break-all text-xs">{ticket.id} · {new Date(ticket.createdAt).toLocaleString()}</p>
          <p>{ticket.reference}</p><p>{ticket.description}</p>
          {ticket.history.map((item,i) => <div key={i} className="border-l-2 border-brand-primary pl-3 text-sm">
            <strong>{t(item.status)}</strong> · {new Date(item.createdAt).toLocaleString()}
            <p>{item.message}</p>
          </div>)}
          {admin && <p className="text-sm">{t(ticket.assignedToMe ? 'assigned' : 'staff')}</p>}
          <form className="space-y-2" onSubmit={e => { e.preventDefault(); submit.mutate({ form: e.currentTarget, id: ticket.id }); }}>
            <select aria-label={t('response')} className={field} name="status">
              {states.map(key => <option value={key} key={key}>{t(key)}</option>)}
            </select>
            <label className="block">{t('response')}<textarea className={field} required name="message" minLength={4} maxLength={2000}/></label>
            <Button disabled={submit.isPending} type="submit">{t('save')}</Button>
          </form>
        </article>;
      })}
      <div className="flex justify-between">
        {page > 0 && <Button onClick={() => setPage(page-1)}>{t('back')}</Button>}
        {tickets.data?.length === 25 && <Button onClick={() => setPage(page+1)}>{t('next')}</Button>}
      </div>
    </main>
  </>;
}
