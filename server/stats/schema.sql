-- события игры: по строке на событие. Личных данных нет: sid это случайный номер одного запуска
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,      -- когда пришло, мс
  day TEXT NOT NULL,        -- день по UTC, ГГГГ-ММ-ДД
  sid TEXT,                 -- случайный номер запуска
  place TEXT,               -- telegram или web
  lang TEXT,                -- язык браузера, две буквы
  screen TEXT,              -- phone или wide
  played INTEGER,           -- сколько контрактов игрок сыграл до этого запуска
  e TEXT NOT NULL,          -- launch, contract, survey, hole, end, season
  t INTEGER,                -- секунд от запуска
  ore TEXT,
  stage INTEGER,            -- номер контракта с нуля
  tool TEXT,                -- прибор замера
  result TEXT,              -- чем кончилась скважина
  n INTEGER,                -- какой по счёту замер или скважина в контракте
  won INTEGER,              -- итог контракта: 1 нашёл, 0 нет
  holes INTEGER,
  surveys INTEGER,
  spent INTEGER,            -- потрачено за контракт или цена скважины
  profit INTEGER,
  depth INTEGER,            -- глубина скважины, м
  met TEXT                  -- что встретил бур: water+void+hard
);
CREATE INDEX IF NOT EXISTS events_day ON events (day, e);
