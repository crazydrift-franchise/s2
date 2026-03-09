# Локальная разработка

## Почему нужно запускать ДВА процесса

Приложение состоит из:
- **Vite** (порт 5173) — фронтенд с hot-reload
- **Express сервер** (порт 10000) — API + сохранение данных

Vite автоматически проксирует все `/api/*` запросы на порт 10000.

## Запуск

### Терминал 1 — Express сервер:
```bash
npm run dev:server
# или
node server/index.js
```

### Терминал 2 — Vite фронтенд:
```bash
npm run dev
```

Открывай: http://localhost:5173

## На продакшне (Render / Timeweb)

Запускается только `npm start` = `node server/index.js`
Express сам отдаёт собранный фронтенд из `dist/`.

```bash
npm run build   # сборка фронтенда
npm start       # запуск всего
```
