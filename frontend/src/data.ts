import { useQuery } from "@tanstack/react-query";

import { api, todayBaku } from "./api";
import { Lang } from "./i18n";
import { queryClient } from "./query-client";

export const useDiary = (date = todayBaku(), lang?: Lang) => useQuery({ queryKey: ["diary", date, lang], queryFn: () => api(`/diary?date=${date}`) });
export const useSub = () => useQuery({ queryKey: ["sub"], queryFn: () => api("/subscription") });
export const refreshDiary = () => {
  queryClient.invalidateQueries({ queryKey: ["diary"] });
  queryClient.invalidateQueries({ queryKey: ["weekly"] });
  queryClient.invalidateQueries({ queryKey: ["weekly-report"] });
  queryClient.invalidateQueries({ queryKey: ["streak"] });
};

export const optimisticWater = (date: string, ml: number) => {
  queryClient.setQueriesData({ queryKey: ["diary", date] }, (old: any) => old ? { ...old, water_ml: (old.water_ml ?? 0) + ml } : old);
};

export const newClientId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export async function addMeal(m: { name: string; name_az?: string; name_ru?: string; name_en?: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; fibre?: number; sugar?: number; meal_type: string; source?: string; category?: string; food_id?: string; recipe_id?: string; date?: string }) {
  const r = await api("/meals", { body: { date: todayBaku(), client_id: newClientId(), ...m } });
  refreshDiary();
  return r;
}

export const defaultMealType = () => {
  const h = new Date(Date.now() + 4 * 3600 * 1000).getUTCHours();
  return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snack";
};

export const boostActive = (sub: any) => !!sub?.boost_until && new Date(sub.boost_until) > new Date();
