/* ═══ ГДЕ ЗАПУЩЕНА ИГРА ═══ обычный браузер или окно Telegram (Mini App).
   Вне Telegram этот файл ничего не грузит и ничего не меняет. Внутри: раскрывает окно, не даёт свайпу вниз закрыть игру,
   красит шапку в цвет игры, отдаёт толчки телефону и хранит журнал геолога в облаке Telegram, чтобы он был один
   на всех устройствах игрока. Кто игрок, игра не спрашивает и не читает.
   Описание окна: https://core.telegram.org/bots/webapps. Как выложить: docs/telegram.md */

/* только то, чем игра пользуется. Каждая возможность проверяется по версии: старый Telegram просто обходится без неё */
interface WebApp {
  platform: string;
  isVersionAtLeast(v: string): boolean;
  ready(): void;
  expand(): void;
  openLink?(url: string): void;
  openTelegramLink?(url: string): void;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  setBottomBarColor?(c: string): void;
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  };
  CloudStorage?: {
    getItem(key: string, done: (err: unknown, value?: string) => void): void;
    setItem(key: string, value: string, done?: (err: unknown) => void): void;
  };
}
export interface Host {
  /* игра открыта в Telegram */
  inside: boolean;
  /* участок нарисован: Telegram убирает свою заставку */
  ready(): void;
  /* контракт начат и деньги потрачены: перед закрытием окна Telegram переспросит */
  busy(on: boolean): void;
  /* толчок телефона по имени события. Вернёт false, если Telegram его не взял */
  haptic(kind: string): boolean;
  /* журнал из облака Telegram. Нет облака или оно молчит: null */
  load(key: string): Promise<string | null>;
  save(key: string, value: string): void;
  /* открыть ссылку: страницу Telegram внутри Telegram, остальное в браузере */
  open(url: string): void;
}

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js',
  /* цвет подвала игры: шапка Telegram и полоса навигации Android сливаются с ней */
  DARK = '#14100d',
  WAIT = 4000,
  CLOUD_WAIT = 1500;
/* Telegram передаёт параметры запуска в адресе после #, а при перезагрузке внутри окна хранит их в sessionStorage */
const launched = () => {
  try {
    return (
      /tgWebApp(Data|Version|Platform)=/.test(location.hash) ||
      !!sessionStorage.getItem('__telegram__initParams') ||
      'TelegramWebviewProxy' in window
    );
  } catch {
    return false;
  }
};
/* скрипт Telegram грузим только внутри Telegram: в браузере и на Steam игра не зависит от чужого сервера */
const fetchApp = () =>
  new Promise<WebApp | null>((done) => {
    const s = document.createElement('script'),
      app = () => (window as any).Telegram?.WebApp ?? null;
    s.src = SCRIPT;
    s.onload = () => done(app());
    s.onerror = () => done(null);
    setTimeout(() => done(app()), WAIT);
    document.head.append(s);
  });
/* какой толчок у какого события. Имена те же, что у звуков буровой: src/ui/buzz.ts */
const HAPTIC: Record<
  string,
  | ['impact', 'light' | 'medium' | 'heavy' | 'rigid' | 'soft']
  | ['note', 'error' | 'success' | 'warning']
> = {
  order: ['impact', 'light'],
  ping: ['impact', 'light'],
  relic: ['impact', 'medium'],
  dud: ['impact', 'soft'],
  water: ['impact', 'medium'],
  hard: ['impact', 'rigid'],
  layer: ['impact', 'soft'],
  crust: ['impact', 'medium'],
  fall: ['note', 'warning'],
  win: ['note', 'success'],
};
const OUTSIDE: Host = {
  inside: false,
  ready() {},
  busy() {},
  haptic: () => false,
  load: async () => null,
  save() {},
  open: (url) => void window.open(url, '_blank', 'noopener'),
};
/* ошибка в чужом окне не должна останавливать игру */
const quiet = (f: () => void) => {
  try {
    f();
  } catch {
    /* этой возможности в этом Telegram нет */
  }
};

export const hostOf = (tg: WebApp | null): Host => {
  if (!tg) return OUTSIDE;
  const since = (v: string) => {
    try {
      return tg.isVersionAtLeast(v);
    } catch {
      return false;
    }
  };
  quiet(() => tg.expand());
  /* игра сама тянет панель и прицел вверх и вниз: свайп вниз не должен сворачивать окно */
  if (since('7.7')) quiet(() => tg.disableVerticalSwipes?.());
  if (since('6.9')) quiet(() => tg.setHeaderColor?.(DARK));
  if (since('6.1')) quiet(() => tg.setBackgroundColor?.(DARK));
  if (since('7.10')) quiet(() => tg.setBottomBarColor?.(DARK));
  if (typeof document !== 'undefined') document.documentElement.dataset.host = 'telegram';
  let asked = false;
  return {
    inside: true,
    ready: () => quiet(() => tg.ready()),
    busy(on) {
      if (on === asked || !since('6.2')) return;
      asked = on;
      quiet(() => (on ? tg.enableClosingConfirmation?.() : tg.disableClosingConfirmation?.()));
    },
    haptic(kind) {
      const h = HAPTIC[kind],
        f = tg.HapticFeedback;
      if (!h || !f || !since('6.1')) return false;
      quiet(() => (h[0] === 'impact' ? f.impactOccurred(h[1]) : f.notificationOccurred(h[1])));
      return true;
    },
    load: (key) =>
      new Promise((done) => {
        const cloud = tg.CloudStorage;
        if (!cloud || !since('6.9')) return done(null);
        setTimeout(() => done(null), CLOUD_WAIT);
        quiet(() => cloud.getItem(key, (err, value) => done(err || !value ? null : value)));
      }),
    open(url) {
      const own = /^https:\/\/t\.me\//.test(url);
      if (since('6.1') && (own ? tg.openTelegramLink : tg.openLink))
        return quiet(() => (own ? tg.openTelegramLink!(url) : tg.openLink!(url)));
      OUTSIDE.open(url);
    },
    save(key, value) {
      const cloud = tg.CloudStorage;
      /* облако берёт до 4096 знаков на запись: журнал в десять раз короче */
      if (cloud && since('6.9') && value.length <= 4096) quiet(() => cloud.setItem(key, value));
    },
  };
};
export const openHost = async (): Promise<Host> => hostOf(launched() ? await fetchApp() : null);
