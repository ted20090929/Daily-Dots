/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MoodRecord } from './types';

const DB_NAME = 'daily-dots';
const DB_VERSION = 1;
const STORE_NAME = 'moods';
const LOCAL_STORAGE_KEY = 'daily-dots-moods-v1';

interface StoredMoodRow extends MoodRecord {
  id: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB open request was blocked'));
    };
  });

  return dbPromise;
}

function loadFromLocalStorage(): Record<string, MoodRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, MoodRecord>;
  } catch {
    return {};
  }
}

function saveToLocalStorage(id: string, record: MoodRecord): void {
  try {
    const current = loadFromLocalStorage();
    current[id] = record;
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(current));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new Error('瀏覽器儲存空間已滿，請更換較小的照片後再試。');
    }
    throw new Error('儲存失敗，請確認瀏覽器允許儲存資料。');
  }
}

function normalizeRecord(row: StoredMoodRow): MoodRecord {
  return row.photo
    ? { mood: row.mood, note: row.note, photo: row.photo }
    : { mood: row.mood, note: row.note };
}

export async function loadMoods(): Promise<Record<string, MoodRecord>> {
  try {
    const db = await openDatabase();
    return await new Promise<Record<string, MoodRecord>>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const rows = (request.result ?? []) as StoredMoodRow[];
        const result: Record<string, MoodRecord> = {};
        for (const row of rows) {
          if (row && typeof row.id === 'string') {
            result[row.id] = normalizeRecord(row);
          }
        }
        resolve(result);
      };

      request.onerror = () => {
        reject(request.error ?? new Error('Failed to read moods from IndexedDB'));
      };
    });
  } catch {
    return loadFromLocalStorage();
  }
}

export async function saveMood(id: string, record: MoodRecord): Promise<void> {
  const normalized: MoodRecord = record.photo
    ? { mood: record.mood, note: record.note, photo: record.photo }
    : { mood: record.mood, note: record.note };

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const row: StoredMoodRow = { id, ...normalized };
      store.put(row);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write mood to IndexedDB'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new Error('瀏覽器儲存空間已滿，請更換較小的照片後再試。');
    }
    saveToLocalStorage(id, normalized);
  }
}
