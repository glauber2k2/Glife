/** Bom dia / boa tarde / boa noite pela hora local. */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Contexto do cabeçalho do Início: "Sexta, 4 de dezembro". */
export function homeDate(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** "3 de 7 feitos" (sem nada no dia, "Nada marcado"). */
export function doneLabel(done: number, total: number): string {
  return total === 0 ? 'Nada marcado' : `${done} de ${total} ${total === 1 ? 'feito' : 'feitos'}`;
}
