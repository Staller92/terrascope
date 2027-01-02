/* ═══ ЛАГЕРЬ ═══ запись текущей экспедиции: закрыл игру, вернулся и продолжаешь с того же места, даже посреди скважины.
   Храним не состояние, а дела игрока по порядку. Правила от кадров не зависят, поэтому те же дела на том же участке
   дают то же самое до доллара. Где руда, запись не знает: в ней только зерно участка, как и в самой сессии */
import type { Bore, BoreEvent, OreId, Point, Session, ToolId } from '../core/types';

/* правила участка поменялись так, что старая запись повторится иначе: подними число, и она не откроется */
const RULES = 1,
  KEY = 'terrascope.camp',
  STEP = 2,
  FAR = 40; /* как часто запоминать спуск, в единицах карты */
export type Deed =
  | ['measure', ToolId, number]
  | ['spud', number, Point[]]
  /* добурил до этой отметки. wall: и упёрся в базальт, сама отметка при этом не выросла */
  | ['go', number, 'wall'?]
  | ['steer', Point[]]
  | ['through']
  | ['lift'];
export interface Camp {
  rules: number;
  seed: number;
  ore: OreId;
  /* какой контракт в работе и какой была серия: по ним собирается тот же участок */
  stage: number;
  streak: number;
  /* игрок принял контракт или уже начал работать */
  begun: boolean;
  deeds: Deed[];
  /* сколько денег было в момент записи: по ним видно, что повтор сошёлся */
  money: number;
}
export interface Back {
  /* незаконченная скважина и то, что в ней случилось последним */
  bore: Bore | null;
  event: BoreEvent | null;
  aims: Point[];
}

export const parseCamp = (text: string | null | undefined): Camp | null => {
  try {
    const q = JSON.parse(text ?? 'null');
    return q?.rules === RULES && Number.isFinite(q.seed) && Array.isArray(q.deeds) ? q : null;
  } catch {
    return null;
  }
};
export const readCamp = (): Camp | null => {
  try {
    return parseCamp(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const store = (c: Camp | null) => {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
  } catch {
    /* в этом окне сохранять нельзя: играем без памяти */
  }
};
export const newCamp = (c: Pick<Camp, 'seed' | 'ore' | 'stage' | 'streak'>): Camp => ({
  seed: c.seed,
  ore: c.ore,
  stage: c.stage,
  streak: c.streak,
  rules: RULES,
  begun: false,
  deeds: [],
  money: 0,
});

/* смотрит за сессией и записывает дела. save подменяют тесты */
export const watchCamp = (s: Session, c: Camp, save: (c: Camp | null) => void = store) => {
  const { measure, spud } = s,
    keep = () => {
      c.money = s.money;
      if (s.state === 'play') return save(c);
      /* выполнен: продолжать нечего. Сорван: контракт остаётся за игроком, участок будет новый */
      save(
        s.state === 'won'
          ? null
          : {
              ...newCamp({ ...c, seed: Math.floor(Math.random() * 1e6), streak: 0 }),
              begun: true,
              money: s.cfg.money.budget,
            },
      );
    },
    add = (d: Deed) => {
      c.deeds.push(d);
      c.begun = true;
      keep();
    };
  /* спуск пишется раз в FAR. Перед поворотом и подъёмом, и когда окно закрывают, дописываем пройденное до метра:
     иначе деньги при повторе не сойдутся */
  const settle = (b: Bore) => {
    const last = c.deeds[c.deeds.length - 1];
    if (last?.[0] === 'go') last[1] = b.s;
  };
  const follow = (b: Bore) => {
    const { go, steer, through, lift } = b;
    b.go = (ds) => {
      const e = go(ds),
        last = c.deeds[c.deeds.length - 1];
      if (last[0] === 'go') {
        if (!e && b.s - last[1] < FAR) return e;
        c.deeds.pop();
      } else if (!b.s && !e) return e;
      add(e?.k === 'hard' ? ['go', b.s, 'wall'] : ['go', b.s]);
      return e;
    };
    b.steer = (aims) => {
      settle(b);
      const r = steer(aims);
      if (r) add(['steer', aims.map((a) => ({ x: a.x, y: a.y }))]);
      return r;
    };
    b.through = () => {
      const r = through();
      if (r !== null) add(['through']);
      return r;
    };
    b.lift = () => {
      const over = b.over;
      if (!over) settle(b);
      const h = lift();
      if (!over) add(['lift']);
      return h;
    };
    return b;
  };
  s.measure = (id, x, y) => {
    const o = measure(id, x, y);
    if (o) add(['measure', id, x]);
    return o;
  };
  s.spud = (p) => {
    const b = spud(p);
    if (!b) return null;
    add(['spud', p.x0, p.aims.map((a) => ({ x: a.x, y: a.y }))]);
    return follow(b);
  };
  if (s.bore) follow(s.bore);
  keep();
  return {
    /* окно закрывают: последние метры спуска тоже в записи */
    flush() {
      if (s.state !== 'play' || !s.bore) return;
      settle(s.bore);
      keep();
    },
  };
};

/* повторить записанное на свежей сессии. Не сошлось или запись испорчена: null, и игрок получит новый участок
   того же контракта */
export const replayCamp = (s: Session, c: Camp): Back | null => {
  try {
    return replay(s, c);
  } catch {
    return null;
  }
};
const replay = (s: Session, c: Camp): Back | null => {
  let b: Bore | null = null,
    event: BoreEvent | null = null,
    aims: Point[] = [];
  for (const d of c.deeds) {
    event = null;
    if (d[0] === 'measure') {
      if (!s.measure(d[1], d[2])) return null;
    } else if (d[0] === 'spud') {
      b = s.spud({ x0: d[1], aims: (aims = d[2]) });
      if (!b) return null;
    } else if (!b) return null;
    else if (d[0] === 'go') {
      while (b.s < d[1] - 1e-6) {
        const at: number = b.s;
        event = b.go(STEP);
        if (b.s <= at) return null;
      }
      if (d[2]) event = b.go(STEP);
    } else if (d[0] === 'steer') {
      if (!b.steer((aims = d[1]))) return null;
    } else if (d[0] === 'through') {
      if (b.through() === null) return null;
    } else {
      b.lift();
      b = null;
    }
  }
  return s.money === c.money && s.state === 'play' ? { bore: b, event, aims } : null;
};
