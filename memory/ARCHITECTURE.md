# Устройство

TypeScript, Three.js (WebGL 2), Vite. Карта папок и стрелка зависимостей: `CLAUDE.md`. Здесь то, что важно знать конвейеру.

```
app ──► ui, view ──► core ◄── agents, lab
             │          ▲
          skins       signal (размывает показания для экрана и роботов)
```

| Модуль         | Дверь                                   | Как проверить отдельно    |
| -------------- | --------------------------------------- | ------------------------- |
| правила        | `createSession` в `src/core/session.ts` | `npm test`, `npm run lab` |
| бурение        | `session.spud()` из `src/core/bore.ts`  | `tests/bore.test.ts`      |
| сигнал         | `listenTo` в `src/signal/signal.ts`     | `tests/signal.test.ts`    |
| облик          | `skin()` в `src/skins/skin.ts`          | `tests/skins.test.ts`     |
| сцена и камера | `createStage` в `src/view/stage.ts`     | `npm run shots`           |
| картинки       | `art/blender/*.py` → `public/`          | глазами                   |

## Для проверок в браузере

- `?seed=12&ore=copper&task=2` выбирает карту.
- `?still` останавливает движение, `?still&at=0.5` замирает посреди сцены.
- В режиме разработки есть `window.game`. В собранной игре его нет, и это проверяет конвейер.

## Конвейер

Папка `studio/`, запуск `./terra`. Описание: `studio/README.md`. Рабочие копии, снимки и база лежат рядом с проектом, в `../terrascope-studio`, и в Git не попадают.
