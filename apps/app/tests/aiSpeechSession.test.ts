import { describe, expect, it, vi } from 'vitest';

import { createVoice, type SpeechModule } from '../src/features/ai/data/speech';

type Listener = (e: unknown) => void;

function fakeModule() {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (name: string, e: unknown = null) => listeners.get(name)?.forEach((l) => l(e));
  const mod = {
    isRecognitionAvailable: () => true,
    requestPermissionsAsync: async () => ({ granted: true }),
    addListener: (name: string, l: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(l);
      return { remove: () => listeners.get(name)!.delete(l) };
    },
    start: vi.fn(() => emit('start')),
    stop: vi.fn(),
    abort: vi.fn(),
  };
  return { mod: mod as unknown as SpeechModule & typeof mod, emit };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('sessão de voz', () => {
  it('APK sem o módulo nativo: indisponível, sem quebrar', async () => {
    const voice = createVoice(async () => {
      throw new Error("Cannot find native module 'ExpoSpeechRecognition'");
    });
    expect((await voice.start(() => {}, () => {})).status).toBe('unavailable');
  });

  it('cancelar sempre aborta o reconhecimento', async () => {
    const { mod, emit } = fakeModule();
    const voice = createVoice(async () => mod);
    const r = await voice.start(() => {}, () => {});
    emit('end'); // fim espontâneo
    r.session!.cancel();
    expect(mod.abort).toHaveBeenCalledTimes(1);
  });

  it('a segunda sessão só começa quando a primeira terminou, e não ouve o fim da primeira', async () => {
    const { mod, emit } = fakeModule();
    const voice = createVoice(async () => mod, 50);
    const heard: string[] = [];
    const first = await voice.start(() => {}, () => {});
    const finishing = first.session!.finish(); // espera o "end"
    const secondP = voice.start((t) => heard.push(t), () => {});
    await flush();
    expect(mod.start).toHaveBeenCalledTimes(1); // a segunda ainda espera
    emit('end'); // fim da primeira
    await finishing;
    const second = await secondP;
    expect(mod.start).toHaveBeenCalledTimes(2);
    emit('result', { isFinal: false, results: [{ transcript: 'oi' }] });
    expect(heard).toEqual(['oi']);
    // terminar a segunda chama stop (o fim da primeira não marcou a segunda como encerrada)
    const done = second.session!.finish();
    emit('end');
    await done;
    expect(mod.stop).toHaveBeenCalledTimes(2);
  });
});

describe('voz no aparelho (Android)', () => {
  const onDeviceModule = (installed: string[]) => {
    const { mod, emit } = fakeModule();
    const extra = {
      supportsOnDeviceRecognition: () => true,
      getSupportedLocales: vi.fn(async () => ({ locales: ['pt-BR', 'en-US'], installedLocales: installed })),
      androidTriggerOfflineModelDownload: vi.fn(async () => ({ status: 'download_scheduled' })),
    };
    Object.assign(mod, extra);
    return { mod: mod as typeof mod & typeof extra, emit };
  };
  const optionsOf = (start: { mock: { calls: unknown[][] } }, i = 0) => start.mock.calls[i]?.[0] as Record<string, unknown>;

  it('com o pacote pt-BR instalado, reconhece no aparelho', async () => {
    const { mod } = onDeviceModule(['pt-BR']);
    const voice = createVoice(async () => mod, 50, async () => true);
    await voice.start(() => {}, () => {});
    expect(optionsOf(mod.start)).toMatchObject({ lang: 'pt-BR', requiresOnDeviceRecognition: true, androidRecognitionServicePackage: 'com.google.android.as' });
    expect(mod.androidTriggerOfflineModelDownload).not.toHaveBeenCalled();
  });

  it('aceita o nome do idioma com sublinhado', async () => {
    const { mod } = onDeviceModule(['pt_BR']);
    const voice = createVoice(async () => mod, 50, async () => true);
    await voice.start(() => {}, () => {});
    expect(optionsOf(mod.start).requiresOnDeviceRecognition).toBe(true);
  });

  it('sem o pacote: usa o serviço online e pede o download uma vez só', async () => {
    const { mod, emit } = onDeviceModule([]);
    const voice = createVoice(async () => mod, 50, async () => true);
    const a = await voice.start(() => {}, () => {});
    expect(optionsOf(mod.start).requiresOnDeviceRecognition).toBeUndefined();
    a.session!.cancel();
    emit('end');
    await voice.start(() => {}, () => {});
    expect(mod.androidTriggerOfflineModelDownload).toHaveBeenCalledTimes(1);
    expect(mod.androidTriggerOfflineModelDownload).toHaveBeenCalledWith({ locale: 'pt-BR' });
  });

  it('se o modo no aparelho falhar antes de começar, tenta online na mesma sessão', async () => {
    const { mod, emit } = onDeviceModule(['pt-BR']);
    mod.start.mockImplementationOnce(() => emit('error', { error: 'language-not-supported' }));
    const fails: string[] = [];
    const heard: string[] = [];
    const voice = createVoice(async () => mod, 50, async () => true);
    await voice.start((t) => heard.push(t), (m) => fails.push(m));
    expect(mod.start).toHaveBeenCalledTimes(2);
    expect(optionsOf(mod.start, 1).requiresOnDeviceRecognition).toBeUndefined();
    emit('result', { isFinal: true, results: [{ transcript: 'oi' }] });
    expect(heard).toEqual(['oi']);
    expect(fails).toEqual([]);
  });

  it('fora do Android não consulta o modo no aparelho', async () => {
    const { mod } = onDeviceModule(['pt-BR']);
    const voice = createVoice(async () => mod, 50);
    await voice.start(() => {}, () => {});
    expect(mod.getSupportedLocales).not.toHaveBeenCalled();
    expect(optionsOf(mod.start).requiresOnDeviceRecognition).toBeUndefined();
  });
});
