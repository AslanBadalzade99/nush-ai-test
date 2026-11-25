import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";

import { api } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Card, Header, useText } from "@/src/ui";

const COPY: any = {
  ru: { title: "Разбор недели", period: "Текущий период", comparison: "Те же дни прошлой недели", steps: "Средние шаги в день", activity: "Активность", sessions: "занятий", meals: "Дни с записями еды", calories: "Средние калории в день с записью", protein: "Белок за период", water: "Вода в среднем за день", distance: "Дистанция", weight: "Последний вес", minutes: "минут", no_data: "Продолжайте отмечать еду и активность — здесь появится сравнение.", insight: "Главное наблюдение", steps_up: "Шагов в день стало больше на", steps_down: "Шагов в день стало меньше на", steps_same: "Среднее число шагов почти не изменилось.", logged: "дней внесено", kcal: "ккал", km: "км" },
  en: { title: "Weekly review", period: "Current period", comparison: "Same days last week", steps: "Average steps per day", activity: "Activity", sessions: "sessions", meals: "Days with food logged", calories: "Average calories per logged day", protein: "Protein for the period", water: "Average water per day", distance: "Distance", weight: "Latest weight", minutes: "min", no_data: "Keep logging meals and activity to build a useful comparison.", insight: "Key observation", steps_up: "Daily steps increased by", steps_down: "Daily steps decreased by", steps_same: "Average daily steps stayed about the same.", logged: "days logged", kcal: "kcal", km: "km" },
  az: { title: "Həftəlik icmal", period: "Cari dövr", comparison: "Keçən həftənin eyni günləri", steps: "Gündəlik orta addım", activity: "Fəallıq", sessions: "məşq", meals: "Yemək qeydi olan günlər", calories: "Qeyd günlərində orta kalori", protein: "Dövr üzrə protein", water: "Gündəlik orta su", distance: "Məsafə", weight: "Son çəki", minutes: "dəq", no_data: "Müqayisə yaratmaq üçün yemək və fəallığı qeyd etməyə davam edin.", insight: "Əsas müşahidə", steps_up: "Gündəlik addımlar artıb:", steps_down: "Gündəlik addımlar azalıb:", steps_same: "Gündəlik orta addım sayı demək olar dəyişməyib.", logged: "gün qeyd olunub", kcal: "kkal", km: "km" },
};

export default function WeeklyReport() {
  const { lang } = useI18n();
  const { colors } = useTheme();
  const tx = useText();
  const s = useS();
  const c = COPY[lang] ?? COPY.en;
  const { data, isLoading } = useQuery({ queryKey: ["weekly-report"], queryFn: () => api<any>("/weekly-report") });
  const current = data?.current;
  const previous = data?.previous;
  const delta = (current?.steps_avg ?? 0) - (previous?.steps_avg ?? 0);
  const pct = previous?.steps_avg ? Math.round(Math.abs(delta) / previous.steps_avg * 100) : 0;
  const dateRange = (start: string, end: string) => start && end ? `${start.slice(5).replace("-", ".")}–${end.slice(5).replace("-", ".")}` : "";
  const rows = [
    [c.activity, `${current?.active_sessions ?? 0} ${c.sessions} · ${current?.activity_minutes ?? 0} ${c.minutes} · ${current?.activity_kcal ?? 0} ${c.kcal}`],
    [c.meals, `${current?.meal_days ?? 0} / ${current?.days ?? 0} ${c.logged}`],
    [c.calories, `${current?.kcal_avg ?? 0} ${c.kcal}`],
    [c.protein, `${current?.protein ?? 0} g`],
    [c.water, `${Math.round((current?.water_ml ?? 0) / Math.max(1, current?.days ?? 1))} ml`],
    [c.distance, `${current?.distance_km ?? 0} ${c.km}`],
    ...(data?.weight ? [[c.weight, `${data.weight.weight_kg} kg · ${data.weight.date}`]] : []),
  ];

  return <View style={s.root}>
    <Header title={c.title} onBack={() => router.back()} />
    <View style={{ padding: spacing.md, gap: spacing.md }}>
      {isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : data ? <>
        <Card style={{ gap: spacing.xs }}><Text style={tx.h3}>{c.period}</Text><Text style={tx.body}>{dateRange(data.start, data.end)}</Text><Text style={tx.muted}>{c.comparison}: {dateRange(data.previous_start, data.previous_end)}</Text></Card>
        <Card style={{ gap: spacing.xs, borderColor: colors.info }}><Text style={[tx.h3, { color: colors.info }]}>{c.insight}</Text><Text style={tx.body}>{delta > 0 ? `${c.steps_up} ${pct}%` : delta < 0 ? `${c.steps_down} ${pct}%` : c.steps_same}</Text><Text style={tx.muted}>{current?.steps_avg?.toLocaleString(lang) ?? 0} {lang === "ru" ? "шагов в день" : lang === "az" ? "addım / gün" : "steps per day"} · {previous?.steps_avg?.toLocaleString(lang) ?? 0} {lang === "ru" ? "в прошлый период" : lang === "az" ? "əvvəlki dövrdə" : "in the previous period"}</Text></Card>
        {rows.map(([label, value]) => <Card key={label} style={s.metricRow}><Text style={tx.body}>{label}</Text><Text style={[tx.h3, { textAlign: "right", color: colors.brandPrimary }]}>{value}</Text></Card>)}
      </> : <Card><Text style={tx.muted}>{c.no_data}</Text></Card>}
    </View>
  </View>;
}

const useS = makeStyles((c) => ({ root: { flex: 1, backgroundColor: c.surface }, metricRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md } }));
