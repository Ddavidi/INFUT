// Apito do juiz: ao iniciar (um trinado) e ao encerrar a partida (tres apitos).
// Web: sintetizado com Web Audio. Celular: arquivo gerado em assets/sounds/whistle.wav.
import { Platform } from 'react-native';

type Kind = 'start' | 'end';

let webCtx: any = null;

function playWeb(kind: Kind) {
  const AudioCtx = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
  if (!AudioCtx) return;
  webCtx = webCtx || new AudioCtx();
  const ctx = webCtx;
  if (ctx.state === 'suspended') ctx.resume();

  const blasts = kind === 'start' ? [{ at: 0, len: 0.7 }] : [0, 0.32, 0.64].map((at, i) => ({ at, len: i === 2 ? 0.6 : 0.22 }));
  for (const b of blasts) {
    const start = ctx.currentTime + b.at;
    const osc = ctx.createOscillator();
    const trill = ctx.createOscillator();
    const trillGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2950;
    trill.type = 'square';
    trill.frequency.value = 28;
    trillGain.gain.value = 120;
    trill.connect(trillGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
    gain.gain.setValueAtTime(0.18, start + b.len - 0.06);
    gain.gain.linearRampToValueAtTime(0, start + b.len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    trill.start(start);
    osc.stop(start + b.len);
    trill.stop(start + b.len);
  }
}

let nativePlayer: any = null;

async function playNative(kind: Kind) {
  try {
    const { createAudioPlayer } = await import('expo-audio');
    if (!nativePlayer) {
      nativePlayer = createAudioPlayer(require('../../assets/sounds/whistle.wav'));
    }
    const times = kind === 'start' ? 1 : 2;
    for (let i = 0; i < times; i++) {
      nativePlayer.seekTo(0);
      nativePlayer.play();
      if (i < times - 1) await new Promise((r) => setTimeout(r, 800));
    }
  } catch {
    // sem audio disponivel: segue sem som
  }
}

export function playWhistle(kind: Kind) {
  try {
    if (Platform.OS === 'web') playWeb(kind);
    else playNative(kind);
  } catch {
    // o apito e so um detalhe; nunca atrapalha a acao
  }
}
