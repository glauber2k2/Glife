// Entrada do app. Os widgets são registrados aqui, e não na raiz das telas, porque o Android também chama este arquivo
// com o app fechado, só para desenhar um widget ou responder a um toque nele.
import 'expo-router/entry';

import { registerWidgets } from './src/shared/widgets';

registerWidgets();
