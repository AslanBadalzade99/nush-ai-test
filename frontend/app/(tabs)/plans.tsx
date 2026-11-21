import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, ApiError } from "@/src/api";
import { addMeal } from "@/src/data";
import { localizePieceUnit, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { queryClient } from "@/src/query-client";
import { useSubscription } from "@/src/revenuecat";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";

export default function Plans() {
  const { t, lang } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const { isSubscribed } = useSubscription();
  const plan = useQuery({ queryKey: ["plan"], queryFn: () => api("/meal-plans/latest") });
  const [days, setDays] = useState(1);
  const [ptype, setPtype] = useState("balanced");
  const [budget, setBudget] = useState("moderate");
  const [avail, setAvail] = useState("");
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [dayIdx, setDayIdx] = useState(0);

  const handleErr = (e: any) => {
    if (e instanceof ApiError && e.status === 402) { toast(t.premium_required); router.push("/paywall"); }
    else toast(t.error);
  };
  const generate = async () => {
    if (days > 1 && !isSubscribed) { toast(t.premium_required); return router.push("/paywall"); }
    setBusy(true);
    try {
      const p = await api("/meal-plans", { body: { plan_type: ptype, days, budget, available: avail } });
      queryClient.setQueryData(["plan"], p); setDayIdx(0);
    } catch (e) { handleErr(e); } finally { setBusy(false); }
  };
  const replace = async (di: number, mi: number) => {
    setReplacing(`${di}-${mi}`);
    try { queryClient.setQueryData(["plan"], await api(`/meal-plans/${plan.data.id}/replace`, { body: { day_index: di, meal_index: mi } })); }
    catch (e) { handleErr(e); } finally { setReplacing(null); }
  };
  const shopping = async () => {
    if (!isSubscribed) { toast(t.premium_required); return router.push("/paywall"); }
    try { await api(`/shopping-lists/from-plan/${plan.data.id}`, { method: "POST" }); router.push("/shopping"); } catch (e) { handleErr(e); }
  };

  const day = plan.data?.plan?.[dayIdx];
  return (
    <View style={s.root}>
      <Header title={t.plans_title} right={<View style={s.row}><Pressable testID="plans-recipes-link" onPress={() => router.push("/recipes")} hitSlop={8}><Ionicons name="book-outline" size={26} color={colors.onSurface} /></Pressable><Pressable testID="plans-shopping-link" onPress={() => router.push("/shopping")} hitSlop={8}><Ionicons name="cart-outline" size={26} color={colors.onSurface} /></Pressable></View>} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: (usesNativeTabs ? insets.bottom : 0) + spacing.lg }}>
        <Card style={{ gap: spacing.sm }}>
          <Wrap>
            <Chip testID="plan-days-1" label={t.daily} active={days === 1} onPress={() => setDays(1)} />
            <Chip testID="plan-days-7" label={`${t.weekly_plan} ★`} active={days === 7} onPress={() => setDays(7)} />
          </Wrap>
          <Text style={tx.h3}>{t.plan_type}</Text>
          <Wrap>{["balanced", "weight_loss", "muscle", "high_protein", "budget"].map((p) => <Chip key={p} testID={`plan-type-${p}`} label={(t as any)[`pt_${p}`]} active={ptype === p} onPress={() => setPtype(p)} />)}</Wrap>
          <Text style={tx.h3}>{t.budget}</Text>
          <Wrap>{["low", "moderate", "high"].map((b) => <Chip key={b} testID={`plan-budget-${b}`} label={(t as any)[`b_${b}`]} active={budget === b} onPress={() => setBudget(b)} />)}</Wrap>
          <Field testID="plan-available-input" placeholder={t.available} value={avail} onChangeText={setAvail} />
          <Btn testID="plan-generate-button" title={busy ? t.generating : t.generate} icon="sparkles" loading={busy} onPress={generate} />
        </Card>
        {plan.isLoading && <ActivityIndicator color={colors.brandPrimary} />}
        {plan.data && (
          <>
            {plan.data.plan.length > 1 && (
              <Wrap>{plan.data.plan.map((d: any, i: number) => <Chip key={i} testID={`plan-day-${i}`} label={`${t.day} ${d.day}`} active={dayIdx === i} onPress={() => setDayIdx(i)} />)}</Wrap>
            )}
            <Text style={tx.muted}>{Math.round(day?.meals.reduce((a: number, m: any) => a + m.kcal, 0))} {t.kcal} · {day?.meals.reduce((a: number, m: any) => a + (m.cost_azn || 0), 0).toFixed(2)} ₼</Text>
            {day?.meals.map((m: any, mi: number) => {
              const key = `${dayIdx}-${mi}`;
              return (
                <Card key={key} testID={`plan-meal-${mi}`} style={{ gap: spacing.sm }}>
                  <Pressable onPress={() => setOpen(open === key ? null : key)}>
                    <Text style={[tx.muted, { color: colors.brandPrimary, fontWeight: "700" }]}>{(t as any)[m.meal_type] ?? m.meal_type} · {m.prep_min} {t.minutes}</Text>
                    <Text style={tx.h3}>{m.title}</Text>
                    <Text style={tx.muted}>{Math.round(m.kcal)} {t.kcal} · P{Math.round(m.protein)} C{Math.round(m.carbs)} F{Math.round(m.fat)}{m.cost_azn ? ` · ~${m.cost_azn} ₼` : ""}</Text>
                  </Pressable>
                  {open === key && (
                    <>
                      <Text style={tx.h3}>{t.ingredients}</Text>
                      {m.ingredients.map((i: any, ii: number) => <Text key={ii} style={tx.body}>• {i.name} — {localizePieceUnit(i.qty, lang)}</Text>)}
                      <Text style={tx.h3}>{t.instructions}</Text>
                      <Text style={tx.body}>{m.instructions}</Text>
                    </>
                  )}
                  <View style={s.row}>
                    <Btn testID={`plan-replace-${mi}`} style={{ flex: 1 }} title={t.replace} icon="refresh" variant="ghost" loading={replacing === key} onPress={() => replace(dayIdx, mi)} />
                    <Btn testID={`plan-add-diary-${mi}`} style={{ flex: 1 }} title={t.add} icon="add" variant="secondary"
                      onPress={() => addMeal({ name: m.title, grams: 300, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, meal_type: m.meal_type, source: "meal_plan" }).then(() => toast(t.added)).catch(() => toast(t.error))} />
                  </View>
                </Card>
              );
            })}
            <Btn testID="plan-shopping-button" title={`${t.shopping_list} ★`} icon="cart" onPress={shopping} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  row: { flexDirection: "row", gap: spacing.md, alignItems: "center" },
}));
