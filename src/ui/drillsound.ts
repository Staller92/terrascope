/* звук буровой: гул меняется с породой и темпом, у руды тон ползёт вверх, перед находкой тишина */
import type { OreId } from '../core/types';
import { audio, hiss, tone } from './sound';

let hum: {
  low: OscillatorNode;
  grit: BiquadFilterNode;
  rise: OscillatorNode;
  a: GainNode;
  b: GainNode;
  c: GainNode;
} | null = null;
const build = () => {
  const q = audio();
  if (!q || hum) return;
  const { ac, out } = q,
    gain = () => {
      const g = ac.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    },
    a = gain(),
    b = gain(),
    c = gain(),
    low = ac.createOscillator(),
    rise = ac.createOscillator(),
    noise = ac.createBufferSource(),
    grit = ac.createBiquadFilter(),
    buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
    data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (0.55 + 0.45 * Math.sin((i / ac.sampleRate) * 6.283 * 9));
  noise.buffer = buf;
  noise.loop = true;
  low.type = 'sawtooth';
  low.frequency.value = 42;
  rise.type = 'triangle';
  rise.frequency.value = 180;
  grit.type = 'bandpass';
  grit.frequency.value = 300;
  grit.Q.value = 0.8;
  low.connect(a);
  noise.connect(grit).connect(b);
  rise.connect(c);
  for (const s of [low, noise, rise]) s.start();
  hum = { low, grit, rise, a, b, c };
};
/* сила 0…1, жёсткость 0…1, сколько руды в керне 0…1 */
export const drillNoise = (power: number, hard: number, warm: number) => {
  if (power) build();
  const q = audio();
  if (!q || !hum) return;
  const t = q.ac.currentTime,
    to = (p: AudioParam, v: number, k = 0.09) => p.setTargetAtTime(v, t, k);
  to(hum.a.gain, 0.075 * power, power ? 0.09 : 0.03);
  to(hum.b.gain, (0.08 + 0.15 * hard) * power, power ? 0.09 : 0.03);
  to(hum.c.gain, 0.05 * power * warm, power ? 0.2 : 0.03);
  to(hum.low.frequency, 38 + 22 * hard);
  to(hum.grit.frequency, 200 + 1250 * hard, 0.22);
  to(hum.rise.frequency, 170 + 330 * warm, 0.3);
};
const CHORD: Record<OreId, number[]> = {
  iron: [196, 247, 294, 392],
  copper: [220, 277, 330, 440],
  oil: [174, 220, 262, 349],
  diamond: [262, 330, 392, 523],
  gold: [233, 294, 349, 466],
  uranium: [208, 262, 311, 415],
};
export const sting = {
  start() {
    tone(60, 0.7, 0.4, 'sine', 34);
    hiss(0.5, 0.2, 260, 1);
  },
  joint() {
    tone(1250, 0.12, 0.06, 'triangle', 840);
    hiss(0.05, 0.12, 2600, 3);
  },
  /* новая порода помягче: глухой толчок и шорох */
  layer() {
    tone(92, 0.24, 0.26, 'sine', 54);
    hiss(0.3, 0.14, 480, 0.9, 0, 220);
  },
  /* порода покрепче: зубья зацепились и заскрипели */
  crust() {
    tone(120, 0.3, 0.32, 'square', 58);
    hiss(0.42, 0.24, 1500, 1.6, 0, 700);
  },
  ping(v: number) {
    for (const t of [0, 0.34]) tone(700 + 500 * v, 0.55, 0.16, 'sine', 690 + 500 * v, t);
  },
  hard() {
    tone(90, 0.5, 0.5, 'square', 40);
    hiss(0.45, 0.4, 1900, 1.2);
  },
  water() {
    hiss(1.8, 0.4, 420, 0.7, 0, 1300);
    tone(150, 1.1, 0.2, 'sine', 62);
  },
  fall() {
    tone(420, 1.1, 0.24, 'sawtooth', 34);
    hiss(0.5, 0.4, 200, 1, 0.9);
  },
  dud() {
    tone(233, 0.35, 0.14, 'triangle', 220);
    tone(175, 0.6, 0.14, 'triangle', 165, 0.24);
  },
  relic() {
    [660, 880, 1175].forEach((f, i) => tone(f, 0.5, 0.12, 'sine', f, i * 0.09));
  },
  window() {
    hiss(0.6, 0.2, 700, 1, 0, 240);
    tone(120, 0.5, 0.2, 'sawtooth', 70);
  },
  lift() {
    tone(80, 0.8, 0.2, 'sawtooth', 130);
  },
  win(m: OreId) {
    tone(48, 1.4, 0.6, 'sine', 30);
    hiss(1.2, 0.26, 3000, 0.6, 0, 700);
    CHORD[m].forEach((f, i) => {
      tone(f, 2.4, 0.16, 'triangle', f, i * 0.07);
      tone(f * 2, 2, 0.06, 'sine', f * 2, 0.3 + i * 0.09);
    });
  },
};
export type Sting = typeof sting;
