import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { Literata_200ExtraLight, Literata_300Light, Literata_400Regular, Literata_500Medium, Literata_600SemiBold } from '@expo-google-fonts/literata';
import { Outfit_200ExtraLight, Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider as NavigationThemeProvider, usePathname } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { LocalDb } from '@glife/domain/core';
import { Alert, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BlankStack as Stack } from 'react-native-screen-transitions/expo-router';

import { AiToolsProvider, GlifePillButton, aiLocalTables, aiTableLabels, aiTables } from '@/features/ai';
import { AppLockGate, AppLockProvider, createDeviceAppLock, deviceBiometrics, useAppLock } from '@/features/app-lock';
import { AuthProvider, ConsentResume, createSupabaseAuthService, createSupabaseOAuthConsent, OAuthConsentProvider, useAuth, useConsentInProgress } from '@/features/auth';
import { AgendaProvider, useAgendaAiTools, useAgendaLinkerPort, useAgendaTaggedSource, agendaTableLabels, agendaTables, useAgendaTargetSources } from '@/features/agenda';
import { BibleDownloadNotice, BibleProvider, createBibleDownloadController, bibleHref, bibleLocalTables, bibleTableLabels, bibleTables } from '@/features/bible';
import { DietProvider, dietTableLabels, dietTables, useDietTargetSources } from '@/features/diet';
import {
  FinanceProvider,
  createCdiClient,
  createEdgeOpenFinanceClient,
  createOpenFinancePrefsStore,
  createEdgeQuoteClient,
  financeLocalTables,
  financeTableLabels,
  financeTables,
  openFinanceTableLabels,
  openFinanceTables,
  useFinanceTaggedSource,
  useFinanceAiTools,
  useFinanceTargetSources,
} from '@/features/finance';
import { GalleryProvider, useGallerySearchSources, clearGalleryOnSignOut, createMediaApi, galleryLocalTables, galleryTableLabels, galleryTables } from '@/features/gallery';
import { InboxProvider, drainInboxWrites, inboxLocalTables } from '@/features/inbox';
import { EventLinkerProvider, LinksProvider, NoteLinkerProvider, TaggedItemsProvider, TargetsProvider, linksTableLabels, linksTables, useLinksSearchSources } from '@/features/links';
import {
  NotesProvider,
  useNotesAiTools,
  notesSearchIndex,
  notesTableLabels,
  notesTables,
  useNotesSearchSources,
  useNotesTaggedSource,
  useNotesLinkerPort,
  useNotesTargetSource,
} from '@/features/notes';
import { SearchProvider, useSearchShortcut } from '@/features/search';
import { ServersProvider, createServerSignalsClient, createServerSignalsStore } from '@/features/settings';
import { FirstSyncGate, NoticesSync, NotificationsProvider, WidgetsSync, clearWidgets } from '@/features/today';
import { VaultProvider, createUploadOutcome, forgetVaultKey, leaveVaultFill, stashUnsent, vaultLocalTables, vaultTableLabels, vaultTables } from '@/features/vault';
import { installIdGenerator } from '@/shared/lib/ids';
import { MoneyVisibilityProvider } from '@/shared/lib/MoneyVisibility';
import { createMoneyVisibilityStore } from '@/shared/lib/moneyVisibilityStore';
import { installCrashReport, takeCrashReport, type GlobalErrorUtils } from '@/shared/lib/crashReport';
import { createSeenStore } from '@/shared/lib/seenStore';
import { SyncStatusProvider, createLocalSync, type LocalSync } from '@/shared/lib/powersync';
import { createNoticeScheduler } from '@/shared/lib/notices';
import { getCachedSupabaseSession, getSupabase } from '@/shared/lib/supabase';
import { toNavigationTheme } from '@/shared/navigation/navigationTheme';
import { createScreenTransitions, type ScreenTransitionLifecycle } from '@/shared/navigation/screenTransitions';
import { navigationSceneLayout } from '@/shared/navigation/sceneLayout';
import { AppShell } from '@/shared/navigation/AppShell';
import { createSideNavStore } from '@/shared/navigation/sideNavStore';
import { SEARCH_ACTIONS } from '@/shared/navigation/searchActions';
import { GlifeAskProvider, type GlifeAskProps } from '@/shared/navigation/GlifeAsk';
import { ThemeProvider, ToastProvider, createThemePreferenceStore, makeStyles, useFrame, useReduceMotion, useTheme } from '@/shared/ui';

installIdGenerator();
// Raiz de composição: aqui as interfaces recebem as implementações concretas.
const themePreferenceStore = createThemePreferenceStore(AsyncStorage);
// "Ocultar valores" (olhinho de Finanças): preferência do aparelho, lembrada ao fechar e abrir o app.
const moneyVisibilityStore = createMoneyVisibilityStore(AsyncStorage);
// Menu lateral recolhido (notebook e desktop): preferência do aparelho.
const sideNavStore = createSideNavStore(AsyncStorage);
const authService = createSupabaseAuthService(getSupabase(), getCachedSupabaseSession);
const oauthConsent = createSupabaseOAuthConsent(getSupabase());
// Cotações de ações, FIIs e cripto pela Edge Function `quotes` (chaves das APIs só no servidor).
const quoteClient = createEdgeQuoteClient(getSupabase());
// CDI do Banco Central, para comparar com a rentabilidade da carteira.
const cdiClient = createCdiClient();
const openFinanceClient = createEdgeOpenFinanceClient(getSupabase());
// Fotos: endereços temporários do armazenamento pela Edge Function `media-sign`.
const mediaApi = createMediaApi(getSupabase());
// Antipausa: sinais que o vigia grava no Supabase (Ajustes › Servidores).
const serverSignals = createServerSignalsClient(getSupabase());
const serverSignalsStore = createServerSignalsStore(AsyncStorage);
const openFinancePrefs = createOpenFinancePrefsStore(AsyncStorage);
// Bloqueio local: senha do app (scrypt no armazenamento seguro) e biometria forte do aparelho.
const appLock = createDeviceAppLock();
const signOut = () => authService.signOut();
// Banco local com as tabelas das features; sincroniza com o Supabase via PowerSync.
const localSync: LocalSync = createLocalSync({ ...notesTables, ...linksTables, ...financeTables, ...financeLocalTables, ...openFinanceTables, ...agendaTables, ...dietTables, ...galleryTables, ...galleryLocalTables, ...bibleTables, ...bibleLocalTables, ...aiTables, ...aiLocalTables, ...inboxLocalTables, ...vaultTables, ...vaultLocalTables }, [notesSearchIndex], createUploadOutcome(() => localSync.db));
const bibleDownloads = createBibleDownloadController(localSync.db);
const clearSignedOutSession = async () => {
  await bibleDownloads.cancelAndDrain();
  await drainInboxWrites(localSync.db);
  await clearGalleryOnSignOut();
  // Antes do banco: um widget que falhe não pode deixar os dados locais para trás.
  await clearWidgets().catch((e) => console.warn('Widgets não limpos', e));
  // Senhas que o servidor ainda não tem ficam guardadas, cifradas, até a próxima entrada. Se não der, a saída para aqui.
  await leaveVaultFill(localSync.db);
  await stashUnsent(localSync.db, AsyncStorage);
  await forgetVaultKey();
  await localSync.clearForSignOut();
  await appLock.forget();
  await deviceBiometrics.disarm();
};
/** Nome de cada tabela (fila de envio e contagens de Ajustes › Sincronização), entregue por cada módulo. */
const syncLabels = { ...notesTableLabels, ...linksTableLabels, ...financeTableLabels, ...openFinanceTableLabels, ...agendaTableLabels, ...dietTableLabels, ...galleryTableLabels, ...bibleTableLabels, ...aiTableLabels, ...vaultTableLabels };
/** Avisos locais do aparelho (agenda e dieta); no web não faz nada. */
const noticeScheduler = createNoticeScheduler();
/** "Visto até" da central de notificações (preferência do aparelho). */
const seenStore = createSeenStore(AsyncStorage);
void SplashScreen.preventAutoHideAsync();
// Erro que fechar o app fica guardado no aparelho e aparece uma vez na próxima abertura (nada é enviado).
installCrashReport(AsyncStorage, (globalThis as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils);

/** Busca universal: cada feature entrega as suas fontes; Ctrl+K só com acesso completo e app desbloqueado. */
/** "Perguntar ao Glife" largo das telas (leitor da Bíblia): o botão da IA com o gesto de voz. */
const renderGlifePill = (props: GlifeAskProps) => <GlifePillButton {...props} />;

/** Glife IA: cada feature entrega seu kit de ferramentas; o registro de ações fica no banco local. */
function AiComposition({ db, userId, children }: { db: LocalDb | null; userId: string | null; children: ReactNode }) {
  const notes = useNotesAiTools();
  const agenda = useAgendaAiTools();
  const finance = useFinanceAiTools();
  const kits = useMemo(() => [notes, agenda, finance], [notes, agenda, finance]);
  return (
    <AiToolsProvider db={db} kits={kits} userId={userId}>
      <GlifeAskProvider render={renderGlifePill}>{children}</GlifeAskProvider>
    </AiToolsProvider>
  );
}

function SearchComposition({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const notes = useNotesSearchSources();
  const links = useLinksSearchSources();
  const gallery = useGallerySearchSources();
  const sources = useMemo(() => [...notes, ...links, ...gallery], [notes, links, gallery]);
  const { locked } = useAppLock();
  useSearchShortcut(enabled && !locked);
  return (
    <SearchProvider sources={sources} actions={SEARCH_ACTIONS}>
      {children}
    </SearchProvider>
  );
}

/** Cofre de senhas: tranca junto com o bloqueio do Glife. */
function VaultComposition({ userId, children }: { userId: string | null; children: ReactNode }) {
  const { locked, withSystemPrompt } = useAppLock();
  return (
    <VaultProvider db={localSync.db} userId={userId} client={getSupabase} storage={AsyncStorage} appLocked={locked} prompt={withSystemPrompt}>
      {children}
    </VaultProvider>
  );
}

/** Tela de uma tag: cada feature diz como mostrar os seus itens com tag (registro aberto da feature links). */
function TaggedComposition({ children }: { children: ReactNode }) {
  const notes = useNotesTaggedSource();
  const finance = useFinanceTaggedSource();
  const agenda = useAgendaTaggedSource();
  const sources = useMemo(() => [notes, finance, agenda].filter((s) => s !== null), [notes, finance, agenda]);
  return <TaggedItemsProvider sources={sources}>{children}</TaggedItemsProvider>;
}

/** Endereços sem UUID que um módulo abre: a Bíblia pela referência OSIS. */
const ADDRESSES = [{ type: 'bible' as const, href: bibleHref }];

/** Alvos de vínculos e avisos: cada módulo diz a tabela, a tela e como restaurar ("item não encontrado"). */
function TargetsComposition({ children }: { children: ReactNode }) {
  const notes = useNotesTargetSource();
  const noteLinker = useNotesLinkerPort();
  const eventLinker = useAgendaLinkerPort();
  const finance = useFinanceTargetSources();
  const agenda = useAgendaTargetSources();
  const diet = useDietTargetSources();
  const sources = useMemo(() => [notes, ...finance, ...diet, ...agenda].filter((s) => s !== null), [notes, finance, agenda, diet]);
  return (
    <TargetsProvider sources={sources} addresses={ADDRESSES}>
      <NoteLinkerProvider port={noteLinker}>
        <EventLinkerProvider port={eventLinker}>{children}</EventLinkerProvider>
      </NoteLinkerProvider>
    </TargetsProvider>
  );
}

function RootStack() {
  const t = useTheme();
  const s = useNavigationStyles();
  const reduceMotion = useReduceMotion();
  const navigationTheme = useMemo(() => toNavigationTheme(t), [t]);
  const { state, sessionKey } = useAuth();
  // A mesma identidade durante a sessão; a troca de dono remonta o navegador e reinicia sua rota inicial.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const motionLifecycle = useMemo<ScreenTransitionLifecycle>(() => ({}), [sessionKey, state?.userId]);
  const stage = state?.stage;
  const { wide } = useFrame();
  const framed = wide && stage === 'ready';
  const screenOptions = useMemo(() => createScreenTransitions(t, reduceMotion, motionLifecycle, framed), [t, reduceMotion, motionLifecycle, framed]);
  // Enquanto a sessão guardada é lida, a splash continua na tela.
  useEffect(() => {
    if (stage) void SplashScreen.hideAsync();
  }, [stage]);
  // O app fechou por um erro na última vez: mostra o motivo uma vez (para fotografar e mandar).
  useEffect(() => {
    void takeCrashReport(AsyncStorage).then((r) => r && Alert.alert('O Glife fechou por um erro', `${r.at}\n\n${r.message}`));
  }, []);
  // Autorizando o conector do Claude: não baixa os dados neste navegador (só aprova o acesso).
  const consenting = useConsentInProgress(usePathname());
  const holdSync = consenting && stage === 'ready';
  // Sincroniza só com MFA concluído; ao sair, apaga o banco local.
  useEffect(() => {
    if (stage && stage !== 'signed_out' && !holdSync) void localSync.apply(stage);
  }, [stage, sessionKey, holdSync]);
  if (!stage) return null;

  // Dados locais só com sessão aal2; ao sair, os provedores ficam sem repositório.
  const userId = stage === 'ready' ? (state?.userId ?? null) : null;
  return (
    <AppLockProvider key={`${sessionKey}/${state?.userId ?? 'none'}`} lock={appLock} bio={deviceBiometrics} signedOut={stage === 'signed_out'} signOut={signOut}>
    <SyncStatusProvider sync={localSync} labels={syncLabels}>
      <NotesProvider db={localSync.db} userId={userId} storage={AsyncStorage}>
        <LinksProvider db={localSync.db} userId={userId}>
          <FinanceProvider db={localSync.db} userId={userId} quotes={quoteClient} cdi={cdiClient} openFinance={openFinanceClient} openFinancePrefs={openFinancePrefs} notify={noticeScheduler.showNow}>
          <AgendaProvider db={localSync.db} userId={userId}>
          <DietProvider db={localSync.db} userId={userId}>
          <GalleryProvider db={localSync.db} userId={userId} api={mediaApi}>
          <BibleProvider db={localSync.db} userId={userId} storage={AsyncStorage} downloadController={bibleDownloads}>
          <InboxProvider db={localSync.db} userId={userId}>
          <ServersProvider client={serverSignals} store={serverSignalsStore} enabled={userId !== null && !holdSync}>
          <NotificationsProvider store={seenStore} scheduler={noticeScheduler}>
          <SearchComposition enabled={stage === 'ready'}>
          <TaggedComposition>
          <TargetsComposition>
          <AiComposition db={userId ? localSync.db : null} userId={userId}>
          <ToastProvider>
          <VaultComposition userId={userId}>
            {/* Dentro do aviso (toast): um "Feito" do aviso que falhar diz o motivo. */}
            <NoticesSync scheduler={noticeScheduler} signedOut={stage === 'signed_out'} />
            <WidgetsSync userId={userId} signedOut={stage === 'signed_out'} />
            <BibleDownloadNotice />
            {/* Depois do login e do MFA, volta para a autorização do conector que estava esperando. */}
            <ConsentResume />
            <NavigationThemeProvider value={navigationTheme}>
              <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
              {/* Com sessão pronta, nada do app aparece sem a senha do app ou a biometria. */}
              <AppLockGate active={stage === 'ready'}>
              {/* Primeiro acesso do aparelho: traz os dados uma vez (depois do bloqueio); nas outras aberturas, nada. */}
              <FirstSyncGate active={stage === 'ready' && !holdSync}>
              {/* Política por contexto para todas as rotas, incluindo as descobertas automaticamente pelo Router. */}
              <View style={s.host}>
              <AppShell enabled={stage === 'ready'} store={sideNavStore}>
              <Stack screenOptions={screenOptions} screenLayout={navigationSceneLayout}>
                {/* O app só abre com sessão aal2; o banco também recusa qualquer outra (RLS). */}
                <Stack.Protected guard={stage === 'ready'}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="caixa-de-entrada" />
                  <Stack.Screen name="ajustes" />
                  <Stack.Screen name="ajustes/sincronizacao" />
                  <Stack.Screen name="ajustes/servidores" />
                  <Stack.Screen name="nao-encontrado" />
                  <Stack.Screen name="busca" />
                  <Stack.Screen name="notificacoes" />
                  <Stack.Screen name="nota/nova" />
                  <Stack.Screen name="nota/[id]" />
                  <Stack.Screen name="pastas" />
                  <Stack.Screen name="pasta/[id]" />
                  <Stack.Screen name="lixeira" />
                  <Stack.Screen name="tags" />
                  <Stack.Screen name="tags/[id]" />
                  <Stack.Screen name="ia/index" />
                  <Stack.Screen name="ia/conversas" />
                  <Stack.Screen name="ia/ajustes" />
                  <Stack.Screen name="financas/fatura/[id]" />
                  <Stack.Screen name="financas/conta/[id]" />
                  <Stack.Screen name="financas/nova-conta" />
                  <Stack.Screen name="financas/recorrentes" />
                  <Stack.Screen name="financas/recorrente/[id]" />
                  <Stack.Screen name="financas/orcamentos" />
                  <Stack.Screen name="financas/categorias" />
                  <Stack.Screen name="financas/categoria/[id]" />
                  <Stack.Screen name="financas/contas" />
                  <Stack.Screen name="financas/caixinhas/index" />
                  <Stack.Screen name="financas/caixinhas/formulario" />
                  <Stack.Screen name="financas/graficos" />
                  <Stack.Screen name="financas/grafico/[categoria]" />
                  <Stack.Screen name="biblia/[livro]/[cap]" />
                  <Stack.Screen name="biblia/traducoes" />
                  <Stack.Screen name="biblia/livros" />
                  <Stack.Screen name="agenda/mes" />
                  <Stack.Screen name="agenda/evento/novo" />
                  <Stack.Screen name="agenda/evento/[id]" />
                  <Stack.Screen name="agenda/lembrete/novo" />
                  <Stack.Screen name="agenda/lembrete/[id]" />
                  <Stack.Screen name="dieta" />
                  <Stack.Screen name="dieta/historico" />
                  <Stack.Screen name="dieta/refeicao/novo" />
                  <Stack.Screen name="dieta/refeicao/[id]" />
                  <Stack.Screen name="dieta/registro/novo" />
                  <Stack.Screen name="dieta/registro/[id]" />
                  <Stack.Screen name="galeria/index" />
                  <Stack.Screen name="galeria/foto/[id]" />
                  <Stack.Screen name="galeria/album/[id]" />
                  <Stack.Screen name="galeria/lixeira" />
                  <Stack.Screen name="senhas/index" />
                  <Stack.Screen name="senhas/[id]/index" />
                  <Stack.Screen name="senhas/[id]/editar" />
                  <Stack.Screen name="senhas/nova" />
                  <Stack.Screen name="senhas/importar" />
                  <Stack.Screen name="senhas/lixeira" />
                  <Stack.Screen name="senhas/seguranca" />
                  <Stack.Screen name="senhas/criar-cofre" />
                  <Stack.Screen name="senhas/recuperar" />
                  <Stack.Screen name="senhas/novo-kit" />
                  <Stack.Screen name="seguranca" />
                  <Stack.Screen name="trocar-senha" />
                </Stack.Protected>
                <Stack.Protected guard={stage === 'signed_out' || stage === 'unavailable'}>
                  <Stack.Screen name="entrar" />
                </Stack.Protected>
                <Stack.Protected guard={stage === 'enroll_mfa' || stage === 'verify_mfa'}>
                  <Stack.Screen name="verificacao" />
                </Stack.Protected>
                {/* Autorização do conector MCP: aberta em qualquer etapa; a própria tela manda para Entrar/Verificação. */}
                <Stack.Screen name="oauth/consent" />
              </Stack>
              </AppShell>
              </View>
              </FirstSyncGate>
              </AppLockGate>
            </NavigationThemeProvider>
          </VaultComposition>
          </ToastProvider>
          </AiComposition>
          </TargetsComposition>
          </TaggedComposition>
          </SearchComposition>
          </NotificationsProvider>
          </ServersProvider>
          </InboxProvider>
          </BibleProvider>
          </GalleryProvider>
          </DietProvider>
          </AgendaProvider>
          </FinanceProvider>
        </LinksProvider>
      </NotesProvider>
    </SyncStatusProvider>
    </AppLockProvider>
  );
}

const useNavigationStyles = makeStyles((t) => ({
  host: { flex: 1, backgroundColor: t.colors.bg },
}));

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Outfit_200ExtraLight,
    Outfit_300Light,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Literata_200ExtraLight,
    Literata_300Light,
    Literata_400Regular,
    Literata_500Medium,
    Literata_600SemiBold,
    DMMono_400Regular,
    DMMono_500Medium,
  });

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      {/* Teclado: telas e folhas sobem para o campo focado não ficar escondido (Android edge-to-edge incluso). */}
      <KeyboardProvider>
        <ThemeProvider store={themePreferenceStore}>
          <MoneyVisibilityProvider store={moneyVisibilityStore}>
            <AuthProvider service={authService} onSignedOut={clearSignedOutSession}>
              <OAuthConsentProvider service={oauthConsent}>
                <RootStack />
              </OAuthConsentProvider>
            </AuthProvider>
          </MoneyVisibilityProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
