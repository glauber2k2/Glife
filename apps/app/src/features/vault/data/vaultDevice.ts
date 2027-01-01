// Site: sem módulo nativo. Copiar se limpa pelo navegador, imprimir usa a janela de impressão e o backup é baixado.
import * as Clipboard from 'expo-clipboard';

import { createSensitiveCopy } from './sensitiveCopy';
import type { VaultDeviceAccess } from './vaultDeviceTypes';

/** O navegador só deixa mexer na área de transferência com a página em foco. */
const whenFocused = (fn: () => Promise<void>): Promise<void> =>
  fn().catch(() => void window.addEventListener('focus', () => void fn().catch(() => undefined), { once: true }));

const copy = createSensitiveCopy({
  write: async (text) => (text ? void (await Clipboard.setStringAsync(text)) : whenFocused(() => navigator.clipboard.writeText(''))),
  async read() {
    // Ler sem permissão abriria uma pergunta do navegador um minuto depois de copiar.
    const allowed = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    return allowed.state === 'granted' ? navigator.clipboard.readText() : null;
  },
});

export const vaultDevice: VaultDeviceAccess = {
  files: null,
  onScreenOff: () => () => undefined,
  setSecure: () => undefined,
  copy,
  async print(html) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    frame.srcdoc = html;
    await new Promise<void>((resolve) => {
      frame.onload = () => resolve();
      document.body.append(frame);
    });
    // A folha some quando a impressão fecha; o código não fica na página.
    frame.contentWindow!.onafterprint = () => frame.remove();
    frame.contentWindow!.print();
  },
  download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
