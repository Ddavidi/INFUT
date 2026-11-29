// Descricao dos valores da pelada (avulso, goleiro, mensalista)
import { formatBRL } from './masks';

type PricedPelada = {
  price?: number | null;
  priceGoalkeeper?: number | null;
  priceMonthly?: number | null;
  goalkeepersExempt?: boolean;
};

/** Valor proprio do goleiro (0 = isento ou paga como avulso/mensalista; veja goalkeeperPaysLikeMember) */
export function getGoalkeeperPrice(p: PricedPelada): number {
  if (p.goalkeepersExempt) return 0;
  if (p.priceGoalkeeper && p.priceGoalkeeper > 0) return p.priceGoalkeeper;
  return p.price || 0;
}

/** Goleiro paga, sem valor proprio: paga o mesmo do seu tipo (avulso ou mensalista) */
export function goalkeeperPaysLikeMember(p: PricedPelada): boolean {
  return !p.goalkeepersExempt && !(p.priceGoalkeeper && p.priceGoalkeeper > 0);
}

export function hasAnyPrice(p: PricedPelada): boolean {
  return (p.price || 0) > 0 || getGoalkeeperPrice(p) > 0 || (p.priceMonthly || 0) > 0;
}

/** "Avulso R$ 15,00 • Goleiro grátis • Mensalista R$ 60,00" ou "Gratuita" */
export function describePrices(p: PricedPelada, separator = ' • '): string {
  if (!hasAnyPrice(p)) return 'Gratuita';
  const avulso = p.price || 0;
  const gk = getGoalkeeperPrice(p);
  const parts = [
    `Avulso ${avulso > 0 ? formatBRL(avulso) : 'grátis'}`,
    p.goalkeepersExempt
      ? 'Goleiro isento'
      : goalkeeperPaysLikeMember(p)
        ? 'Goleiro paga igual'
        : `Goleiro ${formatBRL(gk)}`,
  ];
  if (p.priceMonthly !== null && p.priceMonthly !== undefined) {
    parts.push(`Mensalista ${p.priceMonthly > 0 ? formatBRL(p.priceMonthly) : 'grátis'}`);
  }
  return parts.join(separator);
}

/** Valor principal para listas (cards do feed/explorar). */
export function formatMainPrice(p: PricedPelada): string {
  if (!hasAnyPrice(p)) return 'Gratuita';
  return (p.price || 0) > 0 ? formatBRL(p.price) : describePrices(p);
}
