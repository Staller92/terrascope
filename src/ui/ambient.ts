/* голос долины: ветер в траве, вода вдалеке и редкие птицы. Всё синтезируется. Под землёй стихает,
   у воды слышнее. Молчит, пока игрок не тронул экран, и вместе со всем звуком выключается одной кнопкой */
import { audio, tone } from './sound';

let air: { wind: GainNode; water: GainNode; pitch: BiquadFilterNode } | null = null,
  bird = 6,
  gust = 0;
const build = () => {
  const q = audio();
  if (!q || air) return;
  const { ac, out } = q,
    len = ac.sampleRate * 4,
    buf = ac.createBuffer(1, len, ac.sampleRate),
    d = buf.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < len; i++) {
    brown = (brown + (Math.random() * 2 - 1) * 0.06) / 1.006;
    /* концы сходятся: на стыке круга нет щелчка */
    d[i] = brown * 2.4 * Math.min(1, i / 4000, (len - i) / 4000);
  }
  const voice = (type: BiquadFilterType, f: number, qq: number, rate: number) => {
    const n = ac.createBufferSource(),
      k = ac.createBiquadFilter(),
      g = ac.createGain();
    n.buffer = buf;
    n.loop = true;
    n.playbackRate.value = rate;
    k.type = type;
    k.frequency.value = f;
    k.Q.value = qq;
    g.gain.value = 0;
    n.connect(k).connect(g).connect(out);
    n.start();
    return { k, g };
  };
  const wind = voice('bandpass', 320, 0.6, 0.8),
    water = voice('highpass', 900, 0.3, 2.3);
  air = { wind: wind.g, water: water.g, pitch: wind.k };
};
/* open: насколько мы на поверхности, 0…1. river: близко ли вода, 0…1 */
export const ambient = (dt: number, open: number, river: number) => {
  if (open > 0) build();
  const q = audio();
  if (!q || !air) return;
  const t = q.ac.currentTime;
  gust += dt;
  const blow = 0.6 + 0.25 * Math.sin(gust * 0.37) + 0.15 * Math.sin(gust * 0.91);
  air.wind.gain.setTargetAtTime(0.16 * open * blow, t, 0.6);
  air.pitch.frequency.setTargetAtTime(240 + 190 * blow, t, 0.8);
  air.water.gain.setTargetAtTime(0.5 * open * river, t, 0.6);
  bird -= dt * open;
  if (bird > 0) return;
  bird = 7 + Math.random() * 13;
  /* две-три короткие ноты, каждый раз чуть другие */
  const f = 2300 + Math.random() * 1500,
    n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++)
    tone(
      f * (1 + 0.1 * Math.random()),
      0.09,
      0.011,
      'sine',
      f * (0.82 + 0.5 * Math.random()),
      i * 0.13,
    );
};
