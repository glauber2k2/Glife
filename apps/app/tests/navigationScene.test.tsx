import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { NavigationSceneContent } from '../src/shared/navigation/NavigationScene.web';

// Estes casos executam o contêiner puro, sem carregar o runtime nativo do Router no Node.
vi.mock('expo-router', () => ({ useIsFocused: () => true }));

describe('isolamento da cena de navegação no web', () => {
  it('conteúdo coberto continua montado mas sai do teclado e da árvore acessível', () => {
    const html = renderToStaticMarkup(<NavigationSceneContent focused={false}><input defaultValue="Rascunho" /></NavigationSceneContent>);
    expect(html).toContain('inert=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('Rascunho');
  });

  it('a cena que ganha foco volta a permitir interação', () => {
    const html = renderToStaticMarkup(<NavigationSceneContent focused><input defaultValue="Rascunho" /></NavigationSceneContent>);
    expect(html).not.toContain('inert=""');
    expect(html).not.toContain('aria-hidden="true"');
  });
});
