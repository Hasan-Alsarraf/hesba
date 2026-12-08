import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toastContext';
import { useSubscribable } from '../useSubscribable';
import { install$, promptInstall } from './installState';

/**
 * One "Install" action for every device: the browser's own dialog where it exists (Android and
 * desktop Chrome/Edge), otherwise our step-by-step sheet (iPhone, Firefox, Safari...).
 */
export function useInstall() {
  const { t } = useTranslation();
  const toast = useToast();
  const state = useSubscribable(install$);
  const [stepsOpen, setStepsOpen] = useState(false);

  const install = async () => {
    const r = await promptInstall();
    if (r === 'unavailable') setStepsOpen(true);
    else if (r === 'accepted') toast.show({ message: t('install.accepted') });
  };

  return { installed: state.installed, install, stepsOpen, closeSteps: () => setStepsOpen(false) };
}
