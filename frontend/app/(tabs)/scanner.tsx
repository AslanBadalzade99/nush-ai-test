import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, ApiError } from "@/src/api";
import { addMeal, boostActive, defaultMealType, useSub } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { useSubscription } from "@/src/revenuecat";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";

const NUM = ["calories_kcal", "protein_g", "carbohydrates_g", "fat_g", "fibre_g", "sugar_g"] as const;

export default function Scanner() {
  const { t, lang } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const sub = useSub();
  const { isSubscribed } = useSubscription();
  const scanLimit = sub.data ? sub.data.config[isSubscribed || boostActive(sub.data) ? "premium_daily_scans" : "free_daily_scans"] : 0;
  const scansLeft = Math.max(0, scanLimit - (sub.data?.scans_used_today ?? 0));
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [grams, setGrams] = useState("");
  const [mealType, setMealType] = useState(defaultMealType());
  const [denied, setDenied] = useState(false);
  const [hint, setHint] = useState("");
  const [lastB64, setLastB64] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  const analyse = async (b64: string, h = hint) => {
    setBusy(true); setRes(null);
    try {
      const r = await api("/ai/scan", { body: { image_base64: b64, hint: h } });
      setRes({ ...r, food_name: r.food_name || r[`food_name_${lang}`] });
      setGrams(String(Math.round(r.estimated_weight_g)));
      sub.refetch();
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) { toast(t.limit_reached); router.push("/paywall"); }
      else toast(e instanceof ApiError && e.status === 0 ? t.network : t.error);
    } finally { setBusy(false); }
  };

  const pick = async (camera: boolean) => {
    if (sub.data && scansLeft <= 0) { toast(t.limit_reached); if (!isSubscribed) router.push("/paywall"); return; }
    if (camera) {
      const p = await ImagePicker.getCameraPermissionsAsync();
      if (!p.granted) {
        if (!p.canAskAgain) return setDenied(true);
        const r = await ImagePicker.requestCameraPermissionsAsync();
        if (!r.granted) return setDenied(true);
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8 };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled) return;
    const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 1024 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    setUri(m.uri); setLastB64(m.base64!);
    analyse(m.base64!);
  };

  const ratio = res ? (+grams || 0) / (res.estimated_weight_g || 1) : 1;
  const scaled = (k: string) => Math.round((res?.[k] ?? 0) * ratio * 10) / 10;
  const setNum = (k: string, v: string) => setRes({ ...res, [k]: (+v || 0) / ratio });

  const save = async () => {
    try {
      await addMeal({ name: res[`food_name_${lang}`] || res.food_name, name_az: res.food_name_az || res.food_name, name_ru: res.food_name_ru || res.food_name, name_en: res.food_name_en || res.food_name, grams: +grams || res.estimated_weight_g, kcal: scaled("calories_kcal"), protein: scaled("protein_g"), carbs: scaled("carbohydrates_g"), fat: scaled("fat_g"), fibre: scaled("fibre_g"), sugar: scaled("sugar_g"), meal_type: mealType, source: "ai_scan" });
      toast(t.added); setRes(null); setUri(null);
    } catch { toast(t.error); }
  };
  const reportProduct = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.72 });
      if (picked.canceled) return;
      const image = await ImageManipulator.manipulateAsync(
        picked.assets[0].uri,
        [{ resize: { width: 1200 } }],
        { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      await api("/feedback", { body: {
        message: `Food product report: ${res.food_name || "unknown product"}. Please check the nutrition data and package photo.`,
        food_id: res.food_id || res.barcode || undefined,
        photo_base64: image.base64,
      }});
      toast(t.feedback_sent);
    } catch { toast(t.error); }
    finally { setReporting(false); }
  };


  return (
    <View style={s.root}>
      <Header title={t.scan_title} right={sub.data ? <Text testID="scans-left" style={tx.muted}>{t.scans_left}: {scansLeft}</Text> : null} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: (usesNativeTabs ? insets.bottom : 0) + spacing.lg }}>
        {!res && !busy && (
          <Card style={s.hero}>
            <View style={s.heroIcon}><Ionicons name="scan" size={44} color={colors.onBrandSecondary} /></View>
            <Text style={[tx.h2, { color: colors.onBrandPrimary, textAlign: "center" }]}>{t.scan_title}</Text>
            <Text style={[tx.body, { color: colors.onBrandPrimary, textAlign: "center", opacity: 0.85 }]}>{t.scan_sub}</Text>
          </Card>
        )}
        {denied && (
          <Card testID="camera-denied" style={{ gap: spacing.sm }}>
            <Text style={tx.body}>{t.camera_need}</Text>
            <Btn testID="open-settings-button" title={t.open_settings} variant="ghost" onPress={() => Linking.openSettings()} />
          </Card>
        )}
        {uri ? <Image source={{ uri }} style={s.photo as any} contentFit="cover" /> : null}
        {busy && <Card style={s.center}><ActivityIndicator color={colors.brandPrimary} /><Text testID="scan-analyzing" style={tx.body}>{t.analyzing}</Text></Card>}
        {!busy && !res && (
          <View style={{ gap: spacing.sm }}>
            <Btn testID="scan-camera-button" title={t.take_photo} icon="camera" onPress={() => pick(true)} />
            <Btn testID="scan-gallery-button" title={t.from_gallery} icon="images" variant="secondary" onPress={() => pick(false)} />
            <Btn testID="scan-barcode-button" title={t.barcode} icon="barcode" variant="ghost" onPress={() => router.push("/barcode")} />
          </View>
        )}
        {res && (
          <Card testID="scan-result" style={{ gap: spacing.md }}>
            {!res.is_food ? <Text style={tx.body}>{res.estimation_notes}</Text> : null}
            <View style={s.between}>
              <Text style={tx.muted}>{t.confidence}: {Math.round(res.confidence_score * 100)}%</Text>
              <Text style={[tx.muted, { color: res.needs_clarification ? colors.warning : colors.success }]}>{res.needs_clarification ? t.low_conf : t.estimated}</Text>
            </View>
            {res.needs_clarification && res.clarification_question ? (
              <View style={{ gap: spacing.sm }}>
                <Text testID="scan-clarification" style={[tx.body, { color: colors.warning }]}>{res.clarification_question}</Text>
                <Field testID="scan-hint-input" value={hint} onChangeText={setHint} placeholder="..." />
                <Btn testID="scan-reanalyse" title={t.retry} variant="ghost" onPress={() => lastB64 && analyse(lastB64, hint)} />
              </View>
            ) : null}
            <Field testID="scan-food-name" label={t.food_name} value={res.food_name} onChangeText={(v) => setRes({ ...res, food_name: v })} />
            <Field testID="scan-grams" label={t.portion} keyboardType="decimal-pad" value={grams} onChangeText={setGrams} />
            <View style={s.grid}>
              {NUM.map((k) => (
                <View key={k} style={{ width: "31%", flexGrow: 1 }}>
                  <Field testID={`scan-${k}`} label={{ calories_kcal: t.calories, protein_g: t.protein, carbohydrates_g: t.carbs, fat_g: t.fat, fibre_g: t.fibre, sugar_g: t.sugar }[k]} keyboardType="decimal-pad" value={String(scaled(k))} onChangeText={(v) => setNum(k, v)} />
                </View>
              ))}
            </View>
            <Text style={tx.h3}>{t.ingredients}</Text>
            {res.ingredients.map((i: any, idx: number) => (
              <View key={idx} style={s.between}>
                <Text style={[tx.body, { flex: 1 }]}>{i.name} · {Math.round(i.grams)} g · {Math.round(i.kcal)} {t.kcal}</Text>
                <Ionicons name="close-circle" size={20} color={colors.muted} onPress={() => setRes({ ...res, ingredients: res.ingredients.filter((_: any, j: number) => j !== idx), calories_kcal: Math.max(0, res.calories_kcal - i.kcal) })} />
              </View>
            ))}
            {res.cooking_method ? <Text style={tx.muted}>{t.cooking}: {res.cooking_method}</Text> : null}
            {res.allergens?.length ? <Text style={tx.muted}>{t.allergies}: {res.allergens.join(", ")}</Text> : null}
            <Text style={tx.muted}>{res.estimation_notes}</Text>
            <Text style={[tx.muted, { fontStyle: "italic" }]}>{t.ai_disclaimer}</Text>
            <Wrap>{(["breakfast", "lunch", "dinner", "snack"] as const).map((m) => <Chip key={m} testID={`scan-meal-${m}`} label={t[m]} active={mealType === m} onPress={() => setMealType(m)} />)}</Wrap>
            <Btn testID="scan-save-button" title={t.confirm_save} onPress={save} />
            <Btn testID="scan-report-product" title={t.submit_product} icon="flag-outline" variant="ghost" loading={reporting} disabled={reporting} onPress={() => { void reportProduct(); }} />
            <Btn testID="scan-cancel-button" title={t.cancel} variant="ghost" onPress={() => { setRes(null); setUri(null); }} />
          </Card>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  hero: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary, alignItems: "center", gap: spacing.sm, padding: spacing.lg },
  heroIcon: { width: 84, height: 84, borderRadius: 28, backgroundColor: c.brandSecondary, alignItems: "center", justifyContent: "center" },
  photo: { width: "100%", height: 240, borderRadius: radius.lg },
  center: { alignItems: "center", gap: spacing.sm },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
}));
