import { useLocalSearchParams, router } from "expo-router";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { api, todayBaku } from "@/src/api";
import { addMeal, refreshDiary } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Field, Header, Ionicons, toast, useText } from "@/src/ui";

export default function AiFood() {
  const { date: paramDate } = useLocalSearchParams<{ date?: string }>();
  const date = paramDate || todayBaku();
  const { lang } = useI18n(); const { colors } = useTheme(); const tx = useText(); const s = useS();
  const [name, setName] = useState(""); const [ingredients, setIngredients] = useState(""); const [grams, setGrams] = useState("350"); const [listening, setListening] = useState(false);
  const [mealType, setMealType] = useState("lunch"); const [result, setResult] = useState<any>(null); const [busy, setBusy] = useState(false); const [saving, setSaving] = useState(false);
  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("end", () => setListening(false));
  useSpeechRecognitionEvent("result", (event) => {
    const transcript = event.results?.[0]?.transcript?.trim();
    if (transcript) setName((current) => current ? `${current} ${transcript}` : transcript);
  });
  useSpeechRecognitionEvent("error", () => { setListening(false); toast(lang === "ru" ? "Не удалось распознать речь" : "Could not recognize speech"); });
  const title = lang === "ru" ? "ИИ-питание" : lang === "az" ? "AI qidalanma" : "AI food entry";
  const estimate = async () => { if (!name.trim() || !(+grams > 0)) return toast(lang === "ru" ? "Укажи блюдо и вес" : "Add a meal name and portion"); setBusy(true); try { setResult(await api<any>("/ai/estimate-meal", { body: { name: name.trim(), ingredients: ingredients.trim(), grams: +grams } })); } catch { toast(lang === "ru" ? "ИИ сейчас недоступен" : "AI is temporarily unavailable"); } finally { setBusy(false); } };
  const save = async () => { if (!result || saving) return; setSaving(true); try { await addMeal({ name: result.name_en || name, name_az: result.name_az, name_ru: result.name_ru, name_en: result.name_en, grams: +grams, kcal: result.kcal, protein: result.protein, carbs: result.carbs, fat: result.fat, fibre: result.fibre, meal_type: mealType, source: "ai", date }); refreshDiary(); toast(lang === "ru" ? "Добавлено" : "Saved"); router.back(); } catch { toast(lang === "ru" ? "Не удалось сохранить" : "Could not save"); } finally { setSaving(false); } };
  const startVoice = async () => {
    if (listening) { ExpoSpeechRecognitionModule.stop(); return; }
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return toast(lang === "ru" ? "Разрешите микрофон и распознавание речи" : "Allow microphone and speech recognition");
      ExpoSpeechRecognitionModule.start({ lang: lang === "ru" ? "ru-RU" : lang === "az" ? "az-AZ" : "en-US", interimResults: false, continuous: false });
    } catch { toast(lang === "ru" ? "Голосовой ввод доступен в development build" : "Voice input is available in a development build"); }
  };
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"><Header title={title} onBack={() => router.back()} /><Card style={s.hero}><View style={s.heroIcon}><Ionicons name="sparkles" size={28} color={colors.onBrandPrimary} /></View><Text style={tx.h2}>{lang === "ru" ? "Опиши, что ты съел" : "Describe what you ate"}</Text><Text style={tx.muted}>{lang === "ru" ? "ИИ оценит калории, белки, жиры и углеводы для этой порции." : "AI estimates calories and macros for this portion."}</Text></Card><View style={s.voiceRow}><View style={{ flex: 1 }}><Field label={lang === "ru" ? "Блюдо" : "Meal"} placeholder={lang === "ru" ? "Например: овсянка с ягодами" : "e.g. oatmeal with berries"} value={name} onChangeText={setName} /></View><Pressable testID="ai-food-voice" accessibilityRole="button" onPress={startVoice} style={[s.voiceButton, listening && { backgroundColor: colors.error }]}><Ionicons name={listening ? "radio" : "mic"} size={22} color={colors.onBrandPrimary} /></Pressable></View><Field label={lang === "ru" ? "Ингредиенты и детали" : "Ingredients and details"} placeholder={lang === "ru" ? "Молоко, банан, мёд..." : "Milk, banana, honey..."} value={ingredients} onChangeText={setIngredients} multiline /><Field label={lang === "ru" ? "Порция, г" : "Portion, g"} keyboardType="number-pad" value={grams} onChangeText={setGrams} /><View style={s.meals}>{["breakfast", "lunch", "dinner", "snack"].map((type) => <Pressable key={type} onPress={() => setMealType(type)} style={[s.meal, mealType === type && { backgroundColor: colors.brandPrimary }]}><Text style={[tx.body, mealType === type && { color: colors.onBrandPrimary, fontWeight: "800" }]}>{type}</Text></Pressable>)}</View><Btn title={lang === "ru" ? "Рассчитать" : "Estimate nutrition"} icon="sparkles" loading={busy} onPress={estimate} />{result ? <Card style={s.result}><Text style={tx.h2}>{Math.round(result.kcal)} kcal</Text><Text style={tx.body}>{result.name_en || name}</Text><View style={s.stats}><Text style={tx.body}>P {Math.round(result.protein)} g</Text><Text style={tx.body}>C {Math.round(result.carbs)} g</Text><Text style={tx.body}>F {Math.round(result.fat)} g</Text><Text style={tx.body}>Fibre {Math.round(result.fibre || 0)} g</Text></View><Text style={tx.muted}>{result.note}</Text><Btn title={lang === "ru" ? "Добавить в дневник" : "Add to diary"} loading={saving} onPress={save} /></Card> : null}<Pressable onPress={() => router.push("/scanner")} style={s.camera}><Ionicons name="camera-outline" size={20} color={colors.brandPrimary} /><Text style={tx.body}>{lang === "ru" ? "Или сканируй еду камерой" : "Or scan food with camera"}</Text></Pressable></ScrollView></KeyboardAvoidingView>;
}
const useS = makeStyles((c) => ({ root: { flex: 1, backgroundColor: c.surface }, content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }, hero: { gap: spacing.sm, borderColor: c.brandPrimary }, heroIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" }, voiceRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }, voiceButton: { width: 52, height: 52, borderRadius: 18, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center", marginBottom: 1 }, meals: { flexDirection: "row", gap: spacing.xs }, meal: { flex: 1, alignItems: "center", paddingVertical: spacing.sm, borderRadius: 14, backgroundColor: c.surfaceTertiary }, result: { gap: spacing.sm, borderColor: c.success }, stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md }, camera: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm, padding: spacing.md } }));
