import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, Share, Text, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, todayBaku } from "@/src/api";
import { useAuth } from "@/src/auth";
import { dedupeMeals, mealTotals, newClientId, optimisticWater, refreshDiary, useDiary } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Bar, Btn, Card, Field, Ionicons, Ring, toast, useText } from "@/src/ui";
import { NushMascot } from "@/src/mascot";
import { storage } from "@/src/utils/storage";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const MEAL_ICON = { breakfast: "sunny", lunch: "restaurant", dinner: "moon", snack: "cafe" } as const;
const shiftDate = (date: string, offset: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + offset * 86400000).toISOString().slice(0, 10);
const DEFAULT_HOME_ORDER = ["progress", "nutrition", "activity", "workouts"];

export default function Home() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const todayKey = todayBaku();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const { data, refetch, isRefetching } = useDiary(selectedDate, lang);
  const dayList = useRef<FlatList<string>>(null);
  const dates = useMemo(() => Array.from({ length: 1097 }, (_, i) => shiftDate(todayKey, i - 1095)), [todayKey]);
  const [calendarCursor, setCalendarCursor] = useState(new Date());
  const weekly = useQuery({ queryKey: ["weekly"], queryFn: () => api<any[]>("/weekly") });
  const streak = useQuery({ queryKey: ["streak"], queryFn: () => api<{ current: number; longest: number; recent: boolean[] }>("/streak") });
  const nutritionScore = useQuery({ queryKey: ["nutrition-score", selectedDate], queryFn: () => api<any>(`/nutrition-score?date=${selectedDate}`) });
  const streakCount = streak.data?.current ?? 0;
  const streakDays = lang === "ru" ? (streakCount % 10 === 1 && streakCount % 100 !== 11 ? "день подряд" : streakCount % 10 >= 2 && streakCount % 10 <= 4 && (streakCount % 100 < 12 || streakCount % 100 > 14) ? "дня подряд" : "дней подряд") : t.days_in_row;
  const nextStreakDay = streakCount + 1;
  const calendar = useQuery({ queryKey: ["calendar", calendarCursor.getFullYear(), calendarCursor.getMonth() + 1], queryFn: () => api<any[]>(`/calendar?year=${calendarCursor.getFullYear()}&month=${calendarCursor.getMonth() + 1}`) });
  const vibrated = useRef(0);
  const [showStreak, setShowStreak] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showActivityDetails, setShowActivityDetails] = useState(false);
  const [savingActivity, setSavingActivity] = useState(false);
  const savingActivityLock = useRef(false);
  const activityRequestId = useRef<string | null>(null);
  const [showHomeLayout, setShowHomeLayout] = useState(false);
  const [homeOrder, setHomeOrder] = useState<string[]>(DEFAULT_HOME_ORDER);
  const [activityType, setActivityType] = useState("walking");
  const [activityMinutesInput, setActivityMinutesInput] = useState("");
  const [activityStepsInput, setActivityStepsInput] = useState("");
  const [activityDistanceInput, setActivityDistanceInput] = useState("");
  const [activitySpeedInput, setActivitySpeedInput] = useState("");
  const [activityInclineInput, setActivityInclineInput] = useState("");
  const flame = useSharedValue(1);
  const flameStyle = useAnimatedStyle(() => ({ transform: [{ scale: flame.value }, { rotate: `${(flame.value - 1) * 8}deg` }] }));
  const tg = user?.targets ?? {};
  const displayMeals = dedupeMeals(data?.meals ?? []);
  const tot = mealTotals(displayMeals);
  const left = Math.round(tg.calories - tot.kcal);
  const water = data?.water_ml ?? 0;
  const motiv = t.motivation[new Date().getDate() % t.motivation.length];
  const maxWeekActivityMinutes = Math.max(1, ...(weekly.data ?? []).map((d) => d.activity_minutes || 0));
  const day = new Date(`${selectedDate}T12:00:00Z`);
  const dateText = `${day.getUTCDate()}/${day.getUTCMonth() + 1}`;
  const activityMinutes = (data?.activities ?? []).reduce((a: number, b: any) => a + (b.minutes || 0), 0);
  const activitySteps = (data?.activities ?? []).reduce((a: number, b: any) => a + (b.steps || 0), 0);
  const activityCalories = (data?.activities ?? []).reduce((a: number, b: any) => a + (b.kcal_estimate || 0), 0);
  const weekActivity = (weekly.data ?? []).reduce((total, item) => ({
    minutes: total.minutes + (item.activity_minutes || 0), steps: total.steps + (item.steps || 0),
    kcal: total.kcal + (item.activity_kcal || 0), distance: total.distance + (item.distance_km || 0),
  }), { minutes: 0, steps: 0, kcal: 0, distance: 0 });
  const activityDateLabel = day.toLocaleDateString(lang, { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const activityGoal = Math.max(1, (user?.profile?.workouts_per_week ?? 3) * 30);
  const calendarNow = new Date();
  const calendarYear = calendarCursor.getFullYear();
  const calendarMonth = calendarCursor.getMonth();
  const monthDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const monthOffset = (new Date(calendarYear, calendarMonth, 1).getDay() + 6) % 7;
  const dateKey = (dayNumber: number) => `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
  const currentMonthKey = `${calendarNow.getFullYear()}-${calendarNow.getMonth()}`;
  const visibleMonthKey = `${calendarYear}-${calendarMonth}`;
  const shiftCalendarMonth = (amount: number) => setCalendarCursor(new Date(calendarYear, calendarMonth + amount, 1));
  const openDay = (offset: number) => selectDate(shiftDate(todayKey, offset));
  const selectDate = (date: string) => {
    activityRequestId.current = null;
    setSelectedDate(date);
    const index = dates.indexOf(date);
    if (index >= 0) dayList.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  };
  const saveActivity = async () => {
    if (savingActivityLock.current) return;
    if (!(+activityMinutesInput > 0) && !(["walking", "running"].includes(activityType) && +activityStepsInput > 0)) return toast(t.activity_empty);
    if (!activityRequestId.current) activityRequestId.current = newClientId();
    savingActivityLock.current = true;
    setSavingActivity(true);
    try {
      await api("/activity", { body: { type: activityType, minutes: +activityMinutesInput || 0,
        steps: ["walking", "running"].includes(activityType) ? +activityStepsInput || 0 : 0,
        distance_km: ["cycling", "swimming"].includes(activityType) ? +activityDistanceInput || null : null,
        speed_kmh: activityType === "running" ? +activitySpeedInput || null : null,
        incline_pct: activityType === "running" ? +activityInclineInput || null : null, date: selectedDate, client_id: activityRequestId.current } });
      activityRequestId.current = null;
      setActivityMinutesInput(""); setActivityStepsInput(""); setActivityDistanceInput(""); setActivitySpeedInput(""); setActivityInclineInput(""); setShowActivity(false); setShowActivityDetails(false); refreshDiary(); refetch(); toast(t.saved);
    } catch { toast(t.error); }
    finally { savingActivityLock.current = false; setSavingActivity(false); }
  };
  const shareMeal = async (meal: any) => {
    const name = meal[`name_${lang}`] || meal.name;
    await Share.share({ message: `${name}\n${Math.round(meal.kcal || 0)} ${t.kcal} · ${t.protein}: ${Math.round(meal.protein || 0)} ${t.g} · ${t.carbs}: ${Math.round(meal.carbs || 0)} ${t.g} · ${t.fat}: ${Math.round(meal.fat || 0)} ${t.g}` });
  };
  const moveHomeSection = (index: number, direction: -1 | 1) => {
    const to = index + direction;
    if (to < 0 || to >= homeOrder.length) return;
    const next = [...homeOrder];
    [next[index], next[to]] = [next[to], next[index]];
    setHomeOrder(next);
    void storage.setItem("home_section_order", JSON.stringify(next));
  };

  useEffect(() => {
    flame.value = withRepeat(withSequence(withTiming(1.08, { duration: 450 }), withTiming(0.94, { duration: 450 })), -1, true);
  }, [flame]);
  useEffect(() => {
    void api("/checkin", { method: "POST" }).then(() => streak.refetch()).catch(() => undefined);
  }, []);
  useEffect(() => {
    void storage.getItem("home_section_order", JSON.stringify(DEFAULT_HOME_ORDER)).then((saved) => {
      try {
        const parsed = JSON.parse(saved || "[]");
        if (Array.isArray(parsed) && DEFAULT_HOME_ORDER.length === parsed.length && DEFAULT_HOME_ORDER.every((id) => parsed.includes(id))) setHomeOrder(parsed);
      } catch { /* Keep the default section order for invalid saved data. */ }
    });
  }, []);
  useEffect(() => {
    const count = streak.data?.current ?? 0;
    if (!count || vibrated.current === count) return;
    vibrated.current = count;
    for (let i = 0; i < Math.min(count, 7); i++) {
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), i * 220);
    }
  }, [streak.data?.current]);

  const addWater = async (ml: number) => {
    optimisticWater(selectedDate, ml);
    try { await api("/water", { body: { ml, date: selectedDate } }); }
    catch { optimisticWater(selectedDate, -ml); toast(t.network); }
  };

  const homeSections: Record<string, ReactNode> = {
    progress: <Card testID="home-progress-rings" style={s.ringsCard}>
      {[[t.calories, Math.min(1, tot.kcal / (tg.calories || 1)), colors.protein, "restaurant-outline"], [t.water, Math.min(1, water / (tg.water_ml || 2000)), colors.brandSecondary, "water-outline"], [t.activity_today, Math.min(1, activityMinutes / activityGoal), colors.fat, "walk-outline"], [t.progress, Math.min(1, (streak.data?.current ?? 0) / 7), colors.carbs, "flame-outline"]].map(([label, progress, color, icon]) => (
        <View key={String(label)} style={s.ringMetric}><Ring size={64} stroke={6} progress={Number(progress)} color={String(color)} track={colors.surfaceTertiary}><Ionicons name={String(icon) as any} size={20} color={colors.onSurface} /></Ring>
          <Text style={s.ringValue}>{label === t.calories ? Math.round(tot.kcal) : label === t.water ? `${(water / 1000).toFixed(1)}L` : label === t.progress ? streak.data?.current ?? 0 : activityMinutes}</Text><Text style={s.ringLabel} numberOfLines={1}>{String(label)}</Text></View>
      ))}
    </Card>,
    nutrition: <><Text style={s.sectionTitle}>{t.nutrition}</Text><View style={s.nutritionRow}>{[[t.protein, tot.protein, tg.protein_g, colors.protein, "hand-left-outline"], [t.fat, tot.fat, tg.fat_g, colors.carbs, "leaf-outline"], [t.carbs, tot.carbs, tg.carbs_g, colors.brandSecondary, "nutrition-outline"], [t.water, water / 1000, (tg.water_ml || 2000) / 1000, colors.fat, "water-outline"]].map(([label, value, goal, color, icon]) => (
      <Card key={String(label)} style={s.nutritionTile}><Ring size={48} stroke={5} progress={Number(value) / (Number(goal) || 1)} color={String(color)} track={colors.surfaceTertiary}><Ionicons name={String(icon) as any} size={16} color={colors.onSurface} /></Ring><Text style={s.nutritionLabel}>{String(label)}</Text></Card>
    ))}</View></>,
    activity: <><Text style={s.sectionTitle}>{t.activity_today}</Text><Card testID="home-activity-chart" style={{ gap: spacing.sm }}>
      <View style={s.between}><Text style={tx.h3}>{t.activity_today}</Text><Text style={tx.muted}>{activityDateLabel}</Text></View>
      <View style={s.activityRings}>{[[t.activity_kcal, activityCalories, 500, colors.fat, t.kcal], [t.steps_goal, activitySteps, 10000, colors.protein, t.steps], [t.movement_goal, activityMinutes, 30, colors.brandSecondary, t.minutes]].map(([label, value, goal, color, unit]) => (
        <View key={String(label)} style={s.activityRing}><Ring size={72} stroke={7} progress={Number(value) / Number(goal)} color={String(color)} track={colors.surfaceTertiary}><Text style={s.activityRingValue}>{Math.round(Number(value))}</Text></Ring><Text style={s.activityRingLabel} numberOfLines={2}>{String(label)}</Text><Text style={tx.muted}>{String(unit)}</Text></View>
      ))}</View>
      {data?.activities?.length ? <Pressable testID="home-toggle-activities" accessibilityRole="button" accessibilityState={{ expanded: showActivityDetails }} onPress={() => setShowActivityDetails((value) => !value)} style={s.activityDisclosure}>
        <Text style={[tx.body, { fontWeight: "700" }]}>{showActivityDetails ? t.hide_activities : `${t.show_activities} · ${data.activities.length}`}</Text><Ionicons name={showActivityDetails ? "chevron-up" : "chevron-down"} size={18} color={colors.brandPrimary} />
      </Pressable> : <Text style={tx.muted}>{t.no_activity_today}</Text>}
      {showActivityDetails ? (data?.activities ?? []).map((activity: any) => <View key={activity.id} style={s.activityLine}><Ionicons name="walk-outline" size={18} color={colors.brandPrimary} /><View style={{ flex: 1 }}><Text style={tx.body}>{(t as any)[activity.type] ?? activity.type}</Text><Text style={tx.muted}>{activity.minutes} {t.minutes}{activity.steps ? ` · ${activity.steps} ${t.steps}` : ""}{activity.distance_km ? ` · ${activity.distance_km} km` : ""} · ~{activity.kcal_estimate} {t.kcal}</Text></View></View>) : null}
      <Btn testID="home-log-activity" title={t.log_activity} icon="add" variant="secondary" disabled={savingActivity} onPress={() => setShowActivity(true)} />
    </Card></>,
    workouts: <><Text style={s.sectionTitle}>{t.gym ?? "Gym"}</Text><Card testID="home-gym-card" style={s.gymCard}><NushMascot size={74} /><View style={{ flex: 1, gap: 4 }}><Text style={tx.h3}>{t.no_program ?? "No program yet"}</Text><Text style={tx.muted}>{t.choose_program ?? "Choose a program or create your own"}</Text><Pressable onPress={() => router.push("/workouts")} style={s.libraryButton}><Text style={s.libraryText}>{t.choose_library ?? "Choose from library"}</Text></Pressable></View></Card></>,
  };

  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.md, gap: spacing.md, paddingBottom: (usesNativeTabs ? insets.bottom : 0) + spacing.lg }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); weekly.refetch(); }} />}>
      <View style={s.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={tx.muted}>{t.hello}, {user?.profile?.name}</Text>
          <Text style={tx.h2} numberOfLines={2}>{motiv}</Text>
        </View>
        <View style={s.topActions}>
        <Pressable testID="home-calendar-button" onPress={() => setShowCalendar(true)} style={s.calendarBtn}>
          <Ionicons name="calendar-outline" size={22} color={colors.onSurface} />
        </Pressable>
        <Pressable testID="home-assistant-button" onPress={() => router.push("/assistant")} style={s.aiBtn}>
          <Ionicons name="sparkles" size={22} color={colors.onBrandSecondary} />
        </Pressable>
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={s.dateStrip}>
          <Pressable testID="home-yesterday" onPress={() => openDay(-1)}><Text style={s.dateMuted}>{t.yesterday}</Text></Pressable>
          <Pressable testID="home-today" onPress={() => selectDate(todayKey)}><Text style={s.dateActive}>{selectedDate === todayKey ? t.today : `${dateText}/${day.getUTCFullYear()}`}</Text></Pressable>
          <Pressable testID="home-tomorrow" onPress={() => openDay(1)}><Text style={s.dateMuted}>{t.tomorrow}</Text></Pressable>
        </View>
        <FlatList ref={dayList} horizontal data={dates} initialScrollIndex={1095} getItemLayout={(_, index) => ({ length: 62, offset: 62 * index, index })}
          keyExtractor={(date) => date} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.xs }}
          renderItem={({ item: date }) => {
            const itemDay = new Date(`${date}T12:00:00Z`);
            const active = date === selectedDate;
            return <Pressable testID={`home-date-${date}`} onPress={() => selectDate(date)} style={[s.dayChip, active && s.dayChipActive]}>
              <Text style={[s.dayChipWeek, active && s.dayChipTextActive]}>{itemDay.toLocaleDateString(lang, { weekday: "short", timeZone: "UTC" })}</Text>
              <Text style={[s.dayChipNumber, active && s.dayChipTextActive]}>{itemDay.getUTCDate()}</Text>
              <Text style={[s.dayChipWeek, active && s.dayChipTextActive]}>{itemDay.toLocaleDateString(lang, { month: "short", timeZone: "UTC" })}</Text>
            </Pressable>;
          }} />
      </View>

      <Pressable testID="home-streak-card" onPress={() => setShowStreak(true)} style={s.streakCard}>
        <View style={s.streakFlameWrap}><Text style={s.streakFlame}>🔥</Text><Text style={s.streakNumber}>{streakCount}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.streakTitle}>{t.streak}</Text>
          <Text style={s.streakSub}>{streakDays} · {t.streak_next} {nextStreakDay}</Text>
        </View>
      </Pressable>

      <Pressable testID="home-ai-food-card" onPress={() => router.push({ pathname: "/ai-food", params: { date: selectedDate } })}>
        <Card style={s.aiFoodCard}>
          <View style={s.aiFoodIcon}><Ionicons name="sparkles" size={22} color={colors.onBrandPrimary} /></View>
          <View style={{ flex: 1, gap: 3 }}><Text style={tx.h3}>{lang === "ru" ? "Опиши приём пищи" : lang === "az" ? "Yeməyini təsvir et" : "Describe your meal"}</Text><Text style={tx.muted}>{lang === "ru" ? "ИИ посчитает калории и состав" : "AI estimates calories and macros"}</Text></View>
          <Ionicons name="chevron-forward" size={20} color={colors.brandPrimary} />
        </Card>
      </Pressable>

      <Pressable testID="home-nutrition-score" onPress={() => router.push({ pathname: "/nutrition-score", params: { date: selectedDate } })}>
        <Card style={s.scoreCard}>
          <Ring size={78} stroke={8} progress={(nutritionScore.data?.score ?? 0) / 100} color={colors.success} track={colors.surfaceTertiary}><Text style={s.scoreNumber}>{nutritionScore.data?.score ?? "—"}</Text></Ring>
          <View style={{ flex: 1, gap: 3 }}><Text style={tx.h3}>{lang === "ru" ? "Оценка питания" : lang === "az" ? "Qidalanma balı" : "Nutrition score"}</Text><Text style={tx.muted}>{nutritionScore.data?.grade ?? (lang === "ru" ? "Добавь продукты, чтобы увидеть оценку" : "Log food to see your score")}</Text></View>
          <Ionicons name="chevron-forward" size={20} color={colors.brandPrimary} />
        </Card>
      </Pressable>

      {homeOrder.map((id) => <View key={id} style={{ gap: spacing.sm }}>{homeSections[id]}</View>)}

      <Modal visible={showStreak} transparent animationType="fade" onRequestClose={() => setShowStreak(false)}>
        <View style={s.modalBackdrop}><View style={s.streakModal}>
          <Pressable onPress={() => setShowStreak(false)} style={s.modalClose}><Ionicons name="close" size={26} color={colors.onSurface} /></Pressable>
          <View style={s.modalFlameWrap}><Animated.Text style={[s.bigFlame, flameStyle]}>🔥</Animated.Text><Text style={s.modalNumber}>{streakCount}</Text></View>
          <Text style={s.modalTitle}>{streakCount} {streakDays}</Text>
          <Text style={s.modalSub}>{t.streak}. {t.streak_next} {nextStreakDay}</Text>
          <View style={s.streakWeek}>
            {(streak.data?.recent ?? Array(7).fill(false)).map((visited, i) => {
              const d = shiftDate(todayKey, i - 6);
              const weekday = new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", timeZone: "UTC" });
              return <View key={d} style={s.streakWeekDay}><Text style={s.streakWeekLabel}>{weekday}</Text><View style={[s.streakWeekDot, visited && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary }]}>{visited ? <Ionicons name="checkmark" size={13} color={colors.onBrandPrimary} /> : null}</View><Text style={s.streakWeekNum}>{Number(d.slice(-2))}</Text></View>;
            })}
          </View>
          <Pressable onPress={() => setShowStreak(false)} style={s.continueBtn}><Text style={s.continueText}>Continue</Text></Pressable>
        </View></View>
      </Modal>

      <Modal visible={showCalendar} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowCalendar(false)}>
        <View style={s.calendarModal}>
          <View style={s.calendarHeader}><Pressable onPress={() => shiftCalendarMonth(-1)} style={s.monthArrow}><Ionicons name="chevron-back" size={24} color={colors.onSurface} /></Pressable><Text style={tx.h2}>{calendarCursor.toLocaleString("en-US", { month: "long", year: "numeric" })}</Text><View style={s.monthActions}><Pressable disabled={visibleMonthKey === currentMonthKey} onPress={() => shiftCalendarMonth(1)} style={s.monthArrow}><Ionicons name="chevron-forward" size={24} color={visibleMonthKey === currentMonthKey ? colors.muted : colors.onSurface} /></Pressable><Pressable onPress={() => setShowCalendar(false)} style={s.modalClose}><Ionicons name="close" size={26} color={colors.onSurface} /></Pressable></View></View>
          <View style={s.weekRow}>{["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => <Text key={d} style={s.weekday}>{d}</Text>)}</View>
          <View style={s.calendarGrid}>
            {Array.from({ length: monthOffset }).map((_, i) => <View key={`empty-${i}`} style={s.calendarDay} />)}
            {Array.from({ length: monthDays }, (_, i) => i + 1).map((dayNumber) => {
              const key = dateKey(dayNumber);
              const future = key > todayKey;
              const stats = calendar.data?.find((x: any) => x.date === key);
              const logged = !future && !!stats?.logged;
              return <Pressable key={dayNumber} testID={`calendar-day-${key}`} disabled={future} onPress={() => { setShowCalendar(false); selectDate(key); router.push({ pathname: "/diary", params: { date: key } }); }} style={[s.calendarDay, future && { opacity: 0.35 }]}>
                <Text style={[s.dayNumber, key === todayKey && s.todayNumber]}>{dayNumber}</Text>
                <View style={[s.dayRings, logged && { borderColor: colors.protein }]}><View style={[s.dayRingInner, logged && { borderColor: colors.brandSecondary }]} /></View>
              </Pressable>;
            })}
          </View>
          <View style={s.legend}><Text style={s.legendText}>● Steps</Text><Text style={s.legendText}>● Nutrition</Text><Text style={s.legendText}>● Sleep</Text></View>
          <Text style={s.calendarHint}>Tap a date to open its complete diary and statistics.</Text>
        </View>
      </Modal>

      <Modal visible={showActivity} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowActivity(false)}>
        <View style={s.activityModal}>
          <LinearGradient colors={[colors.brandPrimary, colors.info]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.activityHero, { paddingTop: insets.top + spacing.md }]}>
            <View style={s.activityHeroIcon}><Ionicons name="pulse-outline" size={24} color={colors.onBrandPrimary} /></View>
            <View style={s.activityHeroCopy}>
              <Text style={s.activityEyebrow}>{t.activity_today}</Text>
              <Text style={s.activityHeroTitle}>{t.log_activity}</Text>
              <Text style={s.activityHeroDate}>{activityDateLabel}</Text>
            </View>
            <Pressable testID="activity-close" accessibilityRole="button" accessibilityLabel={t.cancel} onPress={() => setShowActivity(false)} style={s.activityClose}>
              <Ionicons name="close" size={23} color={colors.onBrandPrimary} />
            </Pressable>
          </LinearGradient>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.activityScroll}>
            <View style={s.activitySectionHead}>
              <Text style={tx.h3}>{t.activity_choose}</Text>
              <Ionicons name="sparkles" size={20} color={colors.brandPrimary} />
            </View>

            <View style={s.activityChoices}>
              {([
                ["walking", "walk-outline"], ["running", "speedometer-outline"],
                ["cycling", "bicycle-outline"], ["swimming", "water-outline"], ["other", "sparkles-outline"],
              ] as const).map(([kind, icon]) => {
                const selected = activityType === kind;
                return (
                  <Pressable
                    key={kind}
                    testID={`home-act-${kind}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      activityRequestId.current = null;
                      setActivityType(kind);
                      if (!["walking", "running"].includes(kind)) setActivityStepsInput("");
                      if (!["cycling", "swimming"].includes(kind)) setActivityDistanceInput("");
                    }}
                    style={({ pressed }) => [s.activityChoice, selected && s.activityChoiceSelected, pressed && { transform: [{ scale: 0.98 }] }]}
                  >
                    <View style={[s.activityChoiceIcon, selected && s.activityChoiceIconSelected]}>
                      <Ionicons name={icon as any} size={21} color={selected ? colors.onBrandPrimary : colors.brandPrimary} />
                    </View>
                    <Text style={[s.activityChoiceLabel, selected && s.activityChoiceLabelSelected]}>{(t as any)[kind]}</Text>
                    {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.onBrandPrimary} /> : <View style={s.activityChoiceSpacer} />}
                  </Pressable>
                );
              })}
            </View>

            <View style={s.activityDetailsCard}>
              <View style={s.activityDetailsTitle}>
                <View style={s.activityDetailsIcon}><Ionicons name="timer-outline" size={19} color={colors.brandPrimary} /></View>
                <Text style={tx.h3}>{t.activity_details}</Text>
              </View>
              <View style={s.activityInputRow}>
                <View style={s.activityInputCell}>
                  <Field testID="home-activity-minutes" label={`${t.activity_duration} (${t.minutes})`} keyboardType="number-pad" value={activityMinutesInput} onChangeText={(value) => { activityRequestId.current = null; setActivityMinutesInput(value); }} />
                </View>
                {["walking", "running"].includes(activityType) ? (
                  <View style={s.activityInputCell}>
                    <Field testID="home-activity-steps" label={t.steps} keyboardType="number-pad" value={activityStepsInput} onChangeText={(value) => { activityRequestId.current = null; setActivityStepsInput(value); }} />
                  </View>
                ) : null}
                {["cycling", "swimming"].includes(activityType) ? (
                  <View style={s.activityInputCell}>
                    <Field testID="home-activity-distance" label={t.distance_km} keyboardType="decimal-pad" value={activityDistanceInput} onChangeText={(value) => { activityRequestId.current = null; setActivityDistanceInput(value); }} />
                  </View>
                ) : null}
                {activityType === "running" ? <>
                  <View style={s.activityInputCell}><Field testID="home-activity-speed" label="km/h" keyboardType="decimal-pad" value={activitySpeedInput} onChangeText={(value) => { activityRequestId.current = null; setActivitySpeedInput(value); }} /></View>
                  <View style={s.activityInputCell}><Field testID="home-activity-incline" label="Incline %" keyboardType="decimal-pad" value={activityInclineInput} onChangeText={(value) => { activityRequestId.current = null; setActivityInclineInput(value); }} /></View>
                </> : null}
              </View>
            </View>
          </ScrollView>

          <View style={[s.activityBottom, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <Btn testID="home-activity-save" title={t.save} icon="checkmark-circle-outline" loading={savingActivity} disabled={savingActivity} onPress={saveActivity} />
          </View>
        </View>
      </Modal>

      <Animated.View entering={FadeInDown.duration(400)}>
        <Card testID="calorie-card" style={s.calCard}>
          <Ring size={170} stroke={14} progress={tot.kcal / (tg.calories || 1)} color={left < 0 ? colors.warning : colors.brandSecondary} track={colors.brandTertiary}>
            <Text testID="calories-remaining" style={[tx.big, { color: colors.onBrandPrimary }]}>{Math.abs(left)}</Text>
            <Text style={{ color: colors.onBrandPrimary, opacity: 0.8 }}>{t.remaining} {t.kcal}</Text>
          </Ring>
          <View style={{ flex: 1, gap: spacing.md }}>
            {[[t.goal_kcal, tg.calories, "calories-goal"], [t.consumed, Math.round(tot.kcal), "calories-consumed"]].map(([k, v, id]) => (
              <View key={id as string}>
                <Text style={{ color: colors.onBrandPrimary, opacity: 0.75, fontSize: 13 }}>{k}</Text>
                <Text testID={id as string} style={{ color: colors.onBrandPrimary, fontSize: 22, fontWeight: "800" }}>{v}</Text>
              </View>
            ))}
          </View>
        </Card>
      </Animated.View>

      <View style={s.row}>
        {([["protein", tg.protein_g, colors.protein], ["carbs", tg.carbs_g, colors.carbs], ["fat", tg.fat_g, colors.fat]] as const).map(([k, goal, col]) => (
          <Card key={k} testID={`macro-${k}`} style={s.macro}>
            <Text style={tx.muted}>{t[k]}</Text>
            <Text style={tx.h3}>{Math.round(tot[k])}<Text style={tx.muted}> / {goal} g</Text></Text>
            <Bar progress={tot[k] / (goal || 1)} color={col} />
          </Card>
        ))}
      </View>

      <Card testID="water-card">
        <View style={s.between}>
          <View style={s.inline}><Ionicons name="water" size={20} color={colors.water} /><Text style={tx.h3}>{t.water}</Text></View>
          <Text testID="water-amount" style={tx.h3}>{(water / 1000).toFixed(2)} / {((tg.water_ml ?? 2000) / 1000).toFixed(1)} L</Text>
        </View>
        <View style={{ marginVertical: spacing.sm }}><Bar progress={water / (tg.water_ml || 2000)} color={colors.water} /></View>
        <View style={s.row}>
          {[100, 250, 500].map((ml) => (
            <Pressable key={ml} testID={`water-add-${ml}`} onPress={() => addWater(ml)} style={s.waterBtn}>
              <Text style={s.waterTxt}>+{ml} ml</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {MEALS.map((m) => {
        const items = displayMeals.filter((x: any) => x.meal_type === m);
        const kcal = Math.round(items.reduce((a: number, b: any) => a + b.kcal, 0));
        return (
          <Card key={m} testID={`meal-section-${m}`}>
            <View style={s.between}>
              <View style={s.inline}>
                <View style={s.mealIcon}><Ionicons name={MEAL_ICON[m]} size={18} color={colors.onBrandTertiary} /></View>
                <View><Text style={tx.h3}>{t[m]}</Text><Text style={tx.muted}>{kcal} {t.kcal}</Text></View>
              </View>
              <Pressable testID={`add-meal-${m}`} onPress={() => router.push({ pathname: "/add-food", params: { meal: m, date: selectedDate } })} style={s.plus}>
                <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
              </Pressable>
            </View>
            {items.map((it: any) => (
              <View key={it.id} style={s.item}>
                <View style={{ flex: 1, gap: 2 }}><Text style={tx.h3} numberOfLines={1}>{it[`name_${lang}`] || it.name}</Text><Text style={tx.muted}>{Math.round(it.grams || 0)} {t.g} · {Math.round(it.kcal)} {t.kcal}</Text><Text style={tx.muted}>{t.protein}: {Math.round(it.protein)} {t.g} · {t.carbs}: {Math.round(it.carbs)} {t.g} · {t.fat}: {Math.round(it.fat)} {t.g}</Text></View>
                <Pressable testID={`share-meal-${it.id}`} accessibilityRole="button" accessibilityLabel={lang === "ru" ? "Поделиться" : "Share meal"} onPress={() => { void shareMeal(it); }} hitSlop={8} style={s.mealShare}><Ionicons name="share-social-outline" size={19} color={colors.brandPrimary} /></Pressable>
              </View>
            ))}
          </Card>
        );
      })}

      <Pressable testID="home-progress-card" onPress={() => router.push("/progress")}>
        <Card>
          <View style={s.between}>
            <Text style={tx.h3}>{t.weekly}</Text>
            <Text style={tx.muted}>{t.current_weight}: {data?.current_weight ?? user?.profile?.weight_kg} → {user?.profile?.target_weight_kg} kg</Text>
          </View>
          <View style={s.chart}>
            {(weekly.data ?? []).map((d) => (
              <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                <View style={{ height: 80, justifyContent: "flex-end" }}>
                  <View style={{ width: 18, borderRadius: 6, height: d.activity_minutes ? Math.max(4, (d.activity_minutes / maxWeekActivityMinutes) * 80) : 0, backgroundColor: colors.brandSecondary }} />
                </View>
                <Text style={tx.muted}>{d.date.slice(8)}</Text>
              </View>
            ))}
          </View>
          <Text style={tx.muted}>{weekActivity.minutes || weekActivity.steps || weekActivity.distance
            ? `${t.weekly_activity}: ${weekActivity.minutes} ${t.minutes} · ${weekActivity.steps.toLocaleString(lang)} ${t.steps}${weekActivity.distance ? ` · ${weekActivity.distance.toFixed(1)} km` : ""} · ~${weekActivity.kcal} ${t.kcal}`
            : t.no_activity_week}</Text>
        </Card>
      </Pressable>

      <Pressable testID="home-ai-tip" onPress={() => router.push("/assistant")}>
        <Card style={{ backgroundColor: colors.brandTertiary, borderColor: colors.brandTertiary }}>
          <View style={s.inline}><Ionicons name="sparkles" size={18} color={colors.onBrandTertiary} /><Text style={[tx.h3, { color: colors.onBrandTertiary }]}>{t.ask_ai}</Text></View>
          <Text style={[tx.body, { color: colors.onBrandTertiary, marginTop: 4 }]}>{t.q3}</Text>
        </Card>
      </Pressable>

      <Pressable testID="home-customize-layout" accessibilityRole="button" onPress={() => setShowHomeLayout(true)}>
        <Card style={s.layoutPrompt}><Ionicons name="options-outline" size={20} color={colors.brandPrimary} /><Text style={[tx.body, { flex: 1, fontWeight: "700" }]}>{t.home_layout}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Card>
      </Pressable>
      <Modal visible={showHomeLayout} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowHomeLayout(false)}>
        <View style={s.layoutModal}>
          <View style={s.layoutHeader}><Text style={tx.h2}>{t.home_layout}</Text><Pressable onPress={() => setShowHomeLayout(false)} style={s.modalClose}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable></View>
          <Text style={tx.muted}>{t.home_layout_hint}</Text>
          {homeOrder.map((id, index) => <Card key={id} style={s.layoutRow}>
            <View style={{ flex: 1 }}><Text style={tx.h3}>{id === "progress" ? t.progress : id === "nutrition" ? t.nutrition : id === "activity" ? t.activity_today : t.gym}</Text><Text style={tx.muted}>{index + 1}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={t.move_up} disabled={index === 0} onPress={() => moveHomeSection(index, -1)} style={s.layoutMove}><Ionicons name="chevron-up" size={20} color={index === 0 ? colors.muted : colors.onSurface} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t.move_down} disabled={index === homeOrder.length - 1} onPress={() => moveHomeSection(index, 1)} style={s.layoutMove}><Ionicons name="chevron-down" size={20} color={index === homeOrder.length - 1 ? colors.muted : colors.onSurface} /></Pressable>
          </Card>)}
          <Btn title={t.save} onPress={() => setShowHomeLayout(false)} />
        </View>
      </Modal>
    </ScrollView>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  topRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  topActions: { flexDirection: "row", gap: spacing.sm },
  calendarBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  dateStrip: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  dateMuted: { color: c.muted, fontSize: 14 },
  dateActive: { color: c.onSurface, fontSize: 15, fontWeight: "800" },
  dayChip: { width: 58, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: c.surfaceSecondary },
  dayChipActive: { backgroundColor: c.brandPrimary },
  dayChipWeek: { color: c.muted, fontSize: 10, textTransform: "capitalize" },
  dayChipNumber: { color: c.onSurface, fontSize: 18, fontWeight: "800" },
  dayChipTextActive: { color: c.onBrandPrimary },
  aiBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.brandSecondary, alignItems: "center", justifyContent: "center" },
  streakCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: c.surfaceInverse, borderRadius: radius.lg, padding: spacing.md, minHeight: 86 },
  streakFlameWrap: { width: 52, height: 58, alignItems: "center", justifyContent: "center" },
  streakNumber: { position: "absolute", top: 23, color: "#FFFFFF", fontSize: 16, fontWeight: "900", textShadowColor: "#7A1E00", textShadowRadius: 4 },
  streakTitle: { color: c.onSurfaceInverse, fontSize: 17, fontWeight: "800" },
  streakSub: { color: c.onSurfaceInverse, opacity: 0.65, fontSize: 12, marginTop: 3 },
  streakFlame: { fontSize: 44 },
  ringsCard: { flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.lg },
  ringMetric: { flex: 1, alignItems: "center", gap: 4 },
  ringValue: { color: c.onSurface, fontSize: 14, fontWeight: "800" },
  ringLabel: { color: c.muted, fontSize: 11, maxWidth: 66, textAlign: "center" },
  sectionTitle: { color: c.onSurface, fontSize: 21, fontWeight: "800", marginTop: spacing.sm },
  nutritionRow: { flexDirection: "row", gap: spacing.sm },
  nutritionTile: { flex: 1, alignItems: "center", paddingVertical: spacing.sm, paddingHorizontal: 4, gap: 6 },
  nutritionLabel: { color: c.onSurface, fontSize: 11, fontWeight: "700" },
  activityChart: { minHeight: 112 },
  activityRings: { flexDirection: "row", justifyContent: "space-between", gap: spacing.xs, paddingVertical: spacing.sm },
  activityRing: { flex: 1, alignItems: "center", gap: 3 },
  activityRingValue: { color: c.onSurface, fontSize: 14, fontWeight: "800" },
  activityRingLabel: { color: c.muted, fontSize: 10, fontWeight: "700", textAlign: "center", minHeight: 28 },
  activityEmpty: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  activityLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.xs },
  activityDisclosure: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.xs },
  layoutPrompt: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  layoutModal: { flex: 1, backgroundColor: c.surface, padding: spacing.md, paddingTop: spacing.xl, gap: spacing.md },
  layoutHeader: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 42 },
  layoutRow: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  layoutMove: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceTertiary },
  chartAxis: { flexDirection: "row", justifyContent: "space-between" },
  chartLabel: { color: c.muted, fontSize: 10 },
  chartDots: { flex: 1, position: "relative" },
  chartDot: { position: "absolute", bottom: 20, width: 8, height: 8, borderRadius: 4 },
  chartLegend: { color: c.muted, fontSize: 12, marginTop: spacing.sm },
  gymCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 160, backgroundColor: c.surfaceTertiary, borderColor: c.surfaceTertiary, overflow: "hidden" },
  aiFoodCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderColor: c.brandSecondary },
  aiFoodIcon: { width: 44, height: 44, borderRadius: 16, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
  scoreCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderColor: c.success },
  scoreNumber: { color: c.onSurface, fontSize: 18, fontWeight: "900" },
  libraryButton: { alignSelf: "flex-start", backgroundColor: c.onSurface, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 9, marginTop: spacing.sm },
  libraryText: { color: c.surface, fontSize: 13, fontWeight: "800" },
  modalBackdrop: { flex: 1, backgroundColor: "#000000AA", justifyContent: "center", padding: spacing.md },
  streakModal: { backgroundColor: c.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, alignItems: "center", minHeight: 430, justifyContent: "center" },
  streakWeek: { width: "100%", flexDirection: "row", justifyContent: "space-between", marginTop: spacing.lg, marginBottom: spacing.md },
  streakWeekDay: { alignItems: "center", gap: 5 }, streakWeekLabel: { color: c.muted, fontSize: 11, textTransform: "capitalize" },
  streakWeekDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }, streakWeekNum: { color: c.onSurface, fontSize: 11 },
  modalClose: { position: "absolute", right: spacing.md, top: spacing.md, padding: spacing.sm },
  modalFlameWrap: { width: 150, height: 144, alignItems: "center", justifyContent: "center" },
  bigFlame: { fontSize: 118 },
  modalNumber: { position: "absolute", top: 53, color: "#FFFFFF", fontSize: 38, fontWeight: "900", textShadowColor: "#7A1E00", textShadowRadius: 5 },
  modalTitle: { color: c.onSurface, fontSize: 23, fontWeight: "900", textAlign: "center" },
  modalSub: { color: c.muted, fontSize: 15, marginTop: spacing.sm },
  continueBtn: { position: "absolute", bottom: spacing.lg, left: spacing.lg, right: spacing.lg, minHeight: 56, borderRadius: radius.pill, backgroundColor: c.onSurface, justifyContent: "center", alignItems: "center" },
  continueText: { color: c.surface, fontSize: 17, fontWeight: "800" },
  calendarModal: { flex: 1, backgroundColor: c.surface, padding: spacing.md, paddingTop: spacing.xl },
  activityModal: { flex: 1, backgroundColor: c.surface },
  activityHero: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden" },
  activityHeroIcon: { width: 50, height: 50, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  activityHeroCopy: { flex: 1 },
  activityEyebrow: { color: c.onBrandPrimary, opacity: 0.78, fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.7 },
  activityHeroTitle: { color: c.onBrandPrimary, fontSize: 22, fontWeight: "900", marginTop: 2 },
  activityHeroDate: { color: c.onBrandPrimary, opacity: 0.8, fontSize: 12, marginTop: 4 },
  activityClose: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center" },
  activityScroll: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  activitySectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  activityChoices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  activityChoice: { width: "47%", minHeight: 62, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderWidth: 1, borderColor: c.border, borderRadius: 18, backgroundColor: c.surfaceSecondary },
  activityChoiceSelected: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  activityChoiceIcon: { width: 36, height: 36, borderRadius: 13, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  activityChoiceIconSelected: { backgroundColor: "rgba(255,255,255,0.18)" },
  activityChoiceLabel: { flex: 1, color: c.onSurface, fontSize: 14, fontWeight: "700" },
  activityChoiceLabelSelected: { color: c.onBrandPrimary },
  activityChoiceSpacer: { width: 18 },
  activityDetailsCard: { backgroundColor: c.surfaceSecondary, borderColor: c.border, borderWidth: 1, borderRadius: 22, padding: spacing.md, gap: spacing.md },
  activityDetailsTitle: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  activityDetailsIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  activityInputRow: { flexDirection: "row", gap: spacing.md },
  activityInputCell: { flex: 1 },
  activityBottom: { paddingHorizontal: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: c.divider, backgroundColor: c.surface },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.lg },
  monthActions: { flexDirection: "row", alignItems: "center" },
  monthArrow: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  weekRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.divider, paddingBottom: spacing.md },
  weekday: { flex: 1, textAlign: "center", color: c.muted, fontSize: 12, textTransform: "lowercase" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap", borderBottomWidth: 1, borderBottomColor: c.divider, paddingBottom: spacing.md },
  calendarDay: { width: "14.2857%", height: 76, alignItems: "center", justifyContent: "flex-start", paddingTop: spacing.sm, gap: 5 },
  dayNumber: { color: c.onSurface, fontSize: 15, fontWeight: "700" },
  todayNumber: { backgroundColor: c.surfaceTertiary, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  dayRings: { width: 32, height: 32, borderRadius: 16, borderWidth: 4, borderColor: c.border, alignItems: "center", justifyContent: "center" },
  dayRingInner: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: c.borderStrong },
  legend: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  legendText: { color: c.muted, fontSize: 12 },
  calendarHint: { color: c.muted, fontSize: 13, marginTop: spacing.lg, textAlign: "center" },
  calCard: { flexDirection: "row", alignItems: "center", gap: spacing.lg, backgroundColor: c.brandPrimary, borderColor: c.brandPrimary, padding: spacing.lg },
  row: { flexDirection: "row", gap: spacing.sm },
  macro: { flex: 1, gap: 6, padding: 12 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  inline: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  waterBtn: { flex: 1, height: 44, borderRadius: radius.pill, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  waterTxt: { color: c.onSurface, fontWeight: "700" },
  mealIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  plus: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
  item: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm, marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: c.divider }, mealShare: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceTertiary },
  chart: { flexDirection: "row", marginTop: spacing.md },
}));
