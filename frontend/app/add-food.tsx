import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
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
  const { t, foodName } = useI18n();
  const s = useS();
  const tx = useText();
  const [g, setG] = useState(String(food.serving_g || 100));
  const [meal, setMeal] = useState(initialMeal);
  const f = (+g || 0) / 100;
  const save = async () => {
    try {
      await addMeal({ name: foodName(food), name_az: food.name_az, name_ru: food.name_ru, name_en: food.name_en, grams: +g, kcal: food.kcal * f, protein: food.protein * f, carbs: food.carbs * f, fat: food.fat * f, fibre: (food.fibre || 0) * f, meal_type: meal, food_id: food.id, category: food.category, source: food.barcode ? "barcode" : "database", date: date || todayBaku() });
      toast(t.added); onDone();
    } catch { toast(t.error); }
  };
  return (
    <Card testID="portion-panel" style={{ gap: spacing.sm }}>
      <Text style={tx.h2}>{foodName(food)}</Text>
      {food.brand ? <Text style={tx.muted}>{food.brand}</Text> : null}
      <Text style={tx.muted}>{food.verified ? `✓ ${t.verified}` : t.estimated} · {food.source}</Text>
      <Field testID="portion-grams" label={t.portion} keyboardType="decimal-pad" value={g} onChangeText={setG} />
      <Text testID="portion-kcal" style={tx.h3}>{Math.round(food.kcal * f)} {t.kcal} · P{Math.round(food.protein * f)} C{Math.round(food.carbs * f)} F{Math.round(food.fat * f)}</Text>
      {food.ingredients ? <Text style={tx.muted}>{t.ingredients}: {food.ingredients}</Text> : null}
      {food.allergens?.length ? <Text style={tx.muted}>{t.allergies}: {food.allergens.join(", ")}</Text> : null}
      <Wrap>{(["breakfast", "lunch", "dinner", "snack"] as const).map((m) => <Chip key={m} testID={`portion-meal-${m}`} label={t[m]} active={meal === m} onPress={() => setMeal(m)} />)}</Wrap>
      <Btn testID="portion-save" title={t.add_to_diary} onPress={save} />
    </Card>
  );
}

export default function AddFood() {
  const { t, lang, foodName } = useI18n();
  const { meal = "breakfast", date } = useLocalSearchParams<{ meal: string; date: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [sel, setSel] = useState<any>(null);
  const [creating, setCreating] = useState<any>(null);
  const [manual, setManual] = useState(false);
  const [manualMeal, setManualMeal] = useState({ name: "", grams: "100", kcal: "", protein: "0", carbs: "0", fat: "0" });
  const foods = useQuery({
    queryKey: ["foods", q, cat],
    queryFn: () => (cat === "favourites" ? api<any[]>("/favourites") : api<any[]>(`/foods?q=${encodeURIComponent(q)}&category=${cat}`)),
  });
  const fav = async (id: string) => { await api(`/favourites/${id}`, { method: "POST" }); queryClient.invalidateQueries({ queryKey: ["foods"] }); };
  const categoryLabel = (c: string) => c === "low_calorie" ? t.food_low_calorie : c === "high_protein" ? t.food_high_protein : c === "high_calorie" ? t.food_high_calorie : CAT_LABEL[c][li];
  const createFood = async () => {
    try {
      const n = Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, +creating[k] || 0]));
      const f = await api("/foods", { body: { name_az: creating.name, ...n, category: "other", serving_g: 100 } });
      setCreating(null); setSel(f); queryClient.invalidateQueries({ queryKey: ["foods"] });
    } catch { toast(t.error); }
  };
  const saveManualMeal = async () => {
    if (!manualMeal.name.trim() || !(+manualMeal.grams > 0) || !(+manualMeal.kcal >= 0)) return toast(t.error);
    try {
      await api("/meals", { body: { date: date || todayBaku(), meal_type: meal, source: "manual", name: manualMeal.name.trim(), grams: +manualMeal.grams, kcal: +manualMeal.kcal, protein: +manualMeal.protein || 0, carbs: +manualMeal.carbs || 0, fat: +manualMeal.fat || 0 } });
      refreshDiary(); toast(t.added); router.back();
    } catch { toast(t.error); }
  };
  const li = { az: 0, ru: 1, en: 2 }[lang];

  if (manual)
    return (
      <View style={s.root}>
        <Header title={t.manual_entry} onBack={() => setManual(false)} />
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
          <Card style={{ gap: spacing.sm }}>
            <Field testID="manual-meal-name" label={t.food_name} value={manualMeal.name} onChangeText={(name) => setManualMeal({ ...manualMeal, name })} />
            <Field testID="manual-meal-grams" label={t.portion} keyboardType="decimal-pad" value={manualMeal.grams} onChangeText={(grams) => setManualMeal({ ...manualMeal, grams })} />
            <Field testID="manual-meal-kcal" label={t.calories} keyboardType="decimal-pad" value={manualMeal.kcal} onChangeText={(kcal) => setManualMeal({ ...manualMeal, kcal })} />
            {(["protein", "carbs", "fat"] as const).map((key) => <Field key={key} testID={`manual-meal-${key}`} label={t[key]} keyboardType="decimal-pad" value={manualMeal[key]} onChangeText={(value) => setManualMeal({ ...manualMeal, [key]: value })} />)}
            <Btn testID="manual-meal-save" title={t.add_to_diary} disabled={!manualMeal.name.trim() || !(+manualMeal.grams > 0)} onPress={saveManualMeal} />
          </Card>
        </KeyboardAwareScrollView>
      </View>
    );

  if (sel || creating)
    return (
      <View style={s.root}>
        <Header title={creating ? t.create_food : t.add_meal} onBack={() => { setSel(null); setCreating(null); }} />
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
          {sel ? <PortionPanel food={sel} initialMeal={meal} date={date} onDone={() => router.back()} /> : (
            <Card style={{ gap: spacing.sm }}>
              <Field testID="create-name" label={t.food_name} value={creating.name} onChangeText={(v) => setCreating({ ...creating, name: v })} />
              <Text style={tx.muted}>{t.per100}</Text>
              {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
                <Field key={k} testID={`create-${k}`} label={k === "kcal" ? t.calories : t[k]} keyboardType="decimal-pad" value={creating[k]} onChangeText={(v) => setCreating({ ...creating, [k]: v })} />
              ))}
              <Btn testID="create-save" title={t.save} disabled={!creating.name} onPress={createFood} />
            </Card>
          )}
        </KeyboardAwareScrollView>
      </View>
    );

  return (
    <View style={s.root}>
      <Header title={`${t.add_meal} · ${(t as any)[meal]}`} onBack={() => router.back()} />
      <View style={{ paddingHorizontal: spacing.md }}>
        <Field testID="food-search-input" placeholder={t.search_food} value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      <ChipRow>
        <Chip testID="cat-all" label={t.all} active={!cat} onPress={() => setCat("")} />
        {CATS.map((c) => <Chip key={c} testID={`cat-${c}`} label={c === "favourites" ? `♥ ${t.favourites}` : categoryLabel(c)} active={cat === c} onPress={() => setCat(c)} />)}
      </ChipRow>
      <FlatList
        data={foods.data ?? []}
        keyExtractor={(f) => f.id}
        contentContainerStyle={{ padding: spacing.md, paddingTop: spacing.xs, gap: spacing.sm, paddingBottom: insets.bottom + spacing.lg }}
        ListHeaderComponent={
          <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
            <Btn testID="add-manually-button" title={t.manual_entry} icon="create-outline" variant="secondary" onPress={() => setManual(true)} />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Btn testID="create-food-button" style={{ flex: 1 }} title={t.create_food} icon="create-outline" variant="ghost" onPress={() => setCreating({ name: q, kcal: "", protein: "", carbs: "", fat: "" })} />
              <Btn testID="add-barcode-button" title="" icon="barcode-outline" variant="ghost" onPress={() => router.push({ pathname: "/barcode", params: { meal } })} />
            </View>
          </View>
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
              <Pressable testID={`fav-${item.id}`} hitSlop={10} onPress={() => fav(item.id)}>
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
  item: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: 12 },
}));
