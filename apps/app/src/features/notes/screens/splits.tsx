// Pares lista + item das Notas: no celular cada rota mostra a sua parte; em telas largas, as duas lado a lado.
import { Split, type SplitProps } from '@/shared/navigation/Split';

import { FolderScreen } from './FolderScreen';
import { FoldersScreen } from './FoldersScreen';
import { NoteEditorScreen } from './NoteEditorScreen';
import { NoteListScreen } from './NoteListScreen';
import { TagScreen } from './TagScreen';
import { TagsScreen } from './TagsScreen';

type Pair = Omit<SplitProps, 'route'>;
const notes: Pair = { name: 'note', list: <NoteListScreen />, detail: () => <NoteEditorScreen />, hint: 'Escreva uma nota ou escolha uma da lista.' };
const folders: Pair = { name: 'folder', list: <FoldersScreen />, detail: () => <FolderScreen />, hint: 'Crie uma pasta para guardar notas.' };
const tags: Pair = { name: 'tag', list: <TagsScreen />, detail: () => <TagScreen />, hint: 'Crie uma tag para juntar itens de todos os espaços.' };

export const NotesRoute = () => <Split {...notes} route="list" />;
export const NoteRoute = () => <Split {...notes} route="detail" />;
export const FoldersRoute = () => <Split {...folders} route="list" />;
export const FolderRoute = () => <Split {...folders} route="detail" />;
export const TagsRoute = () => <Split {...tags} route="list" />;
export const TagRoute = () => <Split {...tags} route="detail" />;
