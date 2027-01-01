# Terrascope

Геологическая разведка: приборы дают намёки, ты строишь догадку и ведёшь трубу к руде.

Играть: https://staller92.github.io/terrascope/

## Автор

Игру придумал и сделал автор: Telegram [@bloodninja_31](https://t.me/bloodninja_31), Instagram [likhtarovich_dzmitry](https://www.instagram.com/likhtarovich_dzmitry).

© 2027. Все права защищены: репозиторий открыт для чтения, копировать и использовать игру или её части можно только с разрешения автора. Подробно в `LICENSE`.

## Запуск

Нужны Node 22.17 или новее и Python 3.13 для Blender-скриптов.

```
npm install
npx playwright install chromium     # для снимков экрана
npm run check
npm run dev
```

Blender ставится как модуль Python: `pip install bpy numpy scipy pillow`. Готовые картинки уже лежат в `public`, Blender нужен, только чтобы их переделать: `python3 art/blender/rocks.py clay`.

`npm run dev` показывает игру в выбранном виде: пейзаж, породы, приборы, бурение, раскрытие находки. Общий график и план скважины пока только в прежней версии: `prototype/terrascope-2.html`, открывается двойным щелчком.

## Как работать с Claude Code

Открой папку, запусти `claude` и вставь первый промпт из `docs/prompts.md`.

Говори как обычно: «это нравится, а горы переделай». Навык `/taste` сам закроет одно и откроет другое.
