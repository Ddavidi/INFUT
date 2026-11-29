// Cores dos times: escolhida pelo organizador ou deduzida do nome ("Time Azul" -> azul)
import { PeladaGameConfig } from '../types';

export interface TeamColorOption {
  hex: string;
  label: string;
}

/** Cores de colete/camisa mais comuns em pelada */
export const TEAM_COLOR_OPTIONS: TeamColorOption[] = [
  { hex: '#F8FAFC', label: 'Branco' },
  { hex: '#111827', label: 'Preto' },
  { hex: '#FACC15', label: 'Amarelo' },
  { hex: '#2563EB', label: 'Azul' },
  { hex: '#DC2626', label: 'Vermelho' },
  { hex: '#16A34A', label: 'Verde' },
  { hex: '#F97316', label: 'Laranja' },
  { hex: '#7C3AED', label: 'Roxo' },
  { hex: '#EC4899', label: 'Rosa' },
  { hex: '#6B7280', label: 'Cinza' },
  { hex: '#0EA5E9', label: 'Azul-claro' },
  { hex: '#7C2D12', label: 'Grená' },
];

const NAME_HINTS: { words: string[]; hex: string }[] = [
  { words: ['branco', 'white'], hex: '#F8FAFC' },
  { words: ['preto', 'black', 'negro'], hex: '#111827' },
  { words: ['amarelo', 'yellow', 'canarinho'], hex: '#FACC15' },
  { words: ['azul claro', 'celeste'], hex: '#0EA5E9' },
  { words: ['azul', 'blue'], hex: '#2563EB' },
  { words: ['vermelho', 'red', 'colorado'], hex: '#DC2626' },
  { words: ['verde', 'green'], hex: '#16A34A' },
  { words: ['laranja', 'orange'], hex: '#F97316' },
  { words: ['roxo', 'lilas', 'purple'], hex: '#7C3AED' },
  { words: ['rosa', 'pink'], hex: '#EC4899' },
  { words: ['cinza', 'gray', 'grey'], hex: '#6B7280' },
  { words: ['grena', 'vinho'], hex: '#7C2D12' },
];

const FALLBACK = ['#FACC15', '#2563EB', '#DC2626', '#16A34A', '#F97316', '#7C3AED', '#EC4899', '#6B7280'];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function guessTeamColor(teamName: string, index = 0): string {
  const name = normalize(teamName);
  const hit = NAME_HINTS.find((h) => h.words.some((w) => name.includes(w)));
  return hit ? hit.hex : FALLBACK[index % FALLBACK.length];
}

/** Cor do time: a escolhida na configuracao; senao a deduzida pelo nome/posicao */
export function getTeamColor(config: PeladaGameConfig | undefined | null, teamName: string): string {
  const chosen = config?.teamColors?.[teamName];
  if (chosen) return chosen;
  const index = Math.max(0, config?.teamNames?.indexOf(teamName) ?? 0);
  return guessTeamColor(teamName, index);
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Texto legivel sobre a cor do time */
export function textOnColor(hex: string): string {
  return luminance(hex) > 0.4 ? '#111827' : '#FFFFFF';
}

/** Cores muito claras/escuras precisam de contorno para aparecer no fundo */
export function needsOutline(hex: string): boolean {
  const l = luminance(hex);
  return l > 0.8 || l < 0.02;
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${alpha})`;
}
