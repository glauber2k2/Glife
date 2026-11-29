// Ícone de cada tipo de investimento (formulário de edição e assistente "Novo ativo").
import type { AssetKind } from '@glife/domain/finance';
import { Banknote, Bitcoin, Building2, ChartCandlestick, CircleDot, Landmark, PiggyBank, Shield, type LucideIcon } from 'lucide-react-native';

export const KIND_ICONS: Record<AssetKind, LucideIcon> = {
  treasury: Landmark,
  fixed_income: Banknote,
  stocks: ChartCandlestick,
  reits: Building2,
  crypto: Bitcoin,
  funds: Shield,
  savings: PiggyBank,
  other: CircleDot,
};
