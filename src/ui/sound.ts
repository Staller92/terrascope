/* звук приборов. Всё синтезируется, файлов нет */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';

let ac: AudioContext | null = null,
  out: GainNode | null = null,
  mute = false;
/* браузер разрешает звук только после нажатия */
export const wake = () => {
  if (!ac) {
    if (!('AudioContext' in window)) return;
    ac = new AudioContext();
    out = ac.createGain();
    out.gain.value = mute ? 0 : 0.45;
    out.connect(ac.destination);
  }
  if (ac.state === 'suspended') void ac.resume();
};
/* окно свернули или телефон заблокировали: кадры встают, и звук буровой не должен гудеть в кармане */
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) void ac.suspend();
    else void ac.resume();
  });
export const audio = () => (ac && out ? { ac, out } : null);
export const isMute = () => mute;
export const setMute = (v: boolean) => {
  mute = v;
  if (out) out.gain.value = v ? 0 : 0.45;
};
export const tone = (
  f: number,
  d: number,
  v = 0.2,
  type: OscillatorType = 'sine',
  to = f,
  at = 0,
) => {
  if (!ac || !out) return;
  const t = ac.currentTime + at,
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + d + 0.05);
};
export const hiss = (d: number, v: number, f: number, q = 1, at = 0, to = f) => {
  if (!ac || !out) return;
  const t = ac.currentTime + at,
    n = ac.createBufferSource(),
    b = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate),
    a = b.getChannelData(0),
    k = ac.createBiquadFilter(),
    g = ac.createGain();
  for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  n.buffer = b;
  k.type = 'bandpass';
  k.frequency.setValueAtTime(f, t);
  k.frequency.exponentialRampToValueAtTime(to, t + d);
  k.Q.value = q;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  n.connect(k).connect(g).connect(out);
  n.start(t);
};
export const tick = () => tone(620, 0.05, 0.07);

/* длится столько же, сколько сцена */
export const SOUNDS: Partial<Record<ToolId, () => void>> = {
  mag: () => {
    hiss(3.4, 0.05, 420, 3, 0, 520);
    tone(190, 3.3, 0.05, 'triangle', 260);
  },
  grav: () => {
    for (let i = 0; i < 9; i++) tone(118, 0.4, 0.17, 'sine', 74, 0.18 + i * 0.42);
  },
  cur: () => {
    for (let i = 0; i < 9; i++) hiss(0.03, 0.16, 1500, 3, i * 0.08);
    for (let i = 0; i < 16; i++) hiss(0.07, 0.09, 3200 - i * 120, 5, 0.9 + i * 0.19);
    tone(90, 3, 0.06, 'sawtooth', 58, 0.9);
  },
  ip: () => {
    for (let i = 0; i < 9; i++) hiss(0.03, 0.16, 1500, 3, i * 0.08);
    tone(110, 1.3, 0.08, 'sawtooth', 220, 0.8);
    for (let i = 0; i < 16; i++)
      tone(900 + ((i * 173) % 700), 0.5, 0.03, 'sine', 800, 2.2 + i * 0.07);
  },
  snd: () => {
    for (const t of [0.44, 0.88, 1.32]) {
      tone(72, 0.5, 0.5, 'sine', 32, t);
      hiss(0.3, 0.22, 200, 1, t);
    }
    tone(46, 1.6, 0.2, 'sine', 38, 1.9);
  },
  soil: () => {
    for (let i = 0; i < 10; i++) {
      hiss(0.16, 0.16, 620, 1.4, 0.3 + i * 0.35);
      tone(540 + i * 30, 0.07, 0.06, 'sine', 620, 0.46 + i * 0.35);
    }
  },
  rad: () => {
    hiss(3.6, 0.06, 90, 1.2);
    for (let i = 0; i < 34; i++) hiss(0.012, 0.3, 2600, 6, 0.3 + Math.random() * 3);
  },
};
export const scan = (id: ToolId) => skin().sound[id]?.();
