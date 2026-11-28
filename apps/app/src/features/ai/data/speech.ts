// Pedido por voz: usa o reconhecimento de voz do sistema em pt-BR. No Android, prefere reconhecer no próprio
// aparelho (serviço do Google com o pacote pt-BR instalado: mais rápido, sem rede, o áudio não sai do aparelho);
// sem o pacote, usa o serviço online e pede o download do pacote para as próximas vezes. No Chrome, o reconhecimento
// é o do navegador, que também envia o áudio ao Google. O Glife não grava nem guarda áudio; só o texto transcrito
// segue para a Glife IA.
// O módulo nativo é carregado só na hora (um APK sem ele não pode quebrar a barra de abas) e uma sessão por vez:
// a próxima só começa depois do fim da anterior, para o microfone nunca ficar ligado sem tela.
import { createTranscript } from './transcript';

export type VoiceStart = 'ok' | 'denied' | 'unavailable';

export interface VoiceSession {
  /** Para de ouvir e devolve o texto final (espera o último resultado por até `finishWait` ms). */
  finish(): Promise<string>;
  /** Para sem resultado. */
  cancel(): void;
}

interface Sub {
  remove(): void;
}
/** O pedaço do expo-speech-recognition que o app usa (injetável nos testes). */
export interface SpeechModule {
  isRecognitionAvailable(): boolean;
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  addListener(name: 'start' | 'end', l: () => void): Sub;
  addListener(name: 'result', l: (e: { isFinal: boolean; results: { transcript: string }[] }) => void): Sub;
  addListener(name: 'error', l: (e: { error: string }) => void): Sub;
  start(options: StartOptions): void;
  stop(): void;
  abort(): void;
  // reconhecimento no aparelho (Android 13+; ausentes em módulos antigos e nos testes)
  supportsOnDeviceRecognition?(): boolean;
  getSupportedLocales?(options: { androidRecognitionServicePackage?: string }): Promise<{ installedLocales: string[] }>;
  androidTriggerOfflineModelDownload?(options: { locale: string }): Promise<unknown>;
}

/** Onde reconhecer: no aparelho (serviço do Google) ou o padrão do sistema. */
interface Recognizer {
  requiresOnDeviceRecognition?: boolean;
  androidRecognitionServicePackage?: string;
}
type StartOptions = { lang: string; interimResults: boolean; continuous: boolean; addsPunctuation?: boolean } & Recognizer;

const LANG = 'pt-BR';
const FINISH_WAIT_MS = 1500;
/** Serviço de voz do Google que reconhece no aparelho (Android System Intelligence). */
const ON_DEVICE_SERVICE = 'com.google.android.as';
/** Erros que o modo no aparelho dá antes de começar quando não serve (sem pacote, serviço bloqueado). */
const ON_DEVICE_FAILURES = new Set(['language-not-supported', 'service-not-allowed', 'language-unavailable']);
const ON_DEVICE: Recognizer = { requiresOnDeviceRecognition: true, androidRecognitionServicePackage: ON_DEVICE_SERVICE };
const SYSTEM: Recognizer = {};

const isPtBr = (locale: string) => locale.replace('_', '-').toLowerCase() === LANG.toLowerCase();

const loadNative = async (): Promise<SpeechModule> =>
  (await import('expo-speech-recognition')).ExpoSpeechRecognitionModule as unknown as SpeechModule;
const isAndroidNative = async () => (await import('react-native')).Platform.OS === 'android';

export function createVoice(
  load: () => Promise<SpeechModule> = loadNative,
  finishWait = FINISH_WAIT_MS,
  isAndroid: () => Promise<boolean> = async () => false,
) {
  // termina quando a sessão anterior recebeu "end" (ou desistiu de esperar)
  let previous: Promise<void> = Promise.resolve();
  // escolha do reconhecedor, uma vez por execução (refeita só se o modo no aparelho falhar)
  let recognizer: Promise<Recognizer> | null = null;
  let askedDownload = false;

  async function chooseRecognizer(mod: SpeechModule): Promise<Recognizer> {
    try {
      if (!(await isAndroid()) || !mod.supportsOnDeviceRecognition?.() || !mod.getSupportedLocales) return SYSTEM;
      const { installedLocales } = await mod.getSupportedLocales({ androidRecognitionServicePackage: ON_DEVICE_SERVICE });
      if (installedLocales.some(isPtBr)) return ON_DEVICE;
      if (!askedDownload && mod.androidTriggerOfflineModelDownload) {
        // baixa o pacote pt-BR para as próximas vezes (no Android 14+, em segundo plano)
        askedDownload = true;
        void mod.androidTriggerOfflineModelDownload({ locale: LANG }).catch(() => undefined);
      }
    } catch {
      // serviço do Google ausente ou consulta recusada: fica o padrão do sistema
    }
    return SYSTEM;
  }

  async function start(onText: (text: string) => void, onFail: (message: string) => void): Promise<{ status: VoiceStart; session?: VoiceSession }> {
    let mod: SpeechModule;
    try {
      mod = await load();
      if (!mod.isRecognitionAvailable()) return { status: 'unavailable' };
    } catch {
      return { status: 'unavailable' }; // módulo nativo ausente (APK antigo) ou navegador sem suporte
    }
    const perm = await mod.requestPermissionsAsync().catch(() => null);
    if (!perm?.granted) return { status: 'denied' };

    await previous;
    recognizer ??= chooseRecognizer(mod);
    const where = await recognizer;
    let markEnded!: () => void;
    const ended = new Promise<void>((resolve) => (markEnded = resolve));
    previous = Promise.race([ended, new Promise<void>((r) => setTimeout(r, finishWait))]);

    const transcript = createTranscript();
    const base = { lang: LANG, interimResults: true, continuous: true, addsPunctuation: true };
    let retried = false;
    let live = false; // só depois do "start" desta sessão
    let isEnded = false;
    const subs: Sub[] = [
      mod.addListener('start', () => {
        live = true;
      }),
      mod.addListener('result', (e) => {
        if (!live) return;
        transcript.push(e.results[0]?.transcript ?? '', e.isFinal);
        onText(transcript.text());
      }),
      mod.addListener('error', (e) => {
        // o modo no aparelho não serviu antes de começar: tenta online nesta mesma sessão e não insiste mais nele
        if (!live && where === ON_DEVICE && !retried && ON_DEVICE_FAILURES.has(e.error)) {
          retried = true;
          recognizer = Promise.resolve(SYSTEM);
          mod.start({ ...base, ...SYSTEM });
          return;
        }
        // "no-speech"/"aborted" não são falhas para quem soltou o botão sem falar
        if (live && e.error !== 'no-speech' && e.error !== 'aborted') onFail('Não deu para ouvir agora. Tente de novo ou digite.');
      }),
      mod.addListener('end', () => {
        if (!live) return;
        isEnded = true;
        markEnded();
      }),
    ];
    const cleanup = () => subs.forEach((s) => s.remove());

    mod.start({ ...base, ...where });

    return {
      status: 'ok',
      session: {
        finish: async () => {
          mod.stop();
          if (!isEnded) await Promise.race([ended, new Promise((r) => setTimeout(r, finishWait))]);
          cleanup();
          return transcript.text();
        },
        cancel: () => {
          mod.abort();
          cleanup();
          markEnded();
        },
      },
    };
  }

  return { start };
}

/** A voz do app (uma sessão por vez). */
export const voice = createVoice(loadNative, FINISH_WAIT_MS, isAndroidNative);
