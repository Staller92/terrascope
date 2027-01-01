/* библиотека кадров: одни и те же места снимаются до и после. Меняет её только автор */
export interface Scene {
  id: string;
  name: string;
  /* по каким оценкам этот кадр служит доказательством */
  shows: string[];
  size: 'wide' | 'phone' | 'side';
  at?: number;
  /* снимать на всех картах, а не только на первой */
  everywhere?: boolean;
  do?: {
    place?: number;
    zoom?: [number, number];
    pick?: string;
    read?: string[];
    plan?: number;
    drill?: number | 'end';
  };
}
export const SIZES = { wide: [1440, 900], phone: [390, 844], side: [844, 390] } as const;
/* place: доля карты слева направо. Гора и озеро у разных карт с разных сторон, их ищем по рельефу */
export const SCENES: Scene[] = [
  {
    id: 'valley',
    name: 'Общий вид долины',
    shows: ['landscape', 'realism', 'style'],
    size: 'wide',
    everywhere: true,
  },
  {
    id: 'mountain',
    name: 'Горный участок',
    shows: ['landscape', 'realism'],
    size: 'wide',
    do: { place: -1 },
  },
  {
    id: 'lake',
    name: 'Берег озера',
    shows: ['landscape', 'realism'],
    size: 'wide',
    do: { place: 1 },
  },
  {
    id: 'rocks',
    name: 'Породы вблизи',
    shows: ['realism', 'geology', 'style'],
    size: 'wide',
    everywhere: true,
    do: { zoom: [2.2, 0.6] },
  },
  { id: 'aim', name: 'Выбор места', shows: ['style'], size: 'wide', do: { pick: 'ERT' } },
  {
    id: 'gear-mag',
    name: 'Дрон с магниткой',
    shows: ['realism', 'thrill'],
    size: 'wide',
    at: 0.5,
    do: { read: ['Магнитка'] },
  },
  {
    id: 'gear-rad',
    name: 'Вертолёт',
    shows: ['realism', 'thrill'],
    size: 'wide',
    at: 0.5,
    do: { read: ['Радиометрия'] },
  },
  {
    id: 'gear-ert',
    name: 'Станция ERT',
    shows: ['realism', 'science'],
    size: 'wide',
    at: 0.6,
    do: { read: ['ERT'] },
  },
  {
    id: 'gear-snd',
    name: 'Виброгрузовик',
    shows: ['realism', 'science'],
    size: 'wide',
    at: 0.45,
    do: { read: ['Сейсмика'] },
  },
  {
    id: 'panel',
    name: 'Разрез и кривые',
    shows: ['science', 'style'],
    size: 'wide',
    do: { read: ['Гравика', 'ERT', 'IP', 'Сейсмика'] },
  },
  {
    id: 'plan',
    name: 'План скважины',
    shows: ['thrill', 'style'],
    size: 'wide',
    do: { read: ['IP'], plan: 560 },
  },
  {
    id: 'bore',
    name: 'Спуск за долотом',
    shows: ['thrill', 'realism'],
    size: 'wide',
    do: { read: ['IP'], drill: 3 },
  },
  {
    id: 'found',
    name: 'Раскрытие',
    shows: ['thrill', 'geology', 'realism'],
    size: 'wide',
    everywhere: true,
    do: { drill: 'end' },
  },
  { id: 'phone', name: 'Телефон: начало', shows: ['phone', 'landscape'], size: 'phone' },
  {
    id: 'phone-panel',
    name: 'Телефон: показания',
    shows: ['phone'],
    size: 'phone',
    do: { read: ['IP', 'Сейсмика'] },
  },
  {
    id: 'phone-bore',
    name: 'Телефон: бурение',
    shows: ['phone', 'thrill'],
    size: 'phone',
    do: { read: ['IP'], drill: 3 },
  },
  { id: 'phone-side', name: 'Телефон на боку', shows: ['phone'], size: 'side' },
  {
    id: 'phone-side-panel',
    name: 'Телефон на боку: показания',
    shows: ['phone'],
    size: 'side',
    do: { read: ['Магнитка', 'Геохимия', 'IP', 'Сейсмика'] },
  },
];
/* чего в игре пока нет, поэтому и снять нельзя */
export const MISSING = ['река и водопад вблизи', 'речная терраса', 'скальные выходы'];
