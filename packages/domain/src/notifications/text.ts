// Descrição de lembrete/refeição como texto do aviso no aparelho: todas as linhas, sem as marcas do markdown (o aviso
// só mostra texto puro). O Android expande o aviso para mostrar tudo; acima do limite, tocar abre o item no app.
import { parseWikilinks } from '../links/wikilinks.ts';

/** Acima disso o aviso termina em "…" (o resto se lê no app). */
export const NOTICE_TEXT_MAX = 1000;

const FENCE = /^\s{0,3}(```|~~~)/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
// Ênfase só em pares que abraçam texto: `2 * 3` e `arquivo_novo` ficam intactos.
const EMPHASIS: readonly RegExp[] = [
  /\*\*(?=\S)(.+?)(?<=\S)\*\*/g,
  /(?<![\w_])__(?=\S)(.+?)(?<=\S)__(?![\w_])/g,
  /~~(?=\S)(.+?)(?<=\S)~~/g,
  /==(?=\S)(.+?)(?<=\S)==/g,
  /\+\+(?=\S)(.+?)(?<=\S)\+\+/g,
  /(?<![\w*])\*(?=\S)(.+?)(?<=\S)\*(?![\w*])/g,
  /(?<![\w_])_(?=\S)(.+?)(?<=\S)_(?![\w_])/g,
];

/** Links internos: o apelido, o título da nota ou a referência bíblica digitada; o resto (embutidos, ids) some. */
function replaceWikilinks(markdown: string): string {
  let out = '';
  let at = 0;
  for (const link of parseWikilinks(markdown)) {
    out += markdown.slice(at, link.start);
    if (link.relation === 'ref') {
      if (link.label) out += link.label;
      else if (link.target.type === 'note_title') out += link.target.title;
      else if (link.titleFallback) out += link.titleFallback;
    }
    at = link.end;
  }
  return out + markdown.slice(at);
}

function inlineText(line: string): string {
  let text = line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // imagens
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // [texto](url)
    .replace(/`([^`]+)`/g, '$1');
  for (const re of EMPHASIS) text = text.replace(re, '$1');
  return text.replace(/\\([\\`*_~=+#>[\]()!-])/g, '$1');
}

function blockLine(line: string): string {
  const task = line.match(/^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/);
  if (task) return `${task[1]}${task[2] === ' ' ? '☐' : '☑'} ${inlineText(task[3]!)}`;
  const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/);
  if (bullet) return `${bullet[1]}• ${inlineText(bullet[2]!)}`;
  return inlineText(line.replace(/^\s{0,3}(#{1,6}\s+|>\s?)+/, ''));
}

/** Texto do aviso a partir do markdown da descrição, cortado em `max` caracteres com "…". */
export function noticeText(markdown: string, max = NOTICE_TEXT_MAX): string {
  const lines: string[] = [];
  let inFence = false;
  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (FENCE.test(raw)) {
      inFence = !inFence;
      continue;
    }
    // Links internos nunca atravessam linhas; dentro do bloco de código o texto fica como está.
    const line = (inFence ? raw : RULE.test(raw) ? '' : blockLine(replaceWikilinks(raw))).trimEnd();
    // Linha que só tinha marcação (imagem, link embutido, separador) some de vez, sem deixar linha em branco.
    if (!line && raw.trim() && !inFence) continue;
    if (!line && lines[lines.length - 1] === '') continue;
    lines.push(line);
  }
  const text = lines.join('\n').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
