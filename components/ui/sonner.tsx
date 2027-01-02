'use client';

import { useTheme } from 'next-themes';
import { useLanguage } from '@/context/LanguageContext';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import {
  IconCircleCheck,
  IconInfoCircle,
  IconAlertTriangle,
  IconAlertOctagon,
  IconLoader,
} from '@tabler/icons-react';

const Toaster = () => {
  const { theme = 'system' } = useTheme();
  const { t } = useLanguage();

  return (
    <Sonner
      position="top-right"
      duration={4500}
      visibleToasts={3}
      closeButton
      richColors={false}
      theme={theme as ToasterProps['theme']}
      className="toaster group"
      icons={{
        success: <IconCircleCheck className="size-4" />,
        info: <IconInfoCircle className="size-4" />,
        warning: <IconAlertTriangle className="size-4" />,
        error: <IconAlertOctagon className="size-4" />,
        loading: <IconLoader className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: t('common.close'),
        classNames: {
          toast: 'silentra-toast group',
          success: 'silentra-toast-success',
          error: 'silentra-toast-error',
          warning: 'silentra-toast-warning',
          info: 'silentra-toast-info',
          loading: 'silentra-toast-loading',
          title: 'silentra-toast-title',
          description: 'silentra-toast-description',
          actionButton: 'silentra-toast-action',
          cancelButton: 'silentra-toast-cancel',
          closeButton: 'silentra-toast-close',
        },
      }}
    />
  );
};

export { Toaster };
