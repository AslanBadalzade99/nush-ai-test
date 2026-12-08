import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, todayBaku } from "@/src/api";
import { newClientId, optimisticWater, refreshDiary, useDiary } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";
import { Ring } from "@/src/ui";
import { NushMascot } from "@/src/mascot";

const shift = (d: string, n: number) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default function Diary() {
  const { t, lang } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(params.date || todayBaku());
  useEffect(() => { if (params.date) setDate(params.date); }, [params.date]);
  const { data } = useDiary(date, lang);
  const [expandedMeal, setExpandedMeal] = useState<string | null>(null);
  useEffect(() => { setExpandedMeal(null); }, [date]);
  const report = useQuery({ queryKey: ["weekly-report"], queryFn: () => api<any>("/weekly-report") });
  const [water, setWater] = useState("");
  const [act, setAct] = useState("walking");
  const [mins, setMins] = useState("");
  const [steps, setSteps] = useState("");
  const [distance, setDistance] = useState("");
  const [showActivity, setShowActivity] = useState(false);
  const [showActivities, setShowActivities] = useState(false);
  const [savingActivity, setSavingActivity] = useState(false);
  const savingActivityLock = useRef(false);
  const activityRequestId = useRef<string | null>(null);
  const activities = data?.activities ?? [];
  const activityTotals = activities.reduce((total: { kcal: number; steps: number; minutes: number }, item: any) => ({
    kcal: total.kcal + (item.kcal_estimate || 0), steps: total.steps + (item.steps || 0), minutes: total.minutes + (item.minutes || 0),
  }), { kcal: 0, steps: 0, minutes: 0 });
  const dateLabel = new Date(`${date}T12:00:00Z`).toLocaleDateString(lang, { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

  const del = async (id: string) => { await api(`/meals/${id}`, { method: "DELETE" }); refreshDiary(); };
  const addWater = async () => {
    if (!+water) return;
    const ml = +water;
    optimisticWater(date, ml);
    try { await api("/water", { body: { ml, date } }); setWater(""); toast(t.saved); }
    catch { optimisticWater(date, -ml); toast(t.network); }
  };
  const addAct = async () => {
    if (savingActivityLock.current) return;
    if (!(+mins > 0) && !(["walking", "running"].includes(act) && +steps > 0)) return toast(t.activity_empty);
    if (!activityRequestId.current) activityRequestId.current = newClientId();
    savingActivityLock.current = true;
    setSavingActivity(true);
    try {
      await api("/activity", { body: { type: act, minutes: +mins || 0, steps: ["walking", "running"].includes(act) ? +steps || 0 : 0,
        distance_km: ["cycling", "swimming"].includes(act) ? +distance || null : null, date, client_id: activityRequestId.current } });
      activityRequestId.current = null;
      setMins(""); setSteps(""); setDistance(""); setShowActivity(false); setShowActivities(false); refreshDiary(); toast(t.saved);
    } catch { toast(t.error); }
    finally { savingActivityLock.current = false; setSavingActivity(false); }
  };

  return (
    <View style={s.root}>
      <Header title={t.tab_diary} right={
        <View style={s.inline}>
          <Pressable testID="diary-prev-day" onPress={() => setDate(shift(date, -1))} style={s.nav}><Ionicons name="chevron-back" size={22} color={colors.onSurface} /></Pressable>
          <Text testID="diary-date" style={tx.h3}>{date === todayBaku() ? t.today : date.slice(5)}</Text>
          <Pressable testID="diary-next-day" disabled={date >= todayBaku()} onPress={() => setDate(shift(date, 1))} style={s.nav}><Ionicons name="chevron-forward" size={22} color={colors.onSurface} /></Pressable>
        </View>} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: (usesNativeTabs ? insets.bottom : 0) + spacing.lg }}>
        <Card testID="diary-add-activity-top" style={s.topActivityCard}>
          <View style={{ flex: 1, gap: 4 }}><Text style={tx.h3}>{t.activity_today}</Text><Text style={tx.muted}>{dateLabel}</Text></View>
          <Btn testID="diary-add-activity-top-button" title={t.log_activity} icon="add" onPress={() => setShowActivity(true)} disabled={savingActivity} />
        </Card>
        <Card testID="diary-weekly-report" style={{ gap: spacing.md }}>
          <View style={s.weeklyHeading}><Text style={tx.h3}>{lang === "ru" ? "Кольца прогресса" : lang === "az" ? "İrəliləyiş halqaları" : "Progress rings"}</Text><Text style={tx.muted}>{report.data ? `${report.data.start.slice(5)}–${report.data.end.slice(5)}` : ""}</Text></View>
          <View style={s.weeklyRingsRow}>
            <View style={s.nestedRings}>
              <Ring size={184} stroke={13} progress={(report.data?.current?.steps_avg ?? 0) / 10000} color={colors.fat} track={colors.surfaceTertiary} />
              <View style={s.ringMiddle}><Ring size={138} stroke={12} progress={(report.data?.current?.active_sessions ?? 0) / 3} color={colors.info} track={colors.surfaceTertiary} /></View>
              <View style={s.ringInner}><Ring size={92} stroke={11} progress={(report.data?.current?.meal_days ?? 0) / Math.max(1, report.data?.elapsed ?? 1)} color={colors.brandSecondary} track={colors.surfaceTertiary} /></View>
            </View>
            <View style={s.weeklyMetrics}>
              <View><Text style={s.metricLabel}><Text style={{ color: colors.fat }}>●</Text>  {lang === "ru" ? "Шаги" : lang === "az" ? "Addımlar" : "Steps"}</Text><Text style={s.metricValue}>{(report.data?.current?.steps_avg ?? 0).toLocaleString(lang)} <Text style={s.metricSmall}>{lang === "ru" ? "в день" : lang === "az" ? "gündə" : "per day"}</Text></Text></View>
              <View><Text style={s.metricLabel}><Text style={{ color: colors.info }}>●</Text>  {lang === "ru" ? "Активность" : lang === "az" ? "Fəallıq" : "Activity"}</Text><Text style={s.metricValue}>{report.data?.current?.active_sessions ?? 0}<Text style={s.metricSmall}> / 3 {lang === "ru" ? "занятий" : lang === "az" ? "məşq" : "sessions"}</Text></Text></View>
              <View><Text style={s.metricLabel}><Text style={{ color: colors.brandSecondary }}>●</Text>  {lang === "ru" ? "Питание" : lang === "az" ? "Qidalanma" : "Nutrition"}</Text><Text style={s.metricValue}>{report.data?.current?.meal_days ?? 0}<Text style={s.metricSmall}> / {report.data?.elapsed ?? 0} {lang === "ru" ? "дней внесено" : lang === "az" ? "gün qeyd olunub" : "days logged"}</Text></Text></View>
            </View>
          </View>
          <View style={s.reportFooter} />
          <Pressable testID="diary-read-weekly-report" accessibilityRole="button" onPress={() => router.push("/weekly-report")} style={s.reportLink}>
            <Text style={[tx.body, { fontWeight: "700" }]}>{lang === "ru" ? "Разбор недели" : lang === "az" ? "Həftəlik icmal" : "Weekly review"} · {report.data ? 3 : 0} {lang === "ru" ? "вывода" : lang === "az" ? "nəticə" : "insights"}</Text>
            <Text style={[tx.body, { color: colors.info }]}>{lang === "ru" ? "Читать" : lang === "az" ? "Oxu" : "Read"}  ›</Text>
          </Pressable>
        </Card>
        <Card testID="diary-totals">
          <Text style={tx.h2}>{Math.round(data?.totals?.kcal ?? 0)} / {data?.targets?.calories} {t.kcal}</Text>
          <Text style={tx.muted}>{t.protein} {data?.totals?.protein ?? 0}g · {t.carbs} {data?.totals?.carbs ?? 0}g · {t.fat} {data?.totals?.fat ?? 0}g · {t.fibre} {data?.totals?.fibre ?? 0}g</Text>
        </Card>
        {!(data?.meals ?? []).length ? <Card testID="diary-empty" style={s.empty}>
          <NushMascot size={82} />
          <View style={{ flex: 1, gap: spacing.xs }}><Text style={tx.h3}>{t.diary_empty}</Text><Text style={tx.muted}>{t.diary_empty_sub}</Text></View>
          <Btn testID="diary-empty-recipes" title={t.recipe_library} icon="book-outline" onPress={() => router.push("/(tabs)/recipes")} />
        </Card> : null}
        {(["breakfast", "lunch", "dinner", "snack"] as const).map((m) => {
          const items = (data?.meals ?? []).filter((x: any) => x.meal_type === m);
          const subtotal = items.reduce((sum: number, item: any) => sum + (item.kcal || 0), 0);
          const expanded = expandedMeal === m;
          return <Card key={m} style={s.mealSection}>
            <View style={s.between}>
              <Pressable testID={`diary-toggle-${m}`} accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpandedMeal(expanded ? null : m)} style={s.mealToggle}>
                <Ionicons name={expanded ? "chevron-down" : "chevron-forward"} size={18} color={colors.muted} />
                <View style={{ flex: 1 }}><Text style={tx.h3}>{t[m]}</Text><Text style={tx.muted}>{items.length ? `${items.length} · ${Math.round(subtotal)} ${t.kcal}` : t.empty_meal}</Text></View>
              </Pressable>
            </View>
            {expanded ? items.map((it: any) => <View key={it.id} testID={`diary-meal-${it.id}`} style={s.item}>
              <View style={{ flex: 1 }}><Text style={tx.h3} numberOfLines={1}>{it[`name_${lang}`] || it.name}</Text><Text style={tx.muted}>{Math.round(it.grams)} g · {Math.round(it.kcal)} {t.kcal} · P{Math.round(it.protein)} C{Math.round(it.carbs)} F{Math.round(it.fat)}</Text></View>
              <View style={s.mealActions}>
                <Pressable testID={`diary-edit-${it.id}`} accessibilityRole="button" accessibilityLabel={t.edit_meal} onPress={() => router.push({ pathname: "/add-food", params: { mealId: it.id, date, meal: it.meal_type, manual: "1" } })} hitSlop={8} style={s.mealAction}><Ionicons name="create-outline" size={19} color={colors.brandPrimary} /></Pressable>
                <Pressable testID={`diary-delete-${it.id}`} accessibilityRole="button" accessibilityLabel={t.delete} onPress={() => del(it.id)} hitSlop={8} style={s.mealAction}><Ionicons name="trash-outline" size={19} color={colors.error} /></Pressable>
              </View>
            </View>) : null}
          </Card>;
        })}
        <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.water}: {((data?.water_ml ?? 0) / 1000).toFixed(2)} L</Text>
          <View style={s.inline}>
            <View style={{ flex: 1 }}><Field testID="diary-water-input" placeholder={t.water_custom} keyboardType="number-pad" value={water} onChangeText={setWater} /></View>
            <Btn testID="diary-water-add" title={t.add} onPress={addWater} />
          </View>
        </Card>
        <Card testID="diary-activity" style={{ gap: spacing.sm }}>
          <View style={s.between}><Text style={tx.h3}>{t.activity_today}</Text><Text style={tx.muted}>{dateLabel}</Text></View>
          <View style={s.rings}>
            {[[t.activity_kcal, activityTotals.kcal, 500, colors.fat, t.kcal], [t.steps_goal, activityTotals.steps, 10000, colors.protein, t.steps], [t.movement_goal, activityTotals.minutes, 30, colors.brandSecondary, t.minutes]].map(([label, value, goal, color, unit]) => (
              <View key={String(label)} style={s.ringItem}>
                <Ring size={72} stroke={7} progress={Number(value) / Number(goal)} color={String(color)} track={colors.surfaceTertiary}><Text style={s.ringValue}>{Math.round(Number(value))}</Text></Ring>
                <Text style={s.ringLabel}>{String(label)}</Text><Text style={tx.muted}>{String(unit)}</Text>
              </View>
            ))}
          </View>
          {activities.length ? <Pressable testID="diary-toggle-activities" accessibilityRole="button" accessibilityState={{ expanded: showActivities }} onPress={() => setShowActivities((value) => !value)} style={s.activityDisclosure}><Text style={[tx.body, { fontWeight: "700" }]}>{showActivities ? t.hide_activities : `${t.show_activities} · ${activities.length}`}</Text><Ionicons name={showActivities ? "chevron-up" : "chevron-down"} size={18} color={colors.brandPrimary} /></Pressable> : <Text style={tx.muted}>{t.no_activity_today}</Text>}
          {showActivities ? activities.map((activity: any) => <View key={activity.id} style={s.activityRow}><Ionicons name="walk-outline" size={18} color={colors.brandPrimary} /><View style={{ flex: 1 }}><Text style={tx.body}>{(t as any)[activity.type] ?? activity.type}</Text><Text style={tx.muted}>{activity.minutes} {t.minutes}{activity.steps ? ` · ${activity.steps} ${t.steps}` : ""}{activity.distance_km ? ` · ${activity.distance_km} km` : ""} · ~{activity.kcal_estimate} {t.kcal}</Text></View></View>) : null}
          <Text style={tx.muted}>{t.log_activity}</Text>
        </Card>
      </KeyboardAwareScrollView>
      <Modal visible={showActivity} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowActivity(false)}>
        <View style={s.activityModal}>
          <LinearGradient colors={[colors.brandPrimary, colors.info]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.activityHero}>
            <View style={s.activityHeroIcon}><Ionicons name="pulse-outline" size={24} color={colors.onBrandPrimary} /></View><View style={s.activityHeroCopy}><Text style={s.activityEyebrow}>{t.activity_today}</Text><Text style={s.activityHeroTitle}>{t.log_activity}</Text><Text style={s.activityHeroDate}>{dateLabel}</Text></View><Pressable testID="diary-activity-close" onPress={() => setShowActivity(false)} style={s.activityClose}><Ionicons name="close" size={23} color={colors.onBrandPrimary} /></Pressable>
          </LinearGradient>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.activityScroll}>
            <View style={s.activitySectionHead}><Text style={tx.h3}>{t.activity_choose}</Text><Ionicons name="sparkles" size={20} color={colors.brandPrimary} /></View>
            <View style={s.activityChoices}>{([["walking", "walk-outline"], ["running", "speedometer-outline"], ["cycling", "bicycle-outline"], ["swimming", "water-outline"], ["other", "sparkles-outline"]] as const).map(([kind, icon]) => { const selected = act === kind; return <Pressable key={kind} testID={`diary-act-${kind}`} onPress={() => { activityRequestId.current = null; setAct(kind); if (!["walking", "running"].includes(kind)) setSteps(""); if (!["cycling", "swimming"].includes(kind)) setDistance(""); }} style={[s.activityChoice, selected && s.activityChoiceSelected]}><View style={[s.activityChoiceIcon, selected && s.activityChoiceIconSelected]}><Ionicons name={icon as any} size={21} color={selected ? colors.onBrandPrimary : colors.brandPrimary} /></View><Text style={[s.activityChoiceLabel, selected && s.activityChoiceLabelSelected]}>{(t as any)[kind]}</Text>{selected ? <Ionicons name="checkmark-circle" size={18} color={colors.onBrandPrimary} /> : <View style={s.activityChoiceSpacer} />}</Pressable>; })}</View>
            <View style={s.activityDetailsCard}><View style={s.activityDetailsTitle}><View style={s.activityDetailsIcon}><Ionicons name="timer-outline" size={19} color={colors.brandPrimary} /></View><Text style={tx.h3}>{t.activity_details}</Text></View><View style={s.activityInputRow}><View style={s.activityInputCell}><Field testID="diary-act-minutes" label={`${t.activity_duration} (${t.minutes})`} keyboardType="number-pad" value={mins} onChangeText={(value) => { activityRequestId.current = null; setMins(value); }} /></View>{["walking", "running"].includes(act) ? <View style={s.activityInputCell}><Field testID="diary-act-steps" label={t.steps} keyboardType="number-pad" value={steps} onChangeText={(value) => { activityRequestId.current = null; setSteps(value); }} /></View> : null}{["cycling", "swimming"].includes(act) ? <View style={s.activityInputCell}><Field testID="diary-act-distance" label={t.distance_km} keyboardType="decimal-pad" value={distance} onChangeText={(value) => { activityRequestId.current = null; setDistance(value); }} /></View> : null}</View></View>
          </ScrollView>
          <View style={s.activityBottom}><Btn testID="diary-act-save" title={t.save} icon="checkmark-circle-outline" loading={savingActivity} disabled={savingActivity} onPress={addAct} /></View>
        </View>
      </Modal>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  inline: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  mealSection: { padding: spacing.md, gap: spacing.xs },
  mealToggle: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  nav: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  item: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: 12 },
  mealActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  mealAction: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceTertiary },
  empty: { alignItems: "center", gap: spacing.md },
  rings: { flexDirection: "row", justifyContent: "space-between", gap: spacing.xs },
  ringItem: { flex: 1, alignItems: "center", gap: 3 },
  ringValue: { color: c.onSurface, fontSize: 14, fontWeight: "800" },
  ringLabel: { color: c.muted, fontSize: 10, fontWeight: "700", textAlign: "center", minHeight: 28 },
  activityRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.xs },
  activityDisclosure: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.xs },
  activityEmpty: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  weeklyHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, weeklyRingsRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  nestedRings: { width: 184, height: 184, justifyContent: "center", alignItems: "center" }, ringMiddle: { position: "absolute" }, ringInner: { position: "absolute" },
  weeklyMetrics: { flex: 1, gap: spacing.md }, metricLabel: { color: c.muted, fontSize: 12, fontWeight: "700" }, metricValue: { color: c.onSurface, fontSize: 18, fontWeight: "900", marginTop: 3 }, metricSmall: { color: c.muted, fontSize: 11, fontWeight: "600" },
  reportFooter: { height: 1, backgroundColor: c.border }, reportLink: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  activityModal: { flex: 1, backgroundColor: c.surface },
  topActivityCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderColor: c.brandPrimary },
  activityHero: { padding: spacing.md, paddingTop: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md },
  activityHeroIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF33" },
  activityHeroCopy: { flex: 1, gap: 2 }, activityEyebrow: { color: "#FFFFFFB8", fontSize: 13, fontWeight: "700" }, activityHeroTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "900" }, activityHeroDate: { color: "#FFFFFFD9", fontSize: 13 },
  activityClose: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF2B" },
  activityScroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }, activitySectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  activityChoices: { gap: spacing.sm }, activityChoice: { minHeight: 58, borderRadius: radius.md, padding: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border }, activityChoiceSelected: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary }, activityChoiceIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.brandTertiary }, activityChoiceIconSelected: { backgroundColor: "#FFFFFF33" }, activityChoiceLabel: { flex: 1, color: c.onSurface, fontSize: 16, fontWeight: "700" }, activityChoiceLabelSelected: { color: c.onBrandPrimary }, activityChoiceSpacer: { width: 18 },
  activityDetailsCard: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border }, activityDetailsTitle: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, activityDetailsIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.brandTertiary }, activityInputRow: { flexDirection: "row", gap: spacing.sm }, activityInputCell: { flex: 1 }, activityBottom: { padding: spacing.md, paddingBottom: spacing.lg, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface },
}));
