/* препятствия и пустышки */
import type { HazardId, OreId } from '../core/types';

type Range = [number, number];
export interface Hazard {
  n: string;
  a: Range;
  b: Range;
  tilt: number;
  end?: string;
  dud?: number;
}
export interface Twin {
  t: HazardId;
  a: Range;
  b: Range;
  why: string;
}
export const HAZARDS: Record<HazardId, Hazard> = {
  hard: { n: 'Базальт', a: [55, 115], b: [20, 34], tilt: 0.5, end: 'Бур сломан о базальт' },
  water: { n: 'Подземная вода', a: [70, 140], b: [12, 20], tilt: 0.12, end: 'Скважину затопило' },
  void: { n: 'Пустота', a: [28, 52], b: [17, 27], tilt: 0.2, end: 'Бур сорвался в пустоту' },
  graphite: { n: 'Графит', a: [60, 100], b: [16, 24], tilt: 0.3, dud: 1 },
  thor: { n: 'Гранит с торием', a: [45, 80], b: [18, 28], tilt: 0.3, dud: 1 },
};

/* двойники лежат там же, где бывает цель. Один прибор их не различит, два различат */
export const TWINS: Record<OreId, Twin[]> = {
  iron: [
    { t: 'hard', a: [80, 125], b: [26, 38], why: 'Базальт тоже магнитит, но он легче железа' },
  ],
  copper: [
    { t: 'water', a: [70, 110], b: [16, 24], why: 'Вода тоже проводит ток, но не держит заряд IP' },
    {
      t: 'graphite',
      a: [60, 100],
      b: [18, 26],
      why: 'Графит тоже проводит ток и держит заряд, но он легче соседей',
    },
  ],
  oil: [
    {
      t: 'water',
      a: [140, 230],
      b: [15, 22],
      why: 'Во втором куполе вода. Она проводит ток, а нефть нет',
    },
  ],
  diamond: [
    {
      t: 'hard',
      a: [120, 190],
      b: [22, 32],
      why: 'Базальтовый столб тяжёлый, а алмазная трубка легче соседей',
    },
  ],
  gold: [
    {
      t: 'water',
      a: [50, 80],
      b: [9, 13],
      why: 'В соседней трещине вода: ток она проводит, а заряд IP не держит',
    },
  ],
  uranium: [
    {
      t: 'thor',
      a: [55, 90],
      b: [20, 30],
      why: 'Гранит тоже светит, но вместе с ураном в нём много тория',
    },
  ],
};
