// "Refazer" roda de novo a entrada guardada, que usa os apelidos (r1, n2, [tel1]) da sessão em que a ação foi feita.
// Numa conversa reaberta o livro de apelidos é outro: r1 pode apontar para outro lembrete. Então só se refaz ação
// registrada nesta sessão; as antigas mostram só "Desfazer" (que usa os ids reais gravados no registro).
import type { AiActionEntry } from '../executor';

export function canRedo(entryId: string, sessionActions: Readonly<Record<string, Pick<AiActionEntry, 'id'>>>): boolean {
  return Object.values(sessionActions).some((a) => a.id === entryId);
}
