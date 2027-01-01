// O que os formulários do cofre têm em comum: ponto de partida, rascunho selado, erro no campo certo e gravação única.
import { blankContent, type ItemContent } from '@glife/domain/vault';
import { useEffect, useRef, useState } from 'react';

import { errorText } from '@/shared/lib/errorText';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { useToast } from '@/shared/ui';

import { readForm, type FormField, type FormMode } from '../data/vaultForm';
import { useVault, type VaultEntry } from './VaultProvider';

export interface FormProblem {
  field: FormField;
  message: string;
  /** muda a cada tentativa: o campo treme de novo */
  attempt: number;
}

export function useVaultForm(entry: VaultEntry | null, kind: ItemContent['kind']) {
  const toast = useToast();
  const { save, draft, touch } = useVault();
  const draftKey = entry?.id ?? `nova-${kind}`;
  const [start] = useState<ItemContent>(() => entry?.content ?? blankContent(kind, new Date().toISOString()));
  const [restored] = useState(() => draft.take(draftKey));
  const [form, setForm] = useState<ItemContent>(() => {
    const first = restored?.content ?? start;
    return first.sites.length ? first : { ...first, sites: [''] };
  });
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const set = (patch: Partial<ItemContent>) => {
    setForm((f) => ({ ...f, ...patch }));
    setProblem(null);
  };
  const leave = () => {
    draft.drop(draftKey);
    goBackOr('/senhas');
  };
  /** Grava uma vez só. Devolve o que foi gravado, ou null se algo impediu. */
  const submit = async (content: ItemContent, before?: () => Promise<void>): Promise<{ id: string; content: ItemContent } | null> => {
    if (busy.current) return null;
    const read = readForm(content, kind === 'login' && (!entry || !!start.password));
    if (!read.ok) {
      setProblem((p) => ({ field: read.field, message: read.message, attempt: (p?.attempt ?? 0) + 1 }));
      return null;
    }
    busy.current = true;
    setSaving(true);
    try {
      await before?.();
      const id = await save(entry?.id ?? null, read.content);
      draft.drop(draftKey);
      return { id, content: read.content };
    } catch (e) {
      toast({ message: errorText(e) });
      busy.current = false;
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { start, restored, form, set, setForm, problem, saving, submit, leave, draftKey, touch, draft };
}

/** Guarda o rascunho selado enquanto há algo a perder: se o cofre trancar no meio, volta ao abrir. */
export function useSealedDraft(f: Pick<ReturnType<typeof useVaultForm>, 'draft' | 'draftKey' | 'touch'>, content: ItemContent, mode: FormMode, dirty: boolean) {
  const { draft, draftKey, touch } = f;
  useEffect(() => {
    touch();
    if (dirty) draft.keep(draftKey, { ...content, sites: content.sites.map((x) => x.slice(0, 253)) }, mode);
    else draft.drop(draftKey);
  }, [content, mode, dirty, draft, draftKey, touch]);
}
