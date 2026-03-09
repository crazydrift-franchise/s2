// ================================================================
// API CLIENT — talks to Express backend via /api/*
// In dev: Vite proxies /api → http://localhost:10000
// In prod: Express serves both frontend and /api on same port
// Falls back to localStorage cache if server unreachable
// ================================================================

export interface AppData {
  tasks: unknown[];
  contacts: unknown[];
  touchTasks: unknown[];
  dayWidths: Record<string, number>;
  savedAt?: string;
}

const LS_KEY = "planner_data_v2";

// ── Load ──────────────────────────────────────────────────────
export async function apiLoad(): Promise<AppData | null> {
  try {
    const res = await fetch("/api/data");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data) localStorage.setItem(LS_KEY, JSON.stringify(data));
    return data;
  } catch (err) {
    console.warn("API unavailable, using localStorage cache:", err);
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}

// ── Save (debounced 600ms) ────────────────────────────────────
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingData: AppData | null = null;
const saveCallbacks: Array<(ok: boolean) => void> = [];

export function apiSave(data: AppData, onDone?: (ok: boolean) => void): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch {}
  pendingData = data;
  if (onDone) saveCallbacks.push(onDone);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const payload = pendingData!;
    pendingData = null;
    const cbs = saveCallbacks.splice(0);
    try {
      const res = await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      cbs.forEach(cb => cb(res.ok));
    } catch {
      console.warn("Save to server failed, data is in localStorage cache");
      cbs.forEach(cb => cb(false));
    }
  }, 600);
}

// ── Immediate save ────────────────────────────────────────────
export async function apiSaveNow(data: AppData): Promise<boolean> {
  try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch {}
  try {
    const res = await fetch("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch { return false; }
}

// ── Backup download ───────────────────────────────────────────
export function downloadBackup(): void {
  window.open("/api/backup", "_blank");
}

// ── Restore from file ─────────────────────────────────────────
export async function restoreFromFile(file: File): Promise<AppData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as AppData;
        if (!data.tasks) throw new Error("Invalid backup");
        await fetch("/api/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        localStorage.setItem(LS_KEY, JSON.stringify(data));
        resolve(data);
      } catch (e) { reject(e); }
    };
    reader.onerror = () => reject(new Error("File read error"));
    reader.readAsText(file, "utf-8");
  });
}
