/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { MoodRecord, MoodType } from './src/types';

const VALID_MOODS = new Set<MoodType>(['bad', 'ok', 'good']);
const DATE_ID_REGEX = /^\d{4}-\d{2}-\d{2}$/;

interface MoodRow {
  id: string;
  mood: MoodType;
  note: string;
  photo: string | null;
}

export function initDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS moods (
      id TEXT PRIMARY KEY,
      mood TEXT NOT NULL CHECK (mood IN ('bad', 'ok', 'good')),
      note TEXT NOT NULL DEFAULT '',
      photo TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}

export function createApiRouter(db: DatabaseSync): express.Router {
  const router = express.Router();

  const selectAllStmt = db.prepare('SELECT id, mood, note, photo FROM moods ORDER BY id ASC');
  const upsertStmt = db.prepare(`
    INSERT INTO moods (id, mood, note, photo, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      mood = excluded.mood,
      note = excluded.note,
      photo = excluded.photo,
      updated_at = datetime('now')
  `);
  const deleteStmt = db.prepare('DELETE FROM moods WHERE id = ?');

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  router.get('/moods', (_req, res) => {
    const rows = selectAllStmt.all() as unknown as MoodRow[];
    const result: Record<string, MoodRecord> = {};
    for (const row of rows) {
      result[row.id] = row.photo
        ? { mood: row.mood, note: row.note, photo: row.photo }
        : { mood: row.mood, note: row.note };
    }
    res.json(result);
  });

  router.put('/moods/:id', (req, res) => {
    const { id } = req.params;
    if (!DATE_ID_REGEX.test(id)) {
      res.status(400).json({ error: '無效的日期格式，應為 YYYY-MM-DD' });
      return;
    }

    const { mood, note, photo } = req.body ?? {};
    if (typeof mood !== 'string' || !VALID_MOODS.has(mood as MoodType)) {
      res.status(400).json({ error: '無效的心情類型' });
      return;
    }
    if (note !== undefined && typeof note !== 'string') {
      res.status(400).json({ error: '筆記內容格式錯誤' });
      return;
    }
    if (photo !== undefined && photo !== null && typeof photo !== 'string') {
      res.status(400).json({ error: '照片資料格式錯誤' });
      return;
    }

    const normalizedNote = note ?? '';
    const normalizedPhoto = photo && photo.length > 0 ? photo : null;

    upsertStmt.run(id, mood, normalizedNote, normalizedPhoto);

    const record: MoodRecord = normalizedPhoto
      ? { mood: mood as MoodType, note: normalizedNote, photo: normalizedPhoto }
      : { mood: mood as MoodType, note: normalizedNote };

    res.json({ id, ...record });
  });

  router.delete('/moods/:id', (req, res) => {
    const { id } = req.params;
    if (!DATE_ID_REGEX.test(id)) {
      res.status(400).json({ error: '無效的日期格式，應為 YYYY-MM-DD' });
      return;
    }

    const info = deleteStmt.run(id);
    res.json({ deleted: info.changes > 0 });
  });

  return router;
}

export async function createServer(options?: {
  dbPath?: string;
  isProduction?: boolean;
}) {
  const isProduction = options?.isProduction ?? process.env.NODE_ENV === 'production';
  const dbPath =
    options?.dbPath ??
    process.env.DB_PATH ??
    path.resolve(process.cwd(), 'data', 'daily-dots.db');

  const db = initDatabase(dbPath);
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use('/api', createApiRouter(db));

  // Return JSON errors for malformed payloads or oversized bodies
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err.type === 'entity.too.large') {
      res.status(413).json({ error: '圖片或資料過大，請更換較小的照片後再試' });
      return;
    }
    if (err.status === 400) {
      res.status(400).json({ error: '請求格式錯誤' });
      return;
    }
    next(err);
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return { app, db };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';

  createServer()
    .then(({ app, db }) => {
      const server = app.listen(port, host, () => {
        console.log(`Daily Dots server listening on http://${host}:${port}`);
      });

      const shutdown = () => {
        server.close(() => {
          db.close();
          process.exit(0);
        });
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
