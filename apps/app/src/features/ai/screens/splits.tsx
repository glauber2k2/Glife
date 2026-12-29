// Glife IA em telas largas: conversas à esquerda e a conversa aberta ao lado (quem está aberta é estado do chat, não da rota).
import { Split } from '@/shared/navigation/Split';

import { AiChatScreen } from './AiChatScreen';
import { AiHistoryScreen } from './AiHistoryScreen';

const Ai = ({ route }: { route: 'list' | 'detail' }) => <Split name="ai" route={route} list={<AiHistoryScreen />} detail={() => <AiChatScreen />} initial="atual" />;
export const AiChatRoute = () => <Ai route="detail" />;
export const AiHistoryRoute = () => <Ai route="list" />;
