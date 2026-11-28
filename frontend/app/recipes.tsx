import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, ImageBackground, Modal, Pressable, ScrollView, Text, View, type ImageStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, api, todayBaku } from "@/src/api";
import { addMeal, defaultMealType } from "@/src/data";
import { localizePieceUnit, useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { recipeImages } from "@/src/recipe-images";
import { Btn, Card, Chip, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";

const CATEGORIES = [
  { id: "ordinary", icon: "🍕", image: "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=500&q=80" },
  { id: "vegetarian", icon: "🥦", image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80" },
  { id: "pescatarian", icon: "🍣", image: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=500&q=80" },
  { id: "vegan", icon: "🥑", image: "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=500&q=80" },
  { id: "no_cook", icon: "🥗", image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80" },
];
const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const MEAL_ICONS = ["🍳", "🍜", "🥩", "🍏"];
const COLLECTIONS = [
  { id: "top_breakfast", meal: "breakfast", tag: "high_protein", image: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=700&q=80" },
  { id: "dinner_20", meal: "dinner", tag: "quick", image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80" },
  { id: "takeaway", meal: "lunch", tag: "quick", image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=700&q=80" },
  { id: "protein_bomb", meal: "", tag: "high_protein", image: "https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=700&q=80" },
  { id: "energy_day", meal: "", tag: "healthy", image: "https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=700&q=80" },
  { id: "street_food", meal: "", tag: "street_food", image: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=700&q=80" },
  { id: "members_picks", meal: "", tag: "high_protein", image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80" },
];
const CUISINES = [
  ["italian", "🇮🇹"], ["french", "🇫🇷"], ["spanish", "🇪🇸"], ["georgian", "🇬🇪"],
  ["japanese", "🇯🇵"], ["greek", "🇬🇷"], ["azerbaijani", "🇦🇿"],
] as const;
const CALORIE_BANDS = [[50, 100], [100, 200], [200, 300], [300, 400], [400, 500], [500, 600], [600, 700], [700, 0]] as const;
const NUTRIENTS = ["high_protein", "low_fat", "low_carb", "vegetables", "fruits", "dairy", "treat"] as const;
const STRINGS: Record<string, Record<string, string>> = {
  ru: { add_food: "Добавить еду", categories: "Категории", ordinary: "Обычные", vegetarian: "Вегетарианские", pescatarian: "Пескетарианские", vegan: "Веганские", no_cook: "Без готовки", meal_types: "Приёмы пищи", collections: "Подборки", top_breakfast: "Топ завтраков", dinner_20: "Ужин за 20 минут", takeaway: "Удобно взять с собой", protein_bomb: "Белковая бомба", energy_day: "Энергия на весь день", street_food: "Стритфуд", members_picks: "Выбор участников", calories: "Калорийность", kcal: "ккал", cuisines: "Кухня разных стран", filters: "Фильтры", reset: "Сбросить", nutrients: "Нутриенты", show_results: "Показать рецепты", no_photo: "Рецепты", all: "Все" },
  en: { add_food: "Add food", categories: "Categories", ordinary: "Everyday", vegetarian: "Vegetarian", pescatarian: "Pescatarian", vegan: "Vegan", no_cook: "No cook", meal_types: "Meals", collections: "Collections", top_breakfast: "Top breakfasts", dinner_20: "Dinner in 20 minutes", takeaway: "Easy to take along", protein_bomb: "Protein boost", energy_day: "Energy all day", street_food: "Street food", members_picks: "Members’ picks", calories: "Calories", kcal: "kcal", cuisines: "World cuisines", filters: "Filters", reset: "Reset", nutrients: "Nutrients", show_results: "Show recipes", no_photo: "Recipes", all: "All" },
  az: { add_food: "Yemək əlavə et", categories: "Kateqoriyalar", ordinary: "Adi", vegetarian: "Vegetarian", pescatarian: "Peskatarian", vegan: "Vegan", no_cook: "Bişirmədən", meal_types: "Yemək vaxtı", collections: "Seçmələr", top_breakfast: "Ən yaxşı səhər yeməkləri", dinner_20: "20 dəqiqəyə şam yeməyi", takeaway: "Özünlə götür", protein_bomb: "Protein bombası", energy_day: "Bütün gün enerji", street_food: "Küçə yeməkləri", members_picks: "İştirakçıların seçimi", calories: "Kalorilik", kcal: "kkal", cuisines: "Dünya mətbəxləri", filters: "Filtrlər", reset: "Sıfırla", nutrients: "Qida dəyərləri", show_results: "Reseptləri göstər", no_photo: "Reseptlər", all: "Hamısı" },
};
const LABELS: Record<string, Record<string, string>> = {
  ru: { high_protein: "Белки", low_fat: "Мало жира", low_carb: "Мало углеводов", vegetables: "Овощи", fruits: "Фрукты", dairy: "Молочное", treat: "Для удовольствия", italian: "Итальянское", french: "Французское", spanish: "Испанское", georgian: "Грузинское", japanese: "Японское", greek: "Греческое", azerbaijani: "Азербайджанское", breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин", snack: "Перекус" },
  en: { high_protein: "Protein", low_fat: "Low fat", low_carb: "Low carb", vegetables: "Vegetables", fruits: "Fruit", dairy: "Dairy", treat: "Treats", italian: "Italian", french: "French", spanish: "Spanish", georgian: "Georgian", japanese: "Japanese", greek: "Greek", azerbaijani: "Azerbaijani", breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" },
  az: { high_protein: "Protein", low_fat: "Az yağlı", low_carb: "Az karbohidrat", vegetables: "Tərəvəz", fruits: "Meyvə", dairy: "Süd məhsulları", treat: "Ləzzətli", italian: "İtalyan", french: "Fransız", spanish: "İspan", georgian: "Gürcü", japanese: "Yapon", greek: "Yunan", azerbaijani: "Azərbaycan", breakfast: "Səhər yeməyi", lunch: "Nahar", dinner: "Şam yeməyi", snack: "Qəlyanaltı" },
};

export default function Recipes() {
  const { t, lang } = useI18n();
  const { date: selectedDate } = useLocalSearchParams<{ date?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const l = STRINGS[lang] ?? STRINGS.en;
  const names = LABELS[lang] ?? LABELS.en;
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [meal, setMeal] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [minKcal, setMinKcal] = useState(0);
  const [maxKcal, setMaxKcal] = useState(0);
  const [nutrients, setNutrients] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["recipes", q, category, meal, cuisine, minKcal, maxKcal, nutrients.join(",")],
    queryFn: () => api<any[]>(`/recipes?q=${encodeURIComponent(q)}&category=${category}&meal_type=${meal}&cuisine=${cuisine}&min_kcal=${minKcal}&max_kcal=${maxKcal}&nutrients=${nutrients.join(",")}`),
  });
  const fav = async (id: string) => { await api(`/recipes/${id}/favourite`, { method: "POST" }); queryClient.invalidateQueries({ queryKey: ["recipes"] }); };
  const addRecipe = async (r: any) => {
    const date = selectedDate || todayBaku();
    try {
      await addMeal({ name: r[`title_${lang}`], name_az: r.title_az, name_ru: r.title_ru, name_en: r.title_en, recipe_id: r.id, grams: 300, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, meal_type: defaultMealType(), source: "recipe", date });
      toast(t.added); router.push({ pathname: "/diary", params: { date } });
    } catch { toast(t.error); }
  };
  const reset = () => { setCategory(""); setMeal(""); setCuisine(""); setMinKcal(0); setMaxKcal(0); setNutrients([]); };
  const applyBand = (range: readonly [number, number]) => { setMinKcal(range[0]); setMaxKcal(range[1]); };
  const categoryName = (id: string) => l[id] ?? id;
  const activeCount = [category, meal, cuisine, minKcal || maxKcal ? "kcal" : "", ...nutrients].filter(Boolean).length;
  const filteredRecipes = list.data ?? [];

  return (
    <View style={s.root}>
      <Header title={t.recipe_library} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 118 + insets.bottom, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <Text style={[tx.h3, s.sectionTitle]}>{l.categories}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
          {CATEGORIES.map((c) => <Pressable key={c.id} testID={`recipe-category-${c.id}`} onPress={() => setCategory(category === c.id ? "" : c.id)} style={[s.category, category === c.id && s.selected]}>
            <ImageBackground source={{ uri: c.image }} imageStyle={{ borderRadius: 22 }} style={s.categoryImageWrap}>
              <View style={s.categoryShade}><Text style={s.categoryEmoji}>{c.icon}</Text><Text style={s.categoryLabel}>{categoryName(c.id)}</Text></View>
            </ImageBackground>
          </Pressable>)}
        </ScrollView>

        <Text style={[tx.h3, s.sectionTitle]}>{l.meal_types}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
          {MEALS.map((m, i) => <Pressable key={m} testID={`recipe-meal-${m}`} onPress={() => setMeal(meal === m ? "" : m)} style={[s.mealTile, meal === m && s.selected]}>
            <Text style={s.mealEmoji}>{MEAL_ICONS[i]}</Text><Text style={s.mealName}>{names[m]}</Text>
          </Pressable>)}
        </ScrollView>

        <Text style={[tx.h3, s.sectionTitle]}>{l.collections}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
          {COLLECTIONS.map((c) => <Pressable key={c.id} testID={`recipe-collection-${c.id}`} onPress={() => { if (c.meal) setMeal(c.meal); if (c.tag === "high_protein" || c.tag === "healthy") setNutrients([c.tag]); else if (c.tag === "street_food") setNutrients(["street_food"]); }}>
            <ImageBackground source={{ uri: c.image }} imageStyle={{ borderRadius: 28 }} style={s.collectionCard}>
              <View style={s.collectionShade}><Text style={s.collectionLabel}>{l[c.id]} <Text>›</Text></Text></View>
            </ImageBackground>
          </Pressable>)}
        </ScrollView>

        <Text style={[tx.h3, s.sectionTitle]}>{l.calories}</Text>
        <View style={s.grid}>
          {CALORIE_BANDS.map(([low, high]) => <Pressable key={`${low}-${high}`} testID={`recipe-kcal-${low}-${high}`} onPress={() => applyBand([low, high])} style={[s.calorieTile, minKcal === low && maxKcal === high && s.selected]}>
            <Text style={s.calorieValue}>{low}–{high || "700+"}</Text><Text style={s.calorieUnit}>{l.kcal}</Text>
          </Pressable>)}
        </View>

        <Text style={[tx.h3, s.sectionTitle]}>{l.cuisines}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
          {CUISINES.map(([key, flag]) => <Pressable key={key} testID={`recipe-cuisine-${key}`} onPress={() => setCuisine(cuisine === key ? "" : key)} style={[s.cuisineTile, cuisine === key && s.selected]}>
            <Text style={s.flag}>{flag}</Text><Text style={s.cuisineName}>{names[key]}</Text>
          </Pressable>)}
        </ScrollView>

        <View style={s.resultsHead}><Text style={tx.h3}>{t.recipe_library}</Text><Text style={tx.muted}>{filteredRecipes.length}</Text></View>
        {list.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : list.isError ? <Card style={{ alignItems: "center", gap: spacing.sm }}><Text style={tx.muted}>{list.error instanceof ApiError && list.error.status === 0 ? t.network : list.error.message}</Text><Btn title={t.retry} variant="secondary" onPress={() => { void list.refetch(); }} /></Card> : filteredRecipes.length === 0 ? <Card><Text style={tx.muted}>—</Text></Card> : filteredRecipes.map((r: any) => (
          <Card key={r.id} testID={`recipe-${r.id}`} style={{ gap: spacing.sm }}>
            {(recipeImages[r.id] || r.image_url) ? <Image source={recipeImages[r.id] ?? { uri: r.image_url }} style={s.recipeImage as ImageStyle} resizeMode="cover" /> : null}
            <Pressable onPress={() => setOpen(open === r.id ? null : r.id)} style={s.recipeTop}>
              <View style={{ flex: 1 }}><Text style={tx.h3}>{r[`title_${lang}`]}</Text><Text style={s.recipeMeta}>{r.prep_min} {t.minutes} · {Math.round(r.kcal)} {t.kcal} · ~{r.cost_azn} ₼</Text>
                <View style={s.macroRow}><Text style={s.macroP}>P {r.protein}g</Text><Text style={s.macroC}>C {r.carbs}g</Text><Text style={s.macroF}>F {r.fat}g</Text></View><Text style={[tx.muted, { color: colors.warning }]}>{t.estimated}</Text></View>
              <Pressable testID={`recipe-fav-${r.id}`} accessibilityRole="button" accessibilityLabel={t.favourites} hitSlop={10} onPress={() => fav(r.id)}><Ionicons name={r.favourite ? "heart" : "heart-outline"} size={22} color={colors.protein} /></Pressable>
            </Pressable>
            {open === r.id ? <><Text style={tx.h3}>{t.ingredients}</Text>{r.ingredients.map((i: any, idx: number) => <Text key={idx} style={tx.body}>• {i[`name_${lang}`]} — {localizePieceUnit(i.qty, lang)}</Text>)}<Text style={tx.h3}>{t.instructions}</Text><Text style={tx.body}>{r[`steps_${lang}`]}</Text><Btn testID={`recipe-add-${r.id}`} title={t.add_to_diary} icon="add" variant="secondary" onPress={() => addRecipe(r)} /></> : null}
          </Card>
        ))}
      </ScrollView>
      <View style={[s.searchDock, { bottom: insets.bottom + 4 }]}>
        <View style={{ flex: 1 }}><Field testID="recipe-search-input" placeholder={t.search_recipe} value={q} onChangeText={setQ} autoCorrect={false} /></View>
        <Pressable testID="recipe-open-filters" accessibilityRole="button" accessibilityLabel={l.filters} onPress={() => setShowFilters(true)} style={s.filterButton}>
          <Ionicons name="options-outline" size={24} color={colors.onSurface} />{activeCount ? <View style={s.filterBadge}><Text style={s.filterBadgeText}>{activeCount}</Text></View> : null}
        </Pressable>
      </View>

      <Modal visible={showFilters} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowFilters(false)}>
        <View style={s.filterSheet}>
          <View style={s.filterHeader}><Pressable onPress={() => setShowFilters(false)} style={s.closeButton}><Ionicons name="close" size={22} color={colors.onSurface} /></Pressable><Text style={tx.h3}>{l.filters}</Text><Pressable onPress={reset}><Text style={s.resetText}>{l.reset}</Text></Pressable></View>
          <ScrollView contentContainerStyle={s.filterContent}>
            <Btn testID="recipe-add-food" title={l.add_food} icon="add-circle-outline" variant="secondary" onPress={() => { setShowFilters(false); router.push({ pathname: "/add-food", params: { mode: "catalog", meal: meal || "breakfast", date: selectedDate || todayBaku() } }); }} />
            <Text style={tx.h3}>{l.categories}</Text><Wrap>{CATEGORIES.map((c) => <Chip key={c.id} testID={`filter-category-${c.id}`} label={`${c.icon} ${categoryName(c.id)}`} active={category === c.id} onPress={() => setCategory(category === c.id ? "" : c.id)} />)}</Wrap>
            <Text style={tx.h3}>{l.calories}</Text><View style={s.grid}>{CALORIE_BANDS.map(([low, high]) => <Pressable key={`filter-${low}`} onPress={() => applyBand([low, high])} style={[s.filterKcal, minKcal === low && maxKcal === high && s.selected]}><Text style={s.calorieValue}>{low}–{high || "700+"}</Text><Text style={s.calorieUnit}>{l.kcal}</Text></Pressable>)}</View>
            <Text style={tx.h3}>{l.meal_types}</Text><View style={s.grid}>{MEALS.map((m, i) => <Pressable key={m} onPress={() => setMeal(meal === m ? "" : m)} style={[s.filterMeal, meal === m && s.selected]}><Text>{MEAL_ICONS[i]}  {names[m]}</Text></Pressable>)}</View>
            <Text style={tx.h3}>{l.nutrients}</Text><Wrap>{NUTRIENTS.map((n) => <Chip key={n} testID={`filter-nutrient-${n}`} label={names[n]} active={nutrients.includes(n)} onPress={() => setNutrients(nutrients.includes(n) ? nutrients.filter((x) => x !== n) : [...nutrients, n])} />)}</Wrap>
            <Text style={tx.h3}>{l.cuisines}</Text><View style={s.grid}>{CUISINES.map(([key, flag]) => <Pressable key={key} onPress={() => setCuisine(cuisine === key ? "" : key)} style={[s.filterCuisine, cuisine === key && s.selected]}><Text>{flag}  {names[key]}</Text></Pressable>)}</View>
          </ScrollView>
          <View style={[s.applyWrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}><Btn testID="recipe-apply-filters" title={`${l.show_results} (${filteredRecipes.length})  →`} onPress={() => setShowFilters(false)} /></View>
        </View>
      </Modal>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface }, sectionTitle: { marginHorizontal: spacing.md, marginTop: spacing.sm }, recipeImage: { width: "100%", height: 190, borderRadius: 20, marginBottom: spacing.sm, backgroundColor: c.surfaceTertiary },
  horizontal: { gap: spacing.sm, paddingHorizontal: spacing.md }, category: { width: 145, height: 118, borderRadius: 24, overflow: "hidden", backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: "transparent" }, categoryImageWrap: { flex: 1 }, categoryImage: { borderRadius: 22 }, categoryShade: { flex: 1, justifyContent: "flex-end", padding: spacing.sm, backgroundColor: "rgba(0,0,0,.28)" }, categoryEmoji: { fontSize: 24 }, categoryLabel: { color: "#FFF", fontSize: 14, fontWeight: "800", textShadowColor: "#000", textShadowRadius: 4 }, selected: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  mealTile: { width: 102, height: 98, borderRadius: 22, alignItems: "center", justifyContent: "center", gap: spacing.xs, backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: "transparent" }, mealEmoji: { fontSize: 30 }, mealName: { color: c.onSurface, fontSize: 13, fontWeight: "700" },
  collectionCard: { width: 260, height: 172, borderRadius: 28, overflow: "hidden", justifyContent: "flex-end" }, collectionImage: { borderRadius: 28 }, collectionShade: { flex: 1, justifyContent: "flex-end", padding: spacing.md, backgroundColor: "rgba(0,0,0,.27)" }, collectionLabel: { color: "#FFF", fontSize: 18, fontWeight: "800", textShadowColor: "#000", textShadowRadius: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.md }, calorieTile: { width: "23%", minWidth: 72, flexGrow: 1, height: 82, borderRadius: 22, backgroundColor: c.surfaceSecondary, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" }, calorieValue: { color: c.onSurface, fontWeight: "800", fontSize: 14 }, calorieUnit: { color: c.muted, fontSize: 11, marginTop: 4 },
  cuisineTile: { width: 132, height: 104, borderRadius: 22, backgroundColor: c.surfaceSecondary, alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 2, borderColor: "transparent" }, flag: { fontSize: 30 }, cuisineName: { color: c.onSurface, fontSize: 13, fontWeight: "700" }, resultsHead: { marginHorizontal: spacing.md, marginTop: spacing.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, recipeTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md }, recipeMeta: { color: c.muted, fontSize: 12, marginTop: 4 }, macroRow: { flexDirection: "row", gap: spacing.sm, marginTop: 6 }, macroP: { color: c.onBrandTertiary, backgroundColor: c.brandTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "800" }, macroC: { color: c.onSurfaceSecondary, backgroundColor: c.surfaceTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" }, macroF: { color: c.onSurfaceSecondary, backgroundColor: c.surfaceTertiary, borderRadius: 10, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: "700" },
  searchDock: { position: "absolute", left: spacing.md, right: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.pill, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border }, filterButton: { width: 54, height: 54, borderRadius: 27, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" }, filterBadge: { position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: c.brandPrimary }, filterBadgeText: { color: c.onBrandPrimary, fontSize: 10, fontWeight: "900" },
  filterSheet: { flex: 1, backgroundColor: c.surface }, filterHeader: { minHeight: 64, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, closeButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surfaceSecondary, alignItems: "center", justifyContent: "center" }, resetText: { color: c.muted, fontSize: 14, fontWeight: "700" }, filterContent: { padding: spacing.md, paddingBottom: spacing.lg, gap: spacing.md }, filterKcal: { width: "23%", minWidth: 72, flexGrow: 1, height: 64, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: "transparent" }, filterMeal: { width: "48%", flexGrow: 1, padding: spacing.md, borderRadius: 18, backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: "transparent" }, filterCuisine: { width: "48%", flexGrow: 1, padding: spacing.md, borderRadius: 18, backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: "transparent" }, applyWrap: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: c.border },
}));
