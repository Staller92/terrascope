/* какая сцена у какого прибора. Новый прибор: ещё один файл и строка здесь */
import type { ToolId } from '../../core/types';
import { chargeability, resistivity } from './electric';
import { gamma } from './gamma';
import { gravity } from './gravity';
import type { Survey } from './kit';
import { magnet } from './magnet';
import { seismic } from './seismic';
import { soil } from './soil';

export const SURVEYS: Partial<Record<ToolId, Survey>> = {
  mag: magnet,
  grav: gravity,
  cur: resistivity,
  ip: chargeability,
  snd: seismic,
  soil,
  rad: gamma,
};
export { loadGear } from './kit';
