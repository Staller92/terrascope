/* основной облик: кино-реализм, выбран автором. Моды накладываются поверх */
import { DEPTHS, units } from '../content/depths';
import { ICON } from '../ui/icons';
import { PULSE, shaken } from '../ui/buzz';
import { sting } from '../ui/drillsound';
import { SOUNDS } from '../ui/sound';
import { TRACES } from '../view/marks';
import { chargeability, resistivity } from '../view/survey/electric';
import { gamma } from '../view/survey/gamma';
import { gravity } from '../view/survey/gravity';
import { magnet } from '../view/survey/magnet';
import { seismic } from '../view/survey/seismic';
import { soil } from '../view/survey/soil';
import type { Skin } from './skin';
import { ROCK } from './wall';
import { BODY, LEVEL, NOT, SHOT, SUM, TRAIT, WHO } from './sum';
import { AWAY, BRIEF, HOME, LESSON, MARK, PROBE, SCALE, VERSION } from './words';

export const CINE: Skin = {
  art: {},
  /* кадр техники, как снято в art/blender/fleet: ширина, выше и ниже земли, сдвиг, сколько снимков винта */
  frame: {
    drone: [140, 98, 4, 0, 3],
    heli: [190, 58, 5, -13, 3],
    truck: [196, 104, 8, 0],
    gravimeter: [92, 92, 7, 15],
    auger: [146, 126, 8, -34],
    station: [158, 74, 8, 2],
    pole: [64, 102, 8, 14],
    peg: [20, 26, 14, 0],
    geophone: [24, 20, 12, 0],
  },
  rig: { pic: 'rig/crawler', wide: 320, tall: 282, left: 202, low: 14 },
  scene: {
    mag: magnet,
    grav: gravity,
    cur: resistivity,
    ip: chargeability,
    snd: seismic,
    soil,
    rad: gamma,
  },
  trace: TRACES,
  /* четыре типа наведения с картинки автора. Техника ждёт там, откуда начнёт работу */
  aim: {
    mag: { kind: 'corridor', gear: 'drone', size: 1.45, from: 0, lift: 96, count: 11, reach: 220 },
    rad: { kind: 'corridor', gear: 'heli', size: 1.8, from: 0, lift: 62, count: 11, reach: 120 },
    grav: { kind: 'points', gear: 'gravimeter', size: 1.6, from: 0, lift: 0, count: 9, reach: 260 },
    soil: {
      kind: 'points',
      gear: 'auger',
      size: 1.35,
      from: 0,
      lift: 0,
      count: 0,
      step: 36,
      reach: 90,
    },
    cur: {
      kind: 'field',
      gear: 'station',
      size: 1.35,
      from: 0.5,
      lift: 0,
      count: 17,
      reach: units(DEPTHS.cur[1]),
    },
    ip: {
      kind: 'field',
      gear: 'station',
      size: 1.35,
      from: 0.5,
      lift: 0,
      count: 17,
      reach: units(DEPTHS.ip[1]),
    },
    snd: {
      kind: 'wave',
      gear: 'truck',
      size: 1.6,
      from: 0.5,
      lift: 0,
      count: 13,
      reach: units(DEPTHS.snd[1]),
    },
  },
  /* один цвет на прибор: он же у кнопки, у дорожки и у сцены. Взяты с картинки автора */
  tone: {
    mag: '#c45bff',
    grav: '#4fb2ff',
    cur: '#3fe0c0',
    ip: '#ff7a3a',
    snd: '#f1f6fb',
    soil: '#6cf052',
    rad: '#ffd23a',
    log: '#a9c7ff',
  },
  name: {},
  sign: {
    rust: 'Рыжие камни: так ржавеет железо. Бывают и пустыми',
    green: 'Зелёная корка: так окисляется медь. Бывает и принесённой',
    seep: 'Чёрная лужа: сюда могла просочиться нефть',
    pond: 'Круглое озерцо: такие бывают над алмазной трубкой, а бывают просто так',
    quartz: 'Белый кварц: в нём бывает золото, но чаще нет',
    yellow: 'Жёлтая охра: такой налёт даёт уран, но не только он',
    spring: 'Родник: где-то под землёй вода. Близко она или глубоко, не видно',
    sink: 'Просадка: земля здесь осела. Под ней вода могла вымыть пустоту, а могла и нет',
    boulder: 'Чёрные валуны: это базальт. Лежит ли он и под землёй, не видно',
  },
  stain: {
    rust: 'Ржавые потёки: их оставляет железо. Рядом ли оно, скажет магнитка',
    green: 'Малахит, зелёные прожилки: он растёт возле меди. Бывает и принесённым водой',
    seep: 'Чёрные поры: здесь прошла нефть. Осталась ли она рядом, ещё вопрос',
    pond: 'Красный гранат: спутник алмаза. Трубка может быть рядом, а может и нет',
    quartz: 'Белый кварц с блёстками: в таких жилах бывает золото, но чаще пусто',
    yellow: 'Жёлтая корка: такой налёт оставляет уран, но не только он',
  },
  lesson: LESSON,
  version: VERSION,
  brief: BRIEF,
  probe: PROBE,
  scale: SCALE,
  rock: ROCK,
  home: HOME,
  who: WHO,
  not: NOT,
  body: BODY,
  shot: SHOT,
  trait: TRAIT,
  level: LEVEL,
  sum: SUM,
  mark: MARK,
  word: {
    away: AWAY,
    where: 'Где искать',
    what: 'Что искать',
    deep: 'На какой глубине',
    check: 'Проверить',
    drill: 'Бурить',
    kit: 'Приборы',
    walk: 'Листай вбок, нажимай на приметы',
    work: 'К работе',
    next: 'Новый участок',
    onward: 'К контрактам',
    contract: 'Контракт',
    contracts: 'Контракты',
    take: 'Принять контракт',
    budget: 'Бюджет',
    goal: 'Найди залежь в этой долине и попади в неё скважиной.',
    guide: 'Полевой справочник',
    motto: 'Геологические экспедиции',
    begin: 'Выбрать контракт',
    seek: 'Поиск',
    'level-start': 'Начальный',
    'level-easy': 'Лёгкий',
    'level-mid': 'Средний',
    'level-hard': 'Сложный',
    novice: 'Советуем',
    going: 'В работе',
    closed: 'Выполнен',
    all: 'Все контракты',
    stay: 'Остаться на участке',
    swap: 'Бросить участок и сменить контракт',
    riskNow: 'Ты уже ищешь',
    riskHad: 'На участке',
    riskText:
      'Если сменить контракт, участок и всё, что ты о нём узнал, пропадут. Вернуться к нему потом можно, но место будет новое.',
    doneText: 'Контракт выполнен, прибыль на счету. Справочник можно перечитать.',
    wander: 'Свободный осмотр',
    about: 'Об игре',
    aboutText:
      'Под красивой землёй спрятана руда. Слушай землю приборами, строй догадку и веди скважину точно в цель. Двойное нажатие на долину прячет приборы, и можно просто погулять.',
    back: 'Продолжаем экспедицию',
    free: 'Свободная разведка',
    spent: 'Потрачено',
    profit: 'Прибыль',
    loss: 'Убыток',
    kept: 'Контракт остаётся за тобой',
    account: 'На счету',
    season: 'Сезон закрыт',
    seasonText:
      'Найдены все шесть ископаемых. На доске открылась свободная разведка: участок труднее с каждой находкой',
    rift: 'Пунктир это разлом',
    rifts: 'Пунктиры это разломы',
  },
  places: {
    fall: { name: 'Водопад', at: 0.264 },
    river: { name: 'Река', at: 0.505 },
    lake: { name: 'Озеро', at: 0.74 },
  },
  icon: ICON,
  sound: SOUNDS,
  spark: {
    iron: '#ff8a5c',
    copper: '#5cf0b4',
    oil: '#ffb64a',
    diamond: '#bfe8ff',
    gold: '#ffd54a',
    uranium: '#c8ff4a',
  },
  /* звуки буровой, на телефоне ещё и с толчком */
  sting: shaken(sting, PULSE),
};
