import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, todayBaku } from "@/src/api";
import { addMeal, refreshDiary } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, ChipRow, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";

const CATS = ["favourites", "azerbaijani", "meat", "fish", "dairy", "fruits", "vegetables", "grains", "bakery", "desserts", "drinks", "snacks", "fast_food", "international", "low_calorie", "high_protein", "high_calorie"];
const CAT_LABEL: Record<string, [string, string, string]> = {
  azerbaijani: ["Azərbaycan", "Азербайджанская", "Azerbaijani"], meat: ["Ət və quş", "Мясо", "Meat"], fish: ["Balıq", "Рыба", "Fish"],
  dairy: ["Süd", "Молочные", "Dairy"], fruits: ["Meyvə", "Фрукты", "Fruits"], vegetables: ["Tərəvəz", "Овощи", "Vegetables"],
  grains: ["Taxıl", "Крупы", "Grains"], bakery: ["Çörək", "Выпечка", "Bakery"], desserts: ["Desert", "Десерты", "Desserts"],
  drinks: ["İçki", "Напитки", "Drinks"], snacks: ["Qəlyanaltı", "Перекусы", "Snacks"], fast_food: ["Fast food", "Фастфуд", "Fast food"], international: ["Beynəlxalq", "Международная", "International"],
};

export function PortionPanel({ food, initialMeal, date, onDone }: { food: any; initialMeal: string; date?: string; onDone: () => void }) {
  const { t, lang, foodName } = useI18n();
  const s = useS();
  const tx = useText();
  const [g, setG] = useState(String(food.serving_g || 100));
  const [unit, setUnit] = useState<"g" | "cup" | "piece" | "oz">("g");
  const [meal, setMeal] = useState(initialMeal);
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const unitFactor = unit === "cup" ? (Number(food.cup_g) || 240) : unit === "piece" ? (Number(food.piece_g) || Number(food.serving_g) || 100) : unit === "oz" ? 28.35 : 1;
  const grams = unit === "g" ? (+g || 0) : (+g || 0) * unitFactor;
  const f = grams / 100;
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await addMeal({ name: foodName(food), name_az: food.name_az, name_ru: food.name_ru, name_en: food.name_en, grams, kcal: food.kcal * f, protein: food.protein * f, carbs: food.carbs * f, fat: food.fat * f, fibre: (food.fibre || 0) * f, meal_type: meal, food_id: food.id, category: food.category, source: food.barcode ? "barcode" : "database", date: date || todayBaku() });
      toast(t.added); onDone();
    } catch { toast(t.error); }
    finally { setSaving(false); }
  };
  const reportFood = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      await api("/feedback", { body: { message: `Food data report: ${foodName(food)} (id: ${food.id || "unknown"}). Please review the nutrition, ingredients, or serving data.` } });
      toast(t.saved);
    } catch { toast(t.error); }
    finally { setReporting(false); }
  };
  return (
    <Card testID="portion-panel" style={{ gap: spacing.sm }}>
      <Text style={tx.h2}>{foodName(food)}</Text>
      {food.brand ? <Text style={tx.muted}>{food.brand}</Text> : null}
      <Text style={tx.muted}>{food.verified ? `✓ ${t.verified}` : t.estimated} · {food.source}</Text>
      <Wrap>{(["g", "cup", "piece", "oz"] as const).map((value) => <Chip key={value} testID={`portion-unit-${value}`} label={value === "g" ? "grams" : value === "cup" ? "cups" : value === "piece" ? "pieces" : "oz"} active={unit === value} onPress={() => setUnit(value)} />)}</Wrap>
      <Field testID="portion-grams" label={unit === "g" ? t.portion : `Amount (${unit})`} keyboardType="decimal-pad" value={g} onChangeText={setG} />
      <Text testID="portion-kcal" style={tx.h3}>{Math.round(food.kcal * f)} {t.kcal} · {Math.round(grams)} g · P{Math.round(food.protein * f)} C{Math.round(food.carbs * f)} F{Math.round(food.fat * f)}</Text>
      {food.ingredients ? <Text style={tx.muted}>{t.ingredients}: {food.ingredients}</Text> : null}
      {food.allergens?.length ? <Text style={tx.muted}>{t.allergies}: {food.allergens.join(", ")}</Text> : null}
      <Btn testID="report-food" title={lang === "ru" ? "Сообщить об ошибке" : lang === "az" ? "Səhv barədə məlumat ver" : "Report food data"} icon="flag-outline" variant="ghost" loading={reporting} disabled={reporting} onPress={() => { void reportFood(); }} />
      <Wrap>{(["breakfast", "lunch", "dinner", "snack"] as const).map((m) => <Chip key={m} testID={`portion-meal-${m}`} label={t[m]} active={meal === m} onPress={() => setMeal(m)} />)}</Wrap>
      <Btn testID="portion-save" title={t.add_to_diary} loading={saving} disabled={saving} onPress={save} />
    </Card>
  );
}

export default function AddFood() {
  const { t, lang, foodName } = useI18n();
  const { meal = "breakfast", date, manual: manualEntry, mealId, mode } = useLocalSearchParams<{ meal: string; date: string; manual?: string; mealId?: string; mode?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [sel, setSel] = useState<any>(null);
  const favoritePending = useRef(new Set<string>());
  const [manual, setManual] = useState(manualEntry === "1" || !!mealId);
  const [manualMeal, setManualMeal] = useState({ name: "", ingredients: "", grams: "100", kcal: "", protein: "", carbs: "", fat: "" });
  const [estimating, setEstimating] = useState(false);
  const [estimateNote, setEstimateNote] = useState("");
  const [estimateCurrent, setEstimateCurrent] = useState(false);
  const [nutritionEstimate, setNutritionEstimate] = useState<any>(null);
  const [savingMeal, setSavingMeal] = useState(false);
  const mealEdit = useQuery({ queryKey: ["meal-edit", mealId], enabled: !!mealId, queryFn: () => api<any>(`/meals/${mealId}`) });
  useEffect(() => {
    if (!mealEdit.data) return;
      setManualMeal({ name: mealEdit.data.name || "", ingredients: mealEdit.data.ingredients || "", grams: String(mealEdit.data.grams || 100), kcal: String(mealEdit.data.kcal ?? ""), protein: String(mealEdit.data.protein ?? 0), carbs: String(mealEdit.data.carbs ?? 0), fat: String(mealEdit.data.fat ?? 0) });
    setManual(true);
  }, [mealEdit.data]);
  const catalog = mode === "catalog";
  const foods = useQuery({
    enabled: catalog && !manual && !sel,
    queryKey: ["foods", q, cat],
    queryFn: async () => {
      const result = await (cat === "favourites" ? api<any[]>("/favourites") : api<any[]>(`/foods?q=${encodeURIComponent(q)}&category=${cat}`));
      return result.filter((item) => !String(item.id ?? "").startsWith("rcp_") && !item.recipe_id && item.kind !== "recipe");
    },
  });
  const fav = async (id: string) => {
    if (favoritePending.current.has(id)) return;
    favoritePending.current.add(id);
    const snapshots = queryClient.getQueriesData<any[]>({ queryKey: ["foods"] });
    const current = foods.data?.find((food: any) => food.id === id);
    const nextValue = !(current?.favourite || cat === "favourites");
    for (const [key, value] of snapshots) if (value) queryClient.setQueryData(key, value.map((food: any) => food.id === id ? { ...food, favourite: nextValue } : food));
    try { await api(`/favourites/${id}`, { method: "POST" }); }
    catch {
      for (const [key, value] of snapshots) queryClient.setQueryData(key, value);
      toast(t.error);
    } finally {
      favoritePending.current.delete(id);
      queryClient.invalidateQueries({ queryKey: ["foods"] });
    }
  };
  const categoryLabel = (c: string) => c === "low_calorie" ? t.food_low_calorie : c === "high_protein" ? t.food_high_protein : c === "high_calorie" ? t.food_high_calorie : CAT_LABEL[c][li];
  const requestMealEstimate = async () => {
    if (!manualMeal.name.trim() || !(+manualMeal.grams > 0)) throw new Error("Missing dish details");
    setEstimating(true);
    try {
      const result = await api<any>("/ai/estimate-meal", { body: { name: manualMeal.name.trim(), ingredients: manualMeal.ingredients.trim(), grams: +manualMeal.grams } });
      setManualMeal((current) => ({ ...current, kcal: String(Math.round(result.kcal)), protein: String(Math.round(result.protein)), carbs: String(Math.round(result.carbs)), fat: String(Math.round(result.fat)) }));
      setNutritionEstimate(result);
      setEstimateNote(result.note || t.estimate_uncertain);
      setEstimateCurrent(true);
      return result;
    } finally { setEstimating(false); }
  };
  const saveManualMeal = async () => {
    if (!manualMeal.name.trim() || !(+manualMeal.grams > 0)) return toast(t.error);
    if (mealId && (mealEdit.isLoading || mealEdit.isError || !mealEdit.data)) return toast(t.error);
    setSavingMeal(true);
    try {
      let values = manualMeal;
      let estimate = nutritionEstimate;
      const hasNutrition = [manualMeal.kcal, manualMeal.protein, manualMeal.carbs, manualMeal.fat].some((v) => v.trim() && +v > 0);
      if (!mealId && !hasNutrition) {
        try { estimate = await requestMealEstimate(); }
        catch { setEstimateCurrent(false); toast(t.estimate_failed); return; }
        values = { ...manualMeal, kcal: String(Math.round(estimate.kcal)), protein: String(Math.round(estimate.protein)), carbs: String(Math.round(estimate.carbs)), fat: String(Math.round(estimate.fat)) };
      }
      const existing = mealEdit.data;
      const body = { date: date || todayBaku(), meal_type: meal, source: existing?.source || "manual", name: manualMeal.name.trim(),
        name_az: existing?.name_az || estimate?.name_az || manualMeal.name.trim(), name_ru: existing?.name_ru || estimate?.name_ru || manualMeal.name.trim(), name_en: existing?.name_en || estimate?.name_en || manualMeal.name.trim(),
        ingredients: manualMeal.ingredients.trim(), grams: +manualMeal.grams, kcal: +values.kcal || 0, protein: +values.protein || 0,
        carbs: +values.carbs || 0, fat: +values.fat || 0, fibre: estimate?.fibre ?? existing?.fibre ?? 0, sugar: existing?.sugar || 0,
        food_id: existing?.food_id || null, recipe_id: existing?.recipe_id || null, category: existing?.category || null };
      if (mealId) await api(`/meals/${mealId}`, { method: "PUT", body });
      else await api("/meals", { body });
      refreshDiary(); toast(mealId ? t.saved : t.added); router.back();
    } catch { toast(t.error); }
    finally { setSavingMeal(false); }
  };
  const estimateMeal = async () => {
    try { await requestMealEstimate(); toast(t.estimate_ready); }
    catch { setEstimateCurrent(false); toast(t.estimate_failed); }
  };
  const li = ({ az: 0, ru: 1, en: 2, es: 2, fr: 2, de: 2, it: 2, tr: 2, ar: 2, pl: 2 } as Record<string, number>)[lang] ?? 2;

  if (manual)
    return (
      <View style={s.root}>
        <Header title={mealId ? t.edit_meal : t.manual_entry} onBack={() => manualEntry === "1" || mealId ? router.back() : setManual(false)} />
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
          <LinearGradient colors={[colors.brandPrimary, colors.info]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.manualHero}>
            <View style={s.manualHeroIcon}><Ionicons name="restaurant-outline" size={24} color={colors.onBrandPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.manualHeroTitle}>{mealId ? t.edit_meal : t.manual_hero}</Text>
              <Text style={s.manualHeroSub}>{t.manual_hero_sub}</Text>
            </View>
          </LinearGradient>
          <Card style={s.manualCard}>
            <View style={s.manualSectionTitle}><View style={s.manualSectionIcon}><Ionicons name="create-outline" size={18} color={colors.brandPrimary} /></View><Text style={tx.h3}>{t.manual_dish_details}</Text></View>
            <Field testID="manual-meal-name" label={t.food_name} value={manualMeal.name} onChangeText={(name) => { setManualMeal({ ...manualMeal, name }); setEstimateCurrent(false); setNutritionEstimate(null); }} />
            <Field testID="manual-meal-ingredients" label={t.dish_ingredients} placeholder={t.dish_ingredients_hint} multiline value={manualMeal.ingredients} onChangeText={(ingredients) => { setManualMeal({ ...manualMeal, ingredients }); setEstimateCurrent(false); setNutritionEstimate(null); }} />
            <Field testID="manual-meal-grams" label={t.portion} keyboardType="decimal-pad" value={manualMeal.grams} onChangeText={(grams) => { setManualMeal({ ...manualMeal, grams }); setEstimateCurrent(false); setNutritionEstimate(null); }} />
          </Card>
          <Card style={s.manualCard}>
            <View style={s.manualSectionTitle}><View style={s.manualSectionIcon}><Ionicons name="pie-chart-outline" size={18} color={colors.brandPrimary} /></View><Text style={tx.h3}>{t.manual_nutrition}</Text></View>
            <Text style={tx.muted}>{t.manual_nutrition_sub}</Text>
            <Btn testID="manual-meal-estimate" title={estimating ? t.estimating : t.estimate_nutrition} icon="sparkles-outline" variant="secondary" loading={estimating} disabled={estimating || !manualMeal.name.trim() || !(+manualMeal.grams > 0)} onPress={estimateMeal} />
            <Text testID="manual-meal-estimate-status" style={[tx.muted, estimateCurrent && { color: colors.success }]}>{estimateCurrent ? `${t.estimated} · ${estimateNote} · ${t.estimate_uncertain}` : t.estimate_nutrition_hint}</Text>
            <Field testID="manual-meal-kcal" label={t.calories} keyboardType="decimal-pad" value={manualMeal.kcal} onChangeText={(kcal) => { setManualMeal({ ...manualMeal, kcal }); setEstimateCurrent(false); }} />
            <View style={s.manualMacroRow}>
              {(["protein", "carbs"] as const).map((key) => <View key={key} style={s.manualMacroCell}><Field testID={`manual-meal-${key}`} label={t[key]} keyboardType="decimal-pad" value={manualMeal[key]} onChangeText={(value) => { setManualMeal({ ...manualMeal, [key]: value }); setEstimateCurrent(false); }} /></View>)}
            </View>
            <Field testID="manual-meal-fat" label={t.fat} keyboardType="decimal-pad" value={manualMeal.fat} onChangeText={(fat) => { setManualMeal({ ...manualMeal, fat }); setEstimateCurrent(false); }} />
          </Card>
          {mealId && mealEdit.isError ? <Text style={tx.muted}>{t.error}</Text> : null}
          <Btn testID="manual-meal-save" title={mealId ? t.save : t.add_to_diary} icon="checkmark-circle-outline" loading={savingMeal || (!!mealId && mealEdit.isLoading)} disabled={!manualMeal.name.trim() || !(+manualMeal.grams > 0) || savingMeal || (!!mealId && (mealEdit.isLoading || mealEdit.isError || !mealEdit.data))} onPress={saveManualMeal} />
        </KeyboardAwareScrollView>
      </View>
    );

  if (sel)
    return (
      <View style={s.root}>
        <Header title={t.add_meal} onBack={() => setSel(null)} />
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
          <PortionPanel food={sel} initialMeal={meal} date={date} onDone={() => router.back()} />
        </KeyboardAwareScrollView>
      </View>
    );

  if (!catalog && !manual) return (
    <View style={s.root}>
      <Header title={t.add_meal} onBack={() => router.back()} />
      <View style={{ padding: spacing.md, gap: spacing.md }}>
        <Text style={tx.muted}>{lang === "ru" ? "Выберите, как добавить блюдо в дневник." : lang === "az" ? "Yeməyi gündəliyə əlavə etmə üsulunu seçin." : "Choose how to add a meal to your diary."}</Text>
        <Btn testID="add-manually-button" title={t.manual_entry} icon="create-outline" onPress={() => setManual(true)} />
        <Btn testID="add-barcode-button" title={t.barcode} icon="barcode-outline" variant="secondary" onPress={() => router.push({ pathname: "/barcode", params: { meal, date } })} />
      </View>
    </View>
  );

  return (
    <View style={s.root}>
      <Header title={`${t.add_meal} · ${(t as any)[meal]}`} onBack={() => router.back()} />
      <View style={{ paddingHorizontal: spacing.md, marginBottom: spacing.xs }}>
        <Field testID="food-search-input" placeholder={t.search_food} value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      <View style={{ paddingVertical: spacing.sm }}>
        <ChipRow>
          <Chip testID="cat-all" label={t.all} active={!cat} onPress={() => setCat("")} />
          {CATS.map((c) => <Chip key={c} testID={`cat-${c}`} label={c === "favourites" ? `♥ ${t.favourites}` : categoryLabel(c)} active={cat === c} onPress={() => setCat(c)} />)}
        </ChipRow>
      </View>
      <FlatList
        data={(foods.data ?? []).filter((item: any) => !String(item.id ?? "").startsWith("rcp_") && !item.recipe_id && item.kind !== "recipe")}
        keyExtractor={(f) => f.id}
        contentContainerStyle={{ padding: spacing.md, paddingTop: spacing.xs, gap: spacing.sm, paddingBottom: insets.bottom + spacing.lg }}
        ListHeaderComponent={
          <Text style={[tx.muted, { marginBottom: spacing.sm }]}>{t.search_food}</Text>
        }
        ListEmptyComponent={foods.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : <Text style={tx.muted}>—</Text>}
        renderItem={({ item }) => (
          <Pressable testID={`food-item-${item.id}`} onPress={() => setSel(item)}>
            <Card style={s.item}>
              <View style={{ flex: 1 }}>
                <Text style={tx.h3} numberOfLines={1}>{foodName(item)}</Text>
                <Text style={tx.muted}>{item.kcal} {t.kcal} {t.per100} · P{item.protein} C{item.carbs} F{item.fat}</Text>
                <Text style={[tx.muted, { color: item.verified ? colors.success : colors.warning }]}>{item.verified ? `✓ ${t.verified}` : t.estimated}</Text>
              </View>
              <Pressable testID={`fav-${item.id}`} accessibilityRole="button" accessibilityLabel={t.favourites} hitSlop={10} onPress={(event) => { event.stopPropagation(); void fav(item.id); }}>
                <Ionicons name={item.favourite || cat === "favourites" ? "heart" : "heart-outline"} size={22} color={colors.protein} />
              </Pressable>
            </Card>
          </Pressable>
        )}
      />
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  manualHero: { borderRadius: 22, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  manualHeroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  manualHeroTitle: { color: c.onBrandPrimary, fontSize: 17, fontWeight: "900" },
  manualHeroSub: { color: c.onBrandPrimary, opacity: 0.84, fontSize: 13, marginTop: 4 },
  manualCard: { gap: spacing.md, borderRadius: 22, padding: spacing.md },
  manualSectionTitle: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  manualSectionIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  manualMacroRow: { flexDirection: "row", gap: spacing.md },
  manualMacroCell: { flex: 1 },
  item: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: 12 },
}));
