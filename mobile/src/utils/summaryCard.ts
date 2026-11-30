// Card do dia em imagem (PNG 1080x1350) desenhado no canvas do navegador, para mandar no grupo do WhatsApp.
import { Platform } from 'react-native';
import { colors, fonts } from '../constants/theme';
import { DaySummary, SummaryPerson } from './daySummary';

const W = 1080;
const H = 1920;

export function canMakeSummaryImage(): boolean {
  return Platform.OS === 'web' && typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function avatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  cx: number,
  cy: number,
  r: number,
  ring: string,
  ringWidth: number,
  display: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = colors.surfaceLight;
  ctx.fill();
  ctx.clip();
  if (img) {
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `800 ${Math.round(r * 0.8)}px ${display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials(name), cx, cy + 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = ringWidth;
  ctx.strokeStyle = ring;
  ctx.stroke();
}

/** Campo com a Selecao da semana (goleiro embaixo, ataque em cima) */
function drawLineupPitch(
  ctx: CanvasRenderingContext2D,
  s: DaySummary,
  imgs: (HTMLImageElement | null)[],
  x: number,
  y: number,
  w: number,
  h: number,
  display: string,
  body: string
) {
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.textMuted;
  ctx.font = `700 24px ${body}`;
  ctx.fillText('SELEÇÃO DA SEMANA', x, y - 14);

  const top = y + 6;
  ctx.save();
  roundRect(ctx, x, top, w, h, 28);
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3F9B4F' : '#388C47';
    ctx.fillRect(x, top + (h / 8) * i, w, h / 8 + 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 14, top - 4, w - 28, h - 10);
  ctx.beginPath();
  ctx.arc(x + w / 2, top - 4, 90, 0, Math.PI);
  ctx.stroke();
  ctx.strokeRect(x + w * 0.24, top + h - 14 - h * 0.2, w * 0.52, h * 0.2);
  ctx.strokeRect(x + w * 0.37, top + h - 14 - h * 0.08, w * 0.26, h * 0.08);
  ctx.restore();

  if (!s.lineup) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 30px ${body}`;
    ctx.fillText('Sem votos na seleção', x + w / 2, top + h / 2);
    return;
  }

  const lineRows: number[][] = [];
  let k = 0;
  for (const count of s.lineup.formation) lineRows.push(Array.from({ length: count }, () => k++));
  const rows = [...lineRows].reverse(); // ataque em cima
  const totalRows = rows.length + 1;
  const r = 52;
  const rowY = (i: number) => top + (h / totalRows) * (i + 0.5) - 14;

  const drawPlayer = (p: { name: string; votes: number } | null, img: HTMLImageElement | null, cx: number, cy: number, gk: boolean) => {
    if (!p) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    avatar(ctx, img, p.name, cx, cy, r, gk ? colors.gold : '#FFFFFF', 5, display);
    // votos
    ctx.beginPath();
    ctx.arc(cx + r * 0.78, cy - r * 0.78, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 20px ${body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.votes), cx + r * 0.78, cy - r * 0.78 + 1);
    ctx.textBaseline = 'alphabetic';
    // nome
    const parts = p.name.trim().split(/\s+/);
    const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : p.name;
    ctx.font = `800 26px ${display}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    ctx.fillText(fit(ctx, short.toUpperCase(), 190), cx, cy + r + 32);
    ctx.shadowBlur = 0;
  };

  rows.forEach((row, ri) => {
    const cy = rowY(ri);
    row.forEach((slot, ci) => {
      const cx = x + (w / (row.length + 1)) * (ci + 1);
      drawPlayer(s.lineup!.line[slot], imgs[1 + slot] || null, cx, cy, false);
    });
  });
  drawPlayer(s.lineup.goalkeeper, imgs[0] || null, x + w / 2, rowY(rows.length), true);
}

/** Desenha o card e devolve o PNG (data URL e Blob). */
export async function renderSummaryImage(s: DaySummary): Promise<{ dataUrl: string; blob: Blob | null }> {
  const display = fonts.display;
  const body = fonts.regular;
  try {
    await Promise.all([
      (document as any).fonts?.load?.(`800 80px ${display}`),
      (document as any).fonts?.load?.(`700 40px ${display}`),
    ]);
  } catch {
    // usa a fonte do sistema
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const pad = 72;

  // fundo
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, colors.surface);
  bg.addColorStop(1, colors.background);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // faixa de destaque e linhas de campo discretas
  ctx.fillStyle = colors.primary;
  ctx.fillRect(0, 0, W, 14);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(W / 2, 560, 230, 0, Math.PI * 2);
  ctx.stroke();

  // cabecalho
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.primary;
  ctx.font = `800 40px ${display}`;
  ctx.fillText('INFUT', pad, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = colors.textSecondary;
  ctx.font = `600 30px ${body}`;
  ctx.fillText('RESUMO DO DIA', W - pad, 102);

  ctx.textAlign = 'left';
  ctx.fillStyle = colors.textPrimary;
  ctx.font = `800 92px ${display}`;
  ctx.fillText(fit(ctx, s.title.toUpperCase(), W - pad * 2), pad, 214);
  ctx.fillStyle = colors.textSecondary;
  ctx.font = `500 32px ${body}`;
  const meta = [
    s.dateLabel,
    `${s.matchesCount} ${s.matchesCount === 1 ? 'jogo' : 'jogos'}`,
    `${s.totalGoals} ${s.totalGoals === 1 ? 'gol' : 'gols'}`,
  ].join('  ·  ');
  ctx.fillText(fit(ctx, meta, W - pad * 2), pad, 266);

  const imgs = await Promise.all([
    loadImage(s.mvp?.photoUrl),
    loadImage(s.topScorer?.photoUrl),
    loadImage(s.topAssist?.photoUrl),
    loadImage(s.teamOfDay?.photoUrl),
  ]);
  const lineupPeople = s.lineup ? [s.lineup.goalkeeper, ...s.lineup.line] : [];
  const lineupImgs = await Promise.all(lineupPeople.map((x) => loadImage(x?.photoUrl)));

  // MVP
  const mvpY = 470;
  if (s.mvp) {
    avatar(ctx, imgs[0], s.mvp.name, W / 2, mvpY, 128, colors.gold, 10, display);
    ctx.fillStyle = colors.gold;
    roundRect(ctx, W / 2 - 110, mvpY + 108, 220, 54, 27);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = `800 32px ${display}`;
    ctx.textAlign = 'center';
    ctx.fillText('MVP DO DIA', W / 2, mvpY + 146);
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `800 64px ${display}`;
    ctx.fillText(fit(ctx, s.mvp.name.toUpperCase(), W - pad * 2), W / 2, mvpY + 240);
    ctx.fillStyle = colors.textSecondary;
    ctx.font = `500 30px ${body}`;
    ctx.fillText(`${s.mvp.votes} ${s.mvp.votes === 1 ? 'voto' : 'votos'} da galera`, W / 2, mvpY + 286);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `800 120px ${display}`;
    ctx.fillText(`${s.totalGoals}`, W / 2, mvpY + 20);
    ctx.fillStyle = colors.textSecondary;
    ctx.font = `600 34px ${body}`;
    ctx.fillText(s.totalGoals === 1 ? 'GOL NA NOITE' : 'GOLS NA NOITE', W / 2, mvpY + 76);
  }

  // selecao da semana
  drawLineupPitch(ctx, s, lineupImgs, pad, 820, W - pad * 2, 590, display, body);

  // destaques
  const cardsY = 1440;
  const gap = 24;
  const cw = (W - pad * 2 - gap * 2) / 3;
  const ch = 190;
  const highlights: { label: string; person: SummaryPerson | null; unit: [string, string]; img: HTMLImageElement | null; ring: string }[] = [
    { label: 'ARTILHEIRO', person: s.topScorer, unit: ['gol', 'gols'], img: imgs[1], ring: colors.primary },
    { label: 'GARÇOM', person: s.topAssist, unit: ['assistência', 'assist.'], img: imgs[2], ring: colors.info },
    {
      label: 'TIME DO DIA',
      person: s.teamOfDay ? { name: s.teamOfDay.name, photoUrl: s.teamOfDay.photoUrl, value: s.teamOfDay.wins } : null,
      unit: ['vitória', 'vitórias'],
      img: imgs[3],
      ring: s.teamOfDay?.color || colors.success,
    },
  ];
  highlights.forEach((h, i) => {
    const x = pad + i * (cw + gap);
    ctx.fillStyle = colors.card;
    roundRect(ctx, x, cardsY, cw, ch, 24);
    ctx.fill();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = colors.textMuted;
    ctx.font = `700 24px ${body}`;
    ctx.fillText(h.label, x + 24, cardsY + 44);
    if (!h.person) {
      ctx.fillStyle = colors.textMuted;
      ctx.font = `600 30px ${body}`;
      ctx.fillText('—', x + 24, cardsY + 120);
      return;
    }
    if (i === 2 && !h.img) {
      ctx.beginPath();
      ctx.arc(x + 54, cardsY + 110, 30, 0, Math.PI * 2);
      ctx.fillStyle = h.ring;
      ctx.fill();
    } else {
      avatar(ctx, h.img, h.person.name, x + 54, cardsY + 110, 30, h.ring, 4, display);
    }
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `800 36px ${display}`;
    const shown =
      i === 2
        ? h.person.name.replace(/^time\s+/i, '')
        : h.person.name.split(' ')[0] + (h.person.name.includes(' e ') ? ' +1' : '');
    ctx.fillText(fit(ctx, shown.toUpperCase(), cw - 120), x + 100, cardsY + 104);
    ctx.fillStyle = colors.textSecondary;
    ctx.font = `600 26px ${body}`;
    ctx.fillText(`${h.person.value} ${h.person.value === 1 ? h.unit[0] : h.unit[1]}`, x + 100, cardsY + 140);
  });

  // placares
  const listY = 1680;
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.textMuted;
  ctx.font = `700 24px ${body}`;
  ctx.fillText('PLACARES', pad, listY);
  const maxRows = 3;
  const rows = s.results.slice(-maxRows);
  rows.forEach((r, i) => {
    const y = listY + 30 + i * 46;
    const mid = W / 2;
    ctx.font = `700 30px ${body}`;
    ctx.fillStyle = r.colorA;
    ctx.beginPath();
    ctx.arc(pad + 10, y + 15, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.winner === r.teamA ? colors.textPrimary : colors.textSecondary;
    ctx.fillText(fit(ctx, r.teamA, mid - pad - 110), pad + 30, y + 26);
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `800 36px ${display}`;
    ctx.fillText(`${r.scoreA}  x  ${r.scoreB}`, mid, y + 28);
    ctx.textAlign = 'right';
    ctx.font = `700 30px ${body}`;
    ctx.fillStyle = r.winner === r.teamB ? colors.textPrimary : colors.textSecondary;
    ctx.fillText(fit(ctx, r.teamB, mid - pad - 110), W - pad - 30, y + 26);
    ctx.fillStyle = r.colorB;
    ctx.beginPath();
    ctx.arc(W - pad - 10, y + 15, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
  });
  if (s.results.length === 0) {
    ctx.fillStyle = colors.textSecondary;
    ctx.font = `500 28px ${body}`;
    ctx.fillText('Nenhuma partida registrada.', pad, listY + 50);
  } else if (s.results.length > maxRows) {
    ctx.fillStyle = colors.textMuted;
    ctx.font = `500 24px ${body}`;
    ctx.fillText(`últimos ${maxRows} de ${s.results.length} jogos`, pad, listY + 30 + maxRows * 46 + 8);
  }

  // rodape
  ctx.fillStyle = colors.textMuted;
  ctx.font = `600 26px ${body}`;
  ctx.textAlign = 'left';
  ctx.fillText('infut.vercel.app', pad, H - 48);
  ctx.textAlign = 'right';
  ctx.fillText(`código #${s.inviteCode}`, W - pad, H - 48);

  const dataUrl = canvas.toDataURL('image/png');
  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  return { dataUrl, blob };
}

/** Compartilha (celular) ou baixa (computador) o PNG. Retorna o que aconteceu. */
export async function shareOrDownloadImage(blob: Blob | null, dataUrl: string, fileName: string, text: string) {
  const nav: any = typeof navigator !== 'undefined' ? navigator : null;
  if (blob && nav?.canShare && typeof File !== 'undefined') {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (nav.canShare({ files: [file] })) {
      try {
        await nav.share({ files: [file], text });
        return 'shared' as const;
      } catch (e: any) {
        if (e?.name === 'AbortError') return 'cancelled' as const;
      }
    }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'downloaded' as const;
}
