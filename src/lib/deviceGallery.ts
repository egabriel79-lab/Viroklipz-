export interface StoredDeviceMedia {
  id: string;
  kind: 'video' | 'photo';
  file: File;
  durationSec?: number;
  addedAt: number;
}

const DB_NAME = 'viroklipz_device_gallery';
const STORE_MEDIA = 'media_files';
const STORE_HANDLES = 'dir_handles';
const DB_VERSION = 1;

function openGalleryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('No se pudo abrir la galería local'));
  });
}

export async function loadSavedDeviceMedia(): Promise<StoredDeviceMedia[]> {
  try {
    const db = await openGalleryDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_MEDIA);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredDeviceMedia[]) : [];
        rows.sort((a, b) => b.addedAt - a.addedAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveDeviceMediaEntries(entries: StoredDeviceMedia[]): Promise<void> {
  if (entries.length === 0) return;
  try {
    const db = await openGalleryDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const entry of entries) {
        // Store at most ~40 recent items safely in browser quota
        store.put(entry);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function updateDeviceMediaDuration(id: string, durationSec: number): Promise<void> {
  try {
    const db = await openGalleryDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const record = getReq.result as StoredDeviceMedia | undefined;
        if (record) {
          record.durationSec = durationSec;
          store.put(record);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export function canUseDirectoryPicker(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.self === window.top &&
      'showDirectoryPicker' in window
    );
  } catch {
    return false;
  }
}

interface DirectoryHandleLike {
  values: () => AsyncIterable<{
    kind: 'file' | 'directory';
    name: string;
    getFile: () => Promise<File>;
  }>;
  queryPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export async function pickAndReadDirectoryFiles(): Promise<File[]> {
  const picker = (window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
  }).showDirectoryPicker;
  if (!picker) return [];
  const dirHandle = await picker({ mode: 'read' });
  try {
    const db = await openGalleryDb();
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).put({ id: 'primary_dir', handle: dirHandle });
  } catch {
    // ignore
  }
  return readMediaFilesFromDirectory(dirHandle);
}

export async function readSavedDirectoryIfPermitted(): Promise<File[]> {
  if (!canUseDirectoryPicker()) return [];
  try {
    const db = await openGalleryDb();
    const handle = await new Promise<DirectoryHandleLike | null>((resolve) => {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const req = tx.objectStore(STORE_HANDLES).get('primary_dir');
      req.onsuccess = () => resolve((req.result as { handle?: DirectoryHandleLike } | undefined)?.handle || null);
      req.onerror = () => resolve(null);
    });
    if (!handle) return [];
    const perm = handle.queryPermission ? await handle.queryPermission({ mode: 'read' }) : 'granted';
    if (perm !== 'granted') return [];
    return await readMediaFilesFromDirectory(handle);
  } catch {
    return [];
  }
}

async function readMediaFilesFromDirectory(dirHandle: DirectoryHandleLike): Promise<File[]> {
  const collected: File[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind !== 'file') continue;
    const lower = entry.name.toLowerCase();
    if (!/\.(mp4|webm|mov|mkv|m4v|jpg|jpeg|png|webp|gif)$/i.test(lower)) continue;
    try {
      const file = await entry.getFile();
      if (file.type.startsWith('video/') || file.type.startsWith('image/') || /\.(mp4|webm|mov|mkv|m4v|jpg|jpeg|png|webp)$/i.test(lower)) {
        collected.push(file);
      }
      if (collected.length >= 60) break;
    } catch {
      // skip unreadable file
    }
  }
  collected.sort((a, b) => b.lastModified - a.lastModified);
  return collected;
}
