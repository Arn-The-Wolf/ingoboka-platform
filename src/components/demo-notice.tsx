'use client';

import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { demo } from '@/lib/mode';
import { Link } from '@/i18n/routing';

export function DemoNotice({ support = false, policy = false, upload = false }) {
  const t = useTranslations('safety');
  if (!demo && !support) return null;
  return (
    <aside className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-brand-primary-light px-4 py-2 text-center text-xs font-medium leading-5 text-brand-primary-dark">
      {demo && <><Info aria-hidden size={16} /><span>{t(policy ? 'policy' : upload ? 'upload' : 'banner')}</span></>}
      {support && <Link href="/complaints" className="font-semibold underline">{t('help')}</Link>}
    </aside>
  );
}
