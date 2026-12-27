'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { paymentApi } from '@/lib/api/payments';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/routing';

export function PaymentRecovery({ policyId }: { policyId: string }) {
  const s = useTranslations('safety');
  const t = useTranslations('citizen.enroll');
  const cache = useQueryClient();
  const history = useQuery({ queryKey: ['policies',policyId,'payments'], queryFn: () => paymentApi.history(policyId) });
  const current = history.data?.[0];
  const action = useMutation({
    mutationFn: async (status: 'SUCCESS' | 'FAILED') => {
      if (current?.status === 'PENDING') return paymentApi.confirmSandboxPayment(current.paymentReference,status);
      return paymentApi.initiate({policyId});
    },
    onSettled: () => cache.invalidateQueries({queryKey:['policies']}),
  });
  return <div className="mb-4 w-full space-y-2 rounded-xl border bg-white p-4 text-sm">
    <p>{s('payment')}</p>
    {current && <p className="break-all">{current.paymentReference} · {formatCurrency(current.amount)} · {current.status}</p>}
    {(history.isError || action.isError || current?.status === 'PENDING') && <p>{s('pending')}</p>}
    {current?.status === 'FAILED' && <p>{s('failed')}</p>}
    {history.isSuccess && !history.isFetching && (!current || ['FAILED','PENDING'].includes(current.status)) && !action.isError &&
      <div className="flex flex-wrap gap-2">
        <Button disabled={action.isPending} onClick={() => action.mutate('SUCCESS')}>{current?.status === 'PENDING' ? t('confirmPaid') : t('paymentSummary')}</Button>
        {current?.status === 'PENDING' && <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('FAILED')}>{s('simulateFailure')}</Button>}
      </div>}
    <button className="mr-3 underline" onClick={() => { action.reset(); void history.refetch(); }}>{s('check')}</button>
    <Link className="underline" href="/complaints">{s('help')}</Link>
  </div>;
}
