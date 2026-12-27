'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { demo } from '@/lib/mode';

export interface Acceptance {
  productTerms: boolean;
  sharing: boolean;
  demoAcknowledged: boolean;
  language: string;
}

export function ApplicationConsent({ onChange, assisted = false }: {
  onChange: (value: Acceptance | null) => void;
  assisted?: boolean;
}) {
  const t = useTranslations('safety');
  const language = useLocale();
  const [values, setValues] = useState({ productTerms: false, sharing: false, demoAcknowledged: false });
  const labels = { productTerms: t('terms'), sharing: t('share'), demoAcknowledged: t('demo') };
  return <fieldset className="space-y-3 rounded-xl border bg-white p-4 text-sm">
    {assisted && <legend>{language === 'rw' ? 'Sobanurira umukiriya. Emeza gusa ibyo yemeye.' : 'Explain each item. Record only what the customer explicitly accepts.'}</legend>}
    {(Object.keys(labels) as Array<keyof typeof labels>).map(key =>
      (demo || key !== 'demoAcknowledged') && <label key={key} className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={values[key]} onChange={event => {
          const next = { ...values, [key]: event.target.checked };
          setValues(next);
          onChange(next.productTerms && next.sharing && (!demo || next.demoAcknowledged) ? { ...next, language } : null);
        }} />
        {labels[key]}
      </label>)}
  </fieldset>;
}
