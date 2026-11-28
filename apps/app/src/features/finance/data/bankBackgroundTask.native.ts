// Android: tarefa em segundo plano (o sistema decide quando roda, no mínimo a cada 30 min) que confere movimentações
// novas do banco e avisa. Definida ao importar o módulo (exigência do TaskManager); ligada/desligada pelo app.
import { formatBRL } from '@glife/domain/finance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackgroundTaskResult, registerTaskAsync, unregisterTaskAsync } from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { createNoticeScheduler } from '@/shared/lib/notices';
import { getSupabase } from '@/shared/lib/supabase';

import { checkPendingBankImports } from './bankBackgroundCheck';
import { createOpenFinancePrefsStore } from './openFinancePrefs';

const TASK = 'glife-bank-check';
const MINIMUM_INTERVAL_MIN = 30;

TaskManager.defineTask(TASK, async () => {
  try {
    const supabase = getSupabase();
    const prefs = createOpenFinancePrefsStore(AsyncStorage);
    await checkPendingBankImports({
      signedIn: async () => !!(await supabase.auth.getSession()).data.session,
      prefs: () => prefs.load(),
      lastNotified: () => prefs.lastNotified(),
      setLastNotified: (iso) => prefs.setLastNotified(iso),
      fetchPending: async (since) => {
        const { data, error } = await supabase
          .from('bank_imports')
          .select('created_at, amount_cents, direction, description_raw')
          .eq('status', 'pending')
          .is('deleted_at', null)
          .gt('created_at', since)
          .order('created_at')
          .limit(50);
        if (error) throw error;
        return data ?? [];
      },
      bankName: async () => {
        const { data } = await supabase.from('bank_connections').select('bank_name').neq('status', 'disconnected').is('deleted_at', null);
        const names = [...new Set((data ?? []).map((r: { bank_name: string }) => r.bank_name))];
        return names.length === 1 ? names[0]! : 'banco';
      },
      showNow: (n) => createNoticeScheduler().showNow(n),
      money: (c) => formatBRL(c),
    });
    return BackgroundTaskResult.Success;
  } catch {
    return BackgroundTaskResult.Failed;
  }
});

/** Liga quando há banco conectado e os avisos estão ligados; desliga no contrário. Falha só registra. */
export async function enableBankBackgroundCheck(on: boolean): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TASK);
    if (on && !registered) await registerTaskAsync(TASK, { minimumInterval: MINIMUM_INTERVAL_MIN });
    if (!on && registered) await unregisterTaskAsync(TASK);
  } catch (e) {
    console.warn('Falha ao ajustar a conferência em segundo plano', e);
  }
}
