/* список модов. Новый мод: файл рядом и строка здесь. Как его сделать: docs/mods.md */
import { CINE } from './cine';
import { dress, wear, type Mod } from './skin';

export const MODS: Mod[] = [];

export const choose = (id: string | null) =>
  wear(
    dress(
      CINE,
      MODS.find((m) => m.id === id),
    ),
  );
