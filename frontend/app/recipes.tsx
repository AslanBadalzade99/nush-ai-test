import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, api, todayBaku } from "@/src/api";
import { addMeal, defaultMealType } from "@/src/data";
import { localizePieceUnit, useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, ChipRow, Field, Header, Ionicons, toast, useText } from "@/src/ui";

const TAGS = ["azerbaijani", "quick", "high_protein", "low_calorie", "budget", "healthy", "favourites"];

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
      <View style={{ paddingHorizontal: spacing.md }}>
        <Field testID="recipe-search-input" placeholder={t.search_recipe} value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      <ChipRow>
        <Chip testID="recipe-tag-all" label={t.all} active={!tag} onPress={() => setTag("")} />
        {TAGS.map((k) => <Chip key={k} testID={`recipe-tag-${k}`} label={tagLabel(k)} active={tag === k} onPress={() => setTag(k)} />)}
      </ChipRow>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: spacing.md, paddingTop: spacing.sm, gap: spacing.sm, paddingBottom: insets.bottom + spacing.lg }}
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
                <Text style={tx.muted}>{r.prep_min} {t.minutes} · {Math.round(r.kcal)} {t.kcal} · P{r.protein} C{r.carbs} F{r.fat} · ~{r.cost_azn} ₼</Text>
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
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
}));
