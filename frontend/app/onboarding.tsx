import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Lang, useI18n } from "@/src/i18n";
import { makeStyles, spacing } from "@/src/theme";
import { Bar, Btn, Card, Chip, Field, Header, toast, useText, Wrap } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function Onboarding({ edit }: { edit?: boolean }) {
  const { t } = useI18n();
  const { user, setUser, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const { colors } = useTheme();
  const p0 = user?.profile ?? {};
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<any>({
    name: p0.name ?? user?.name ?? "", age: String(p0.age ?? ""), gender: p0.gender ?? "female", height_cm: String(p0.height_cm ?? ""),
    weight_kg: String(p0.weight_kg ?? ""), target_weight_kg: String(p0.target_weight_kg ?? ""), country: "AZ", language: p0.language ?? user?.language ?? "az",
    activity: p0.activity ?? "light", goal: p0.goal ?? "lose", pace: p0.pace ?? "moderate", diet: p0.diet ?? "none",
    allergies: p0.allergies ?? [], cuisines: p0.cuisines ?? ["azerbaijani"], workouts_per_week: String(p0.workouts_per_week ?? "2"),
  });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const toggle = (k: string, v: string) => set(k, f[k].includes(v) ? f[k].filter((x: string) => x !== v) : [...f[k], v]);
  const [result, setResult] = useState<any>(null);

  const valid0 = !!f.name.trim() && Number.isFinite(+f.age) && +f.age >= 13 && +f.age <= 100
    && Number.isFinite(+f.height_cm) && +f.height_cm >= 100 && +f.height_cm <= 250
    && Number.isFinite(+f.weight_kg) && +f.weight_kg >= 30 && +f.weight_kg <= 300
    && (!f.target_weight_kg || (Number.isFinite(+f.target_weight_kg) && +f.target_weight_kg >= 30 && +f.target_weight_kg <= 300));
  const submit = async () => {
    setBusy(true);
    try {
      const u = await api("/profile", { method: "PUT", body: { ...f, age: +f.age, height_cm: +f.height_cm, weight_kg: +f.weight_kg, target_weight_kg: +f.target_weight_kg || +f.weight_kg, workouts_per_week: +f.workouts_per_week || 0 } });
      setResult(u);
      setStep(3);
    } catch {
      toast(t.error);
    } finally {
      setBusy(false);
    }
  };

  const options = (k: string, vals: string[], prefix: string) => (
    <Wrap>{vals.map((v) => <Chip key={v} testID={`${k}-${v}`} label={(t as any)[`${prefix}${v}`] ?? v} active={f[k] === v} onPress={() => set(k, v)} />)}</Wrap>
  );
  const multi = (k: string, vals: string[], prefix: string) => (
    <Wrap>{vals.map((v) => <Chip key={v} testID={`${k}-${v}`} label={(t as any)[`${prefix}${v}`]} active={f[k].includes(v)} onPress={() => toggle(k, v)} />)}</Wrap>
  );

  const tg = result?.targets;
  return (
    <View style={s.root}>
      <Header title={edit ? t.edit_profile : step === 3 ? t.your_plan : "Nush AI"} onBack={edit ? () => router.back() : step > 0 ? () => setStep(step - 1) : () => { void logout(); }} />
      <View style={{ paddingHorizontal: spacing.md }}><Bar progress={(step + 1) / 4} color={colors.brandPrimary} /></View>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        {step === 0 && (
          <>
            <Field testID="ob-name" label={t.name} value={f.name} onChangeText={(v) => set("name", v)} />
            <View style={s.row}>
              <View style={{ flex: 1 }}><Field testID="ob-age" label={t.age} keyboardType="number-pad" value={f.age} onChangeText={(v) => set("age", v)} /></View>
              <View style={{ flex: 1 }}><Field testID="ob-height" label={t.height} keyboardType="decimal-pad" value={f.height_cm} onChangeText={(v) => set("height_cm", v)} />{f.height_cm && (+f.height_cm < 100 || +f.height_cm > 250) ? <Text style={tx.muted}>{t.height_range_hint}</Text> : null}</View>
            </View>
            <View style={s.row}>
              <View style={{ flex: 1 }}><Field testID="ob-weight" label={t.weight} keyboardType="decimal-pad" value={f.weight_kg} onChangeText={(v) => set("weight_kg", v)} /></View>
              <View style={{ flex: 1 }}><Field testID="ob-target" label={t.target_weight_optional} keyboardType="decimal-pad" value={f.target_weight_kg} onChangeText={(v) => set("target_weight_kg", v)} /></View>
            </View>
            <Text style={tx.h3}>{t.gender}</Text>
            {options("gender", ["female", "male"], "")}
            <Text style={tx.h3}>{t.country}</Text>
            <Wrap><Chip testID="ob-country-az" label="Azərbaycan" active onPress={() => {}} /></Wrap>
            <Text style={tx.h3}>{t.language}</Text>
            <Wrap>{(["az", "ru", "en", "es", "fr", "de", "it", "tr", "ar", "pl"] as Lang[]).map((l) => <Chip key={l} testID={`ob-lang-${l}`} label={{ az: "Azərbaycanca", ru: "Русский", en: "English", es: "Español", fr: "Français", de: "Deutsch", it: "Italiano", tr: "Türkçe", ar: "العربية", pl: "Polski" }[l] || l} active={f.language === l} onPress={() => { set("language", l); if (user) setUser({ ...user, language: l }); }} />)}</Wrap>
            <Text style={tx.muted}>{t.profile_step_hint}</Text>
            <Btn testID="ob-next-0" title={t.next} disabled={!valid0} onPress={() => setStep(1)} />
          </>
        )}
        {step === 1 && (
          <>
            <Text style={tx.h3}>{t.activity}</Text>
            {options("activity", ["sedentary", "light", "moderate", "very", "extreme"], "act_")}
            <Field testID="ob-workouts" label={t.workouts} keyboardType="number-pad" value={f.workouts_per_week} onChangeText={(v) => set("workouts_per_week", v)} />
            <Text style={tx.h3}>{t.goal}</Text>
            {options("goal", ["lose", "maintain", "muscle", "health"], "goal_")}
            {f.goal === "lose" && (<><Text style={tx.h3}>{t.pace}</Text>{options("pace", ["slow", "moderate", "fast"], "pace_")}</>)}
            <Btn testID="ob-next-1" title={t.next} onPress={() => setStep(2)} />
          </>
        )}
        {step === 2 && (
          <>
            <Text style={tx.h3}>{t.diet}</Text>
            {options("diet", ["none", "vegetarian", "vegan", "high_protein", "low_carb", "other"], "diet_")}
            <Text style={tx.h3}>{t.allergies}</Text>
            {multi("allergies", ["nuts", "dairy", "eggs", "gluten", "fish", "other"], "al_")}
            <Text style={tx.h3}>{t.cuisines}</Text>
            {multi("cuisines", ["azerbaijani", "european", "mediterranean", "international"], "cu_")}
            <Btn testID="ob-submit" title={edit ? t.save : t.next} loading={busy} onPress={submit} />
          </>
        )}
        {step === 3 && tg && (
          <>
            <Card style={{ backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary }}>
              <Text style={[tx.muted, { color: colors.onBrandPrimary }]}>{t.calories}</Text>
              <Text testID="ob-result-calories" style={[tx.big, { color: colors.onBrandPrimary }]}>{tg.calories} {t.kcal}</Text>
            </Card>
            <View style={s.grid}>
              {[[t.protein, `${tg.protein_g} g`], [t.carbs, `${tg.carbs_g} g`], [t.fat, `${tg.fat_g} g`], [t.water, `${(tg.water_ml / 1000).toFixed(1)} L`],
                [t.bmi, tg.bmi], ["BMR", tg.bmr], ["TDEE", tg.tdee]].map(([k, v]) => (
                <Card key={String(k)} style={s.cell}><Text style={tx.muted}>{k}</Text><Text style={tx.h2}>{v}</Text></Card>
              ))}
            </View>
            <Text style={tx.muted}>{t.estimate_note}</Text>
            <Btn testID="ob-finish" title={edit ? t.save : t.go_dashboard} onPress={() => { setUser(result); if (edit) router.back(); }} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  row: { flexDirection: "row", gap: spacing.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  cell: { width: "31%", flexGrow: 1, padding: 12 },
}));

