'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ApplicationConsent, type Acceptance } from '@/components/application-consent';
import { demo } from '@/lib/mode';
import type { PaymentResponse } from '@/lib/api/payments';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Smartphone, Loader2 } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { enrollmentApi, paymentApi, productApi } from '@/lib/api';
import { getProductHeroImage } from '@/lib/product-images';
import { CitizenHeader } from '@/components/layout/citizen-header';
import { PageContainer } from '@/components/layout/page-container';
import { StepIndicator } from '@/components/ui/step-indicator';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrency } from '@/lib/utils';
import { cn } from '@/lib/utils';

export default function EnrollPage() {
  const t = useTranslations('citizen.enroll');
  const params = useParams<{ id: string; locale: string }>();
  const cache = useQueryClient();
  const s = useTranslations('safety');
  const [acceptance, setAcceptance] = useState<Acceptance | null>(null);
  const [receipt, setReceipt] = useState<PaymentResponse | null>(null);
  const [auto, setAuto] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const productId = params.id;
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [step, setStep] = useState<'plan' | 'pay' | 'done' | 'review'>('plan');
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [providerRef, setProviderRef] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pollMessage, setPollMessage] = useState<string | null>(null);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['products', productId],
    queryFn: () => productApi.getById(productId),
  });

  const enrollMutation = useMutation({
    mutationFn: async (planId: string) => {
      if (!acceptance) throw new Error(s('terms'));
      const submitted = await enrollmentApi.createApplication(planId, acceptance);
      if (submitted.status !== 'APPROVED' || !demo) return null;
      setAuto(submitted.decisionReason === 'Sandbox auto-approval');
      setStep('review');
      return paymentApi.initiate({ applicationId: submitted.id });
    },
    onSuccess: (payment) => {
      if (!payment) { setStep('review'); return; }
      setReceipt(payment);
      setPaymentId(payment.id);
      setProviderRef(payment.providerReference ?? payment.paymentReference);
      setPaymentError(null);
      setStep('pay');
    },
  });

  const completePaymentMutation = useMutation({
    mutationFn: async () => {
      if (!paymentId || !providerRef) throw new Error('Payment not initialized');

      setPollMessage(t('waitingConfirm'));

      const before = await paymentApi.getStatus(paymentId);
      if (before.status === 'PENDING' && demo && !paymentError) {
        const result = await paymentApi.confirmSandboxPayment(providerRef);
        setReceipt(result);
      }
      await paymentApi.pollUntilSettled(paymentId, { intervalMs: 1500, maxAttempts: 5 });
    },
    onSuccess: () => {
      setPaymentError(null);
      setPollMessage(null);
      void cache.invalidateQueries({ queryKey: ['policies'] });
      setStep('done');
    },
    onError: (err: Error) => {
      setPollMessage(null);
      const failed = err.message === 'Payment failed';
      setTerminal(failed);
      setPaymentError(failed ? s('failed') : s('pending'));
    },
  });

  const stepNum = step === 'plan' ? 1 : step === 'pay' ? 2 : 3;

  if (isError || (!isLoading && !product)) return <Alert variant="error"><Link href="/products">{t('backToProducts')}</Link></Alert>;
  if (isLoading || !product) {
    return (
      <PageContainer narrow>
        <Skeleton className="mb-4 h-40 w-full rounded-xl" shimmer />
        <Skeleton className="mb-6 h-8 w-48" shimmer />
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-xl" shimmer />
          <Skeleton className="h-20 w-full rounded-xl" shimmer />
        </div>
      </PageContainer>
    );
  }

  const selectedPlan = product.plans?.find((p) => p.id === selectedPlanId);

  return (
    <>
      <CitizenHeader title={product.name} />
      <PageContainer narrow>
        <Link href="/products" className="text-sm font-medium text-brand-primary hover:underline">
          {t('backToProducts')}
        </Link>

        <div className="relative mb-6 mt-4 h-40 overflow-hidden rounded-xl">
          <Image
            src={getProductHeroImage(product)}
            alt={product.name}
            fill
            className="object-cover"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-0 left-0 p-4">
            <span className="mb-2 inline-block rounded-full bg-brand-accent px-3 py-0.5 text-xs font-semibold uppercase text-brand-primary-dark">
              {t('badge')}
            </span>
            <h1 className="text-2xl font-bold text-white">{product.name}</h1>
          </div>
        </div>

        <StepIndicator totalSteps={3} currentStep={stepNum} className="mb-6" />

        {step === 'review' && <Alert variant="default">{auto ? s('approved') : s('review')}
          {enrollMutation.isError && <Link className="block underline" href="/dashboard">{s('pending')}</Link>}
        </Alert>}
        {step === 'plan' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-brand-primary-dark">{t('choosePlan')}</h2>
              <p className="text-sm text-brand-muted">{product.termsSummary ?? product.description}</p>
            </div>
            {product.plans?.map((plan) => (
              <Card
                key={plan.id}
                className={cn(
                  'cursor-pointer border-brand-border transition-all hover:shadow-md',
                  selectedPlanId === plan.id && 'border-brand-primary ring-2 ring-brand-primary/30'
                )}
                role="radio" aria-checked={selectedPlanId === plan.id} tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.currentTarget.click(); }}
                onClick={() => { if (plan.id !== selectedPlanId) setAcceptance(null); setSelectedPlanId(plan.id); }}
              >
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-semibold text-brand-primary-dark">{plan.name}</p>
                    <p className="text-sm text-brand-muted">{plan.billingFrequency}</p>
                  </div>
                  <p className="text-lg font-bold text-brand-primary">
                    {formatCurrency(plan.premiumAmount)}
                  </p>
                </CardContent>
              </Card>
            ))}
            {selectedPlan && <>
              <div className="space-y-2 rounded-xl bg-white p-4 text-sm">
                <p>{s('summary')}</p>
                <p><strong>{s('included')}</strong> {selectedPlan.benefits?.map(b => b.title + (b.coverageLimit != null ? ' ' + formatCurrency(b.coverageLimit) : '')).join(', ') || s('unknown')}</p>
                <p><strong>{s('excluded')}</strong> {selectedPlan.exclusions?.map(e => e.description || e.title).join(', ') || s('unknown')}</p>
                <p>{s('waiting')} {selectedPlan.waitingPeriodDays ?? s('unknown')}</p>
                <Link className="text-brand-primary underline" href={`/products/${productId}`}>{product.name}</Link>
              </div>
              <ApplicationConsent key={selectedPlan.id} onChange={setAcceptance} />
            </>}
            {enrollMutation.error && (
              <Alert variant="error">{(enrollMutation.error as Error).message}</Alert>
            )}
            <Button
              className="w-full"
              variant="pill-accent"
              disabled={!acceptance || !selectedPlanId || enrollMutation.isPending}
              loading={enrollMutation.isPending}
              onClick={() => selectedPlanId && enrollMutation.mutate(selectedPlanId)}
            >
              {t('continuePayment')}
            </Button>
          </div>
        )}

        {step === 'pay' && (
          <div className="space-y-4">
            {auto && <Alert variant="default">{s('approved')}</Alert>}
            <Alert variant="default">{s('payment')}</Alert>
            <div className="rounded-xl border border-brand-border bg-white p-5 shadow-card">
              <h2 className="mb-4 text-lg font-semibold text-brand-primary-dark">{t('paymentSummary')}</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-brand-muted">{t('productLabel')}</span>
                  <span className="font-medium">{product.name}</span>
                </div>
                {selectedPlan && (
                  <div className="flex justify-between">
                    <span className="text-brand-muted">{t('planLabel')}</span>
                    <span className="font-medium">{formatCurrency(selectedPlan.premiumAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-brand-border pt-2 font-semibold">
                  <span>{t('total')}</span>
                  <span className="text-brand-primary">
                    {selectedPlan ? formatCurrency(selectedPlan.premiumAmount) : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="flex flex-col items-center gap-2 rounded-xl border-2 border-brand-primary bg-brand-primary-light p-4"
              >
                <Smartphone className="h-6 w-6 text-brand-primary" />
                <span className="text-sm font-semibold">{t('mobileMoney')}</span>
              </button>
              <button
                type="button"
                disabled
                className="flex flex-col items-center gap-2 rounded-xl border border-brand-border p-4 opacity-60"
              >
                <CreditCard className="h-6 w-6 text-brand-muted" />
                <span className="text-sm font-semibold text-brand-muted">{t('cardSoon')}</span>
              </button>
            </div>

            {providerRef && (
              <Alert variant="default">
                {t('paymentRef', { ref: providerRef })}
              </Alert>
            )}

            {paymentError && <Alert variant="error">{paymentError}</Alert>}

            {pollMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-brand-primary/20 bg-brand-primary-light/50 px-4 py-3 text-sm text-brand-primary-dark">
                <Loader2 className="h-4 w-4 animate-spin text-brand-primary" />
                {pollMessage}
              </div>
            )}

            <Button
              className="w-full"
              variant="pill-accent"
              onClick={() => completePaymentMutation.mutate()}
              disabled={terminal || completePaymentMutation.isPending}
              loading={completePaymentMutation.isPending}
            >
              {completePaymentMutation.isPending ? t('confirming') : paymentError ? s('check') : t('confirmPaid')}
            </Button>
          </div>
        )}

        {step === 'done' && (
          <div className="flex flex-col items-center py-12 text-center">
            <CheckCircle2 className="mb-4 h-16 w-16 text-brand-success" />
            <h2 className="text-xl font-bold text-brand-primary-dark">{t('completeTitle')}</h2>
            <p>{s('policy')}</p>
            <p className="break-all text-sm">{providerRef} · {t('mobileMoney')} · {receipt && formatCurrency(receipt.amount)} · SUCCESS</p>
            {receipt && <p className="break-all text-sm">{receipt.policyId} · {receipt.completedAt && new Date(receipt.completedAt).toLocaleString(params.locale)}</p>}
            <Link className="mt-4 text-brand-primary underline" href="/dashboard">{t('completeSubtitle')}</Link>
          </div>
        )}
      </PageContainer>
    </>
  );
}
