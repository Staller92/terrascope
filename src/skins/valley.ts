/* альпийская долина: новый пейзаж из `art/blender/valley.py`, слои те же и тех же размеров. Включается адресом ?skin=valley.
   Прежний пейзаж закрыт замком `base` и остаётся по умолчанию, пока автор не выберет */
import type { Mod } from './skin';

const LAYERS = ['sky', 'clouds', 'far', 'mid', 'near', 'edge'];
export const VALLEY: Mod = {
  id: 'valley',
  title: 'Альпийская долина',
  art: Object.fromEntries(LAYERS.map((l) => [`land/${l}`, `mods/valley/${l}`])),
};
