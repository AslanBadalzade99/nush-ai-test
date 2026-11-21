import { storage } from "./utils/storage";

export async function readWorkoutList<T>(key: string): Promise<T[]> {
  const raw = await storage.getItem(key, "[]");
  try { const value = JSON.parse(raw || "[]"); return Array.isArray(value) ? value as T[] : []; } catch { return []; }
}

export async function removeWorkoutItem<T extends { id: string }>(key: string, id: string) {
  const items = await readWorkoutList<T>(key);
  return storage.setItem(key, JSON.stringify(items.filter((item) => item.id !== id)));
}
