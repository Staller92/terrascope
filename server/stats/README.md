# Сборщик статистики

Маленькая функция на Cloudflare Workers и база D1. Считает запуски, контракты, замеры, скважины и итоги. Кто игрок, не знает: имя, адрес и данные Telegram сюда не приходят.

Пока адрес сборщика не задан, игра ничего никуда не шлёт.

## Поставить

Нужен бесплатный аккаунт Cloudflare. В этой папке:

```
npx wrangler login
npx wrangler d1 create terrascope-stats          # напечатает database_id, вставить его в wrangler.toml
npx wrangler d1 execute terrascope-stats --remote --file=./schema.sql
npx wrangler secret put STATS_KEY                # придумать ключ, по нему открывается сводка
npx wrangler deploy                              # напечатает адрес вида https://terrascope-stats.<имя>.workers.dev
```

Потом на GitHub: Settings → Secrets and variables → Actions → Variables → New repository variable, имя `STATS_URL`, значение `https://terrascope-stats.<имя>.workers.dev/e`. Запустить выкладку ещё раз: Actions → pages → Run workflow.

## Смотреть

`https://terrascope-stats.<имя>.workers.dev/stats?key=<ключ>&days=14`

- `byDay`: по дням запуски (всего и из Telegram), начатые контракты, замеры, скважины, находки, промахи, закрытые сезоны.
- `tools`: какой прибор сколько раз заказали.
- `contracts`: по ископаемому и номеру контракта находки, промахи, скважин и замеров на контракт, средняя прибыль.
- `holes`: чем кончались скважины и на какой глубине.

Любой другой вопрос: запрос к таблице `events` в панели Cloudflare, D1 → terrascope-stats → Console.

## Что не считается

- Уникальные игроки: постоянной метки устройства нет, считаются запуски.
- Из России часть событий не дойдёт: Cloudflare там замедлен.
- Браузер с просьбой «не отслеживать» не шлёт ничего.
