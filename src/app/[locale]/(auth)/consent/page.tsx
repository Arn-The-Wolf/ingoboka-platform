'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { demo } from '@/lib/mode';
import { Link } from '@/i18n/routing';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { AuthHeader } from '@/components/layout/auth-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert } from '@/components/ui/alert';
import { useConsent } from '@/hooks/use-auth';
import { consentSchema, type ConsentFormData } from '@/lib/validators';
import { cn } from '@/lib/utils';
import type { ApiError } from '@/types';

export default function ConsentPage() {
  const t = useTranslations('auth');
  const s = useTranslations('safety');
  const locale = useLocale();
  const [privacy, setPrivacy] = useState(false);
  const [ack, setAck] = useState(false);
  const consent = useConsent();
  const [noticeLang, setNoticeLang] = useState<'en' | 'rw'>(locale === 'rw' ? 'rw' : 'en');

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ConsentFormData>({
    resolver: zodResolver(consentSchema),
    defaultValues: {
      dataProcessing: undefined,
      marketing: false,
      termsAccepted: undefined,
    },
  });

  const dataProcessing = watch('dataProcessing');
  const termsAccepted = watch('termsAccepted');
  const canSubmit = privacy && (!demo || ack) && dataProcessing === true && termsAccepted === true;

  const onSubmit = (data: ConsentFormData) => {
    if (!canSubmit) return;
    consent.mutate({
      language: locale,
      privacyAccepted: privacy,
      demoAcknowledged: ack,
      dataProcessing: data.dataProcessing,
      termsAccepted: data.termsAccepted,
      marketing: data.marketing ?? false,
    });
  };

  const error = consent.error as ApiError | null;

  const noticeEn = 'Account and contact information is used to manage your profile, applications and claims.';
  const noticeRw = 'Amakuru ya konti n’ayo kukugeraho akoreshwa mu gucunga konti, ubusabe bw’ubwishingizi n’indishyi.';

  return (
    <div className="space-y-6">
      <AuthHeader />
      <section>
        <h2 className="text-2xl font-bold text-brand-primary">{t('consentTitle')}</h2>
        <p className="mt-1 text-sm text-brand-muted">{t('consentSubtitle')}</p>
      </section>

      <div className="rounded-xl border border-brand-border bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-brand-primary">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-sm font-semibold">{locale === 'rw' ? 'Amakuru yawe' : 'Your data'}</span>
          </div>
          <div className="flex gap-1 rounded-full bg-brand-surface-container p-1">
            <button
              type="button"
              onClick={() => setNoticeLang('en')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-all',
                noticeLang === 'en'
                  ? 'bg-brand-primary text-white'
                  : 'text-brand-muted hover:bg-brand-surface-container-low'
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setNoticeLang('rw')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-all',
                noticeLang === 'rw'
                  ? 'bg-brand-primary text-white'
                  : 'text-brand-muted hover:bg-brand-surface-container-low'
              )}
            >
              Kinyarwanda
            </button>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-brand-primary-dark">
          {noticeLang === 'en' ? noticeEn : noticeRw}
        </p>
        <div className="flex gap-4 pt-3 text-sm text-brand-primary underline">
          <Link target="_blank" href="/privacy">{locale === 'rw' ? 'Kurinda amakuru' : 'Privacy'}</Link>
          <Link target="_blank" href="/terms">{locale === 'rw' ? 'Amabwiriza' : 'Terms'}</Link>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && <Alert variant="error">{error.message}</Alert>}
        <Checkbox label={s('privacy')} checked={privacy} onChange={e => setPrivacy(e.target.checked)} />
        {demo && <Checkbox label={s('demo')} checked={ack} onChange={e => setAck(e.target.checked)} />}
        <Controller
          name="dataProcessing"
          control={control}
          render={({ field }) => (
            <Checkbox
              label={t('consentData')}
              checked={field.value === true}
              onChange={(e) => field.onChange(e.target.checked)}
              error={errors.dataProcessing?.message}
            />
          )}
        />
        <Controller
          name="marketing"
          control={control}
          render={({ field }) => (
            <Checkbox
              label={t('consentMarketing')}
              checked={!!field.value}
              onChange={(e) => field.onChange(e.target.checked)}
            />
          )}
        />
        <Controller
          name="termsAccepted"
          control={control}
          render={({ field }) => (
            <Checkbox
              label={t('consentTerms')}
              checked={field.value === true}
              onChange={(e) => field.onChange(e.target.checked)}
              error={errors.termsAccepted?.message}
            />
          )}
        />
        <Button
          type="submit"
          className="w-full gap-2 py-6 text-base"
          variant="pill-accent"
          loading={consent.isPending}
          disabled={!canSubmit}
        >
          I Agree &amp; Continue
          <ArrowRight className="h-5 w-5" />
        </Button>
      </form>
    </div>
  );
}
