import { describe, expect, it } from 'vitest';

import { NAV_ITEMS, navKeyOf } from '../src/shared/navigation/sideNavItems';
import { isFocusRoute, isRootRoute, isWindowRoute } from '../src/shared/navigation/routeMotion';

describe('menu lateral', () => {
  it.each([
    [['(tabs)'], 'home'],
    [['(tabs)', 'notas'], 'notes'],
    [['nota', '[id]'], 'notes'],
    [['agenda', 'mes'], 'agenda'],
    [['financas', 'conta', '[id]'], 'finance'],
    [['financas', 'investimento', '[id]'], 'investments'],
    [['financas', 'compra', '[id]'], 'shopping'],
    [['galeria', 'foto', '[id]'], 'gallery'],
    [['senhas', '[id]', 'editar'], 'vault'],
    [['seguranca'], 'settings'],
    [['notificacoes'], 'home'],
  ])('%j acende %s', (segments, key) => {
    expect(navKeyOf(segments)).toBe(key);
  });

  it('cada item leva a uma tela raiz que acende o próprio item', () => {
    for (const item of NAV_ITEMS) expect(navKeyOf(item.href.split('/').filter(Boolean))).toBe(item.key);
  });

  it('criação e edição são janelas; nota é página', () => {
    expect(isWindowRoute('agenda/evento/novo')).toBe(true);
    expect(isWindowRoute('financas/nova-conta')).toBe(true);
    expect(isWindowRoute('nota/[id]')).toBe(false);
    expect(isWindowRoute('financas/contas')).toBe(false);
    expect(isRootRoute('(tabs)/agenda')).toBe(true);
    expect(isRootRoute('financas/contas')).toBe(false);
    expect(isRootRoute('galeria/index')).toBe(true);
    expect(isWindowRoute('galeria/foto/[id]')).toBe(false);
    expect(isRootRoute('senhas/index')).toBe(true);
    expect(isWindowRoute('senhas/nova')).toBe(true);
    expect(isWindowRoute('senhas/[id]/editar')).toBe(true);
    expect(isWindowRoute('senhas/[id]/index')).toBe(false);
    for (const name of ['senhas/criar-cofre', 'senhas/recuperar', 'senhas/novo-kit']) expect(isFocusRoute(name)).toBe(true);
  });
});
