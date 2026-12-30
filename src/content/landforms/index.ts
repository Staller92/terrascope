/* новый рельеф: файл рядом и строка в списке. Код генератора трогать не нужно.
   g линия поверхности от гор к озеру, basement глубина гранита [от, до] в пяти точках basementAt */
import type { Config, Landform } from '../../core/types';
import mountainsToLake from './mountains-to-lake.json';

export const LANDFORMS: Record<string, Landform> = {
  'mountains-to-lake': mountainsToLake,
};
export const landformOf = (cfg: Config): Landform =>
  LANDFORMS[cfg.map.landform ?? 'mountains-to-lake'];
