# Terrascope

Геологическая разведка: приборы дают намёки, ты строишь догадку и ведёшь трубу к руде.

## Запуск
Нужны Node 22.17 или новее и Python 3.13 для Blender-скриптов.

```
npm install
npx playwright install chromium     # для снимков экрана
npm run check
npm run dev
```

Blender ставится как модуль Python: `pip install bpy numpy scipy`. Можно и через обычный Blender: `blender -b -P art/blender/slice.py -- day art/out/day.png`.

Сейчас `npm run dev` показывает серую коробку: новое ядро на новой сцене, без красоты. Прежняя красивая версия открывается двойным щелчком: `prototype/terrascope-2.html`.

## Как работать с Claude Code
Открой папку, запусти `claude` и вставь первый промпт из `docs/prompts.md`.

Говори как обычно: «это нравится, а горы переделай». Навык `/taste` сам закроет одно и откроет другое.
