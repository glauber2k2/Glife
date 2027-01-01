import { describe, expect, it } from 'vitest';

import { backupText, isOnlyHere, masterFeedback, masterReady, openProblemText, trashText, whenText } from '../src/features/vault/data/vaultText';

const now = new Date(2026, 11, 31, 20, 0);
const iso = (...a: [number, number, number, number?, number?]) => new Date(...a).toISOString();

describe('textos do cofre', () => {
  it('datas', () => {
    expect(whenText(iso(2026, 11, 31, 9, 5), now)).toBe('hoje às 09:05');
    expect(whenText(iso(2026, 11, 30, 22, 10), now)).toBe('ontem às 22:10');
    expect(whenText(iso(2026, 10, 12), now)).toBe('12/11/2026');
    expect(trashText(iso(2026, 11, 27, 20), now)).toBe('Some em 26 dias');
    expect(trashText(iso(2026, 10, 1), now)).toBe('Some depois do próximo backup');
  });

  it('senha-mestra: curta, óbvia, boa; as duas têm que bater', () => {
    expect(masterFeedback('')).toBeNull();
    expect(masterFeedback('curta')?.ok).toBe(false);
    expect(masterFeedback('123456789012')?.ok).toBe(false);
    expect(masterFeedback('farol-manga-neblina-tambor-quintal')).toEqual({ ok: true, text: 'Muito forte' });
    expect(masterReady('farol manga neblina', 'farol  manga neblina ')).toBe(true);
    expect(masterReady('farol manga neblina', 'farol manga')).toBe(false);
  });

  it('espera em segundos ou minutos; cancelar não é erro', () => {
    expect(openProblemText({ ok: false, reason: 'wait', ms: 29_500 }, 'master')).toContain('30 s');
    expect(openProblemText({ ok: false, reason: 'wait', ms: 300_000 }, 'master')).toContain('5 min');
    expect(openProblemText({ ok: false, reason: 'cancel' }, 'biometrics')).toBeNull();
  });

  it('"só aqui" espera um minuto: o envio normal leva segundos', () => {
    const item = { id: 'i', deletedAt: null, unsent: true, versions: [{ id: 'v', sealed: 's', createdAt: now.toISOString() }] };
    expect(isOnlyHere(item, now.getTime() + 20_000)).toBe(false);
    expect(isOnlyHere(item, now.getTime() + 61_000)).toBe(true);
    expect(isOnlyHere({ ...item, unsent: false }, now.getTime() + 61_000)).toBe(false);
  });

  it('backup parado não parece em dia', () => {
    const base = { files: [{ uri: 'x', at: null }], lastAt: iso(2026, 11, 30, 22, 10), lastTestAt: null, stamp: null, problem: null };
    expect(backupText(base, 'drive', now)).toBe('Google Drive, ontem às 22:10, conferido');
    expect(backupText({ ...base, problem: 'failed' }, 'drive', now)).toContain('falhou');
    expect(backupText({ ...base, files: [] }, 'drive', now)).toBe('Ainda não escolhido');
  });
});
