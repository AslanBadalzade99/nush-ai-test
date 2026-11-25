import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, api, todayBaku } from "@/src/api";
import { addMeal, defaultMealType } from "@/src/data";
import { localizePieceUnit, useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, ChipRow, Field, Header, Ionicons, toast, useText } from "@/src/ui";

const TAGS = ["azerbaijani", "international", "quick", "high_protein", "low_calorie", "budget", "healthy", "favourites"];

export default function Recipes() {
  const { t, lang } = useI18n();
  const { date: selectedDate } = useLocalSearchParams<{ date?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["recipes", q, tag], queryFn: () => api<any[]>(`/recipes?q=${encodeURIComponent(q)}&tag=${tag}`) });
  const fav = async (id: string) => { await api(`/recipes/${id}/favourite`, { method: "POST" }); queryClient.invalidateQueries({ queryKey: ["recipes"] }); };
  const addRecipe = async (r: any) => {
    const date = selectedDate || todayBaku();
    try {
      await addMeal({ name: r[`title_${lang}`], name_az: r.title_az, name_ru: r.title_ru, name_en: r.title_en, recipe_id: r.id, grams: 300, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, meal_type: defaultMealType(), source: "recipe", date });
      toast(t.added);
      router.push({ pathname: "/diary", params: { date } });
    } catch { toast(t.error); }
  };
  const tagLabel = (k: string) => (k === "favourites" ? `♥ ${t.favourites}` : (t as any)[`tag_${k}`]);

  return (
    <View style={s.root}>
      <Header title={t.recipe_library} onBack={() => router.back()} />
      <LinearGradient colors={[colors.brandPrimary, colors.info]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <View style={s.heroIcon}><Ionicons name="restaurant-outline" size={24} color={colors.onBrandPrimary} /></View>
        <View style={s.heroCopy}>
          <Text style={s.heroTitle}>{t.recipe_hero}</Text>
          <Text style={s.heroSubtitle}>{t.recipe_hero_sub}</Text>
        </View>
        <Pressable testID="recipes-add-custom" accessibilityRole="button" onPress={() => router.push({ pathname: "/add-food", params: { meal: defaultMealType(), date: selectedDate, manual: "1" } })} style={s.heroButton}>
          <Ionicons name="add" size={18} color={colors.onBrandPrimary} /><Text style={s.heroButtonText}>{t.manual_entry}</Text>
        </Pressable>
      </LinearGradient>
      <View style={{ paddingHorizontal: spacing.md, marginBottom: spacing.xs }}>
        <Field testID="recipe-search-input" placeholder={t.search_recipe} value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      <View style={{ paddingVertical: spacing.sm }}>
        <ChipRow>
          <Chip testID="recipe-tag-all" label={t.all} active={!tag} onPress={() => setTag("")} />
          {TAGS.map((k) => <Chip key={k} testID={`recipe-tag-${k}`} label={tagLabel(k)} active={tag === k} onPress={() => setTag(k)} />)}
        </ChipRow>
      </View>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: spacing.md, paddingTop: spacing.md, gap: spacing.sm, paddingBottom: insets.bottom + spacing.lg }}
        ListEmptyComponent={list.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : list.isError ? (
          <View style={{ alignItems: "center", gap: spacing.sm }}>
            <Text testID="recipes-error" style={tx.muted}>{list.error instanceof ApiError && list.error.status === 0 ? t.network : list.error.message}</Text>
            <Btn title={t.retry} variant="secondary" onPress={() => { void list.refetch(); }} />
          </View>
        ) : <Text testID="recipes-empty" style={tx.muted}>—</Text>}
        renderItem={({ item: r }) => (
          <Card testID={`recipe-${r.id}`} style={{ gap: spacing.sm }}>
            <Pressable onPress={() => setOpen(open === r.id ? null : r.id)} style={s.top}>
              <View style={{ flex: 1 }}>
                <Text style={tx.h3}>{r[`title_${lang}`]}</Text>
                <Text style={s.recipeMeta}>{r.prep_min} {t.minutes} · {Math.round(r.kcal)} {t.kcal} · ~{r.cost_azn} ₼</Text>
                <View style={s.macroRow}>
                  <Text style={s.macroP}>P {r.protein}g</Text><Text style={s.macroC}>C {r.carbs}g</Text><Text style={s.macroF}>F {r.fat}g</Text>
                </View>
                <Text style={[tx.muted, { color: colors.warning }]}>{t.estimated}</Text>
              </View>
              <Pressable testID={`recipe-fav-${r.id}`} hitSlop={10} onPress={() => fav(r.id)}>
                <Ionicons name={r.favourite ? "heart" : "heart-outline"} size={22} color={colors.protein} />
              </Pressable>
            </Pressable>
            {open === r.id && (
              <>
                <Text style={tx.h3}>{t.ingredients}</Text>
                {r.ingredients.map((i: any, idx: number) => <Text key={idx} style={tx.body}>• {i[`name_${lang}`]} — {localizePieceUnit(i.qty, lang)}</Text>)}
                <Text style={tx.h3}>{t.instructions}</Text>
                <Text style={tx.body}>{r[`steps_${lang}`]}</Text>
                <Btn testID={`recipe-add-${r.id}`} title={t.add_to_diary} icon="add" variant="secondary"
                  onPress={() => addRecipe(r)} />
              </>
            )}
          </Card>
        )}
      />
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  hero: { marginHorizontal: spacing.md, marginBottom: spacing.md, borderRadius: 22, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  heroCopy: { flex: 1 },
  heroTitle: { color: c.onBrandPrimary, fontSize: 16, fontWeight: "900" },
  heroSubtitle: { color: c.onBrandPrimary, opacity: 0.82, fontSize: 12, marginTop: 3 },
  heroButton: { minHeight: 40, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 3, paddingHorizontal: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.28)" },
  heroButtonText: { color: c.onBrandPrimary, fontSize: 11, fontWeight: "800" },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  recipeMeta: { color: c.muted, fontSize: 12, marginTop: 4 },
  macroRow: { flexDirection: "row", gap: spacing.sm, marginTop: 6 },
  macroP: { color: c.onBrandTertiary, backgroundColor: c.brandTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "800" },
  macroC: { color: c.onSurfaceSecondary, backgroundColor: c.surfaceTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" },
  macroF: { color: c.onSurfaceSecondary, backgroundColor: c.surfaceTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" },
}));
