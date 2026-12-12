import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import type { Lang } from "./i18n";
import { storage } from "./utils/storage";

export type ReminderKey = "breakfast" | "lunch" | "water" | "evening";
export type Reminder = { enabled: boolean; hour: number; minute: number };
export type Reminders = Record<ReminderKey, Reminder>;

export const DEFAULT_REMINDERS: Reminders = {
  breakfast: { enabled: true, hour: 8, minute: 30 },
  lunch: { enabled: true, hour: 13, minute: 0 },
  water: { enabled: false, hour: 16, minute: 0 },
  evening: { enabled: true, hour: 21, minute: 0 },
};

const TEXT: Partial<Record<Lang, Record<ReminderKey, [string, string]>>> = {
  az: {
    breakfast: ["Sabahın xeyir! ☀️", "Günə səhər yeməyini planlamaqla başla."],
    lunch: ["Nahar vaxtı", "Naharını qeyd etmisən?"],
    water: ["Su vaxtı 💧", "Bir stəkan su içməyin vaxtıdır."],
    evening: ["Günün icmalı hazırdır", "Bugünkü qidalanmana bir nəzər sal."],
  },
  ru: {
    breakfast: ["Доброе утро! ☀️", "Начните день с планирования завтрака."],
    lunch: ["Время обеда", "Вы уже записали обед?"],
    water: ["Время воды 💧", "Пора выпить стакан воды."],
    evening: ["Итоги дня готовы", "Загляните в своё питание за сегодня."],
  },
  en: {
    breakfast: ["Good morning! ☀️", "Start your day by planning your breakfast."],
    lunch: ["Lunch time", "Have you logged your lunch?"],
    water: ["Water time 💧", "Time to drink some water."],
    evening: ["Your daily summary is ready", "Take a look at today's nutrition."],
  },
};

const KEY = "reminders_v1";
export const remindersSupported = Platform.OS !== "web";

if (remindersSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function loadReminders(): Promise<Reminders> {
  const raw = await storage.getItem(KEY, null);
  if (!raw) return DEFAULT_REMINDERS;
  try {
    return { ...DEFAULT_REMINDERS, ...JSON.parse(raw as string) };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

// Re-schedules all local daily reminders (no server push involved).
export async function hasSavedReminders() {
  return !!(await storage.getItem(KEY, null));
}

export async function storeReminders(r: Reminders) {
  await storage.setItem(KEY, JSON.stringify(r));
}

export async function applyReminders(r: Reminders, lang: Lang) {
  await storage.setItem(KEY, JSON.stringify(r));
  if (!remindersSupported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("reminders", { name: "Reminders", importance: Notifications.AndroidImportance.DEFAULT });
  }
  for (const k of Object.keys(r) as ReminderKey[]) {
    if (!r[k].enabled) continue;
    const [title, body] = (TEXT[lang] || TEXT.en!)[k];
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r[k].hour, minute: r[k].minute, channelId: "reminders" },
    });
  }
}
