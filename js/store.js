// 학생이 올린 작품과 감상 노트를 "이 기기의 브라우저"에만 저장합니다.
// 서버로 전송되는 데이터는 없습니다.

const DB_NAME = 'ras_art';
const DB_VERSION = 1;
const STORE = 'works';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    const result = fn(store);
    t.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function listWorks() {
  try {
    const works = await tx('readonly', (s) => s.getAll());
    return (works || []).sort((a, b) => a.createdAt - b.createdAt);
  } catch (e) {
    console.warn('작품을 불러오지 못했어요', e);
    return [];
  }
}

export function saveWork(work) {
  return tx('readwrite', (s) => s.put(work));
}

export function deleteWork(id) {
  return tx('readwrite', (s) => s.delete(id));
}

// ---------- 감상 노트 (localStorage) ----------
const NOTE_KEY = 'ras_art_notes_v1';

function readNotes() {
  try {
    return JSON.parse(localStorage.getItem(NOTE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function getNote(workId) {
  return readNotes()[workId] || null;
}

export function setNote(workId, note) {
  const all = readNotes();
  all[workId] = { ...note, savedAt: Date.now() };
  try {
    localStorage.setItem(NOTE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

export function allNotes() {
  return readNotes();
}

// ---------- 파일 변환 도우미 ----------
export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function dataURLToBlob(dataURL) {
  const res = await fetch(dataURL);
  return res.blob();
}

// 큰 사진은 최대 1600px로 줄여서 저장 공간을 아낍니다.
export function resizeImage(file, maxSize = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('변환 실패'))), 'image/jpeg', 0.88);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이미지를 읽을 수 없어요'));
    };
    img.src = url;
  });
}
