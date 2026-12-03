import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { resumeTarget } from '../data/consentFlow';
import { useAuth } from '../hooks/AuthProvider';
import { useOAuthConsentContext } from '../hooks/OAuthConsentProvider';

/** Depois do login e do MFA, volta para a autorização que estava esperando (em vez da Início). */
export function ConsentResume() {
  const stage = useAuth().state?.stage;
  const { pending } = useOAuthConsentContext();
  const router = useRouter();
  useEffect(() => {
    if (!stage) return;
    const target = resumeTarget(stage, pending);
    if (target) router.replace(target as never);
  }, [stage, pending, router]);
  return null;
}
