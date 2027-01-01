/* список модов. Новый мод: файл рядом и строка здесь. Как его сделать: docs/mods.md */
import { CINE } from './cine';
import { DERRICK } from './derrick';
import { dress, wear, type Mod } from './skin';
import { VALLEY } from './valley';

export const MODS: Mod[] = [DERRICK, VALLEY];

export const choose = (id: string | null) =>
  wear(
    dress(
      CINE,
      MODS.find((m) => m.id === id),
    ),
  );
