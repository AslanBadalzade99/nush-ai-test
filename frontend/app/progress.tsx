import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, todayBaku } from "@/src/api";
import { useAuth } from "@/src/auth";
import { refreshDiary } from "@/src/data";
import { useI18n } from "@/src/i18n";
import { ShareProgressCard } from "@/src/share-card";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Bar, Btn, Card, Chip, Field, Header, toast, useText, Wrap } from "@/src/ui";
import { storage } from "@/src/utils/storage";

export default function Progress() {
  const { t, lang } = useI18n();
  const { refresh } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const q = useQuery({ queryKey: ["weight"], queryFn: () => api("/weight") });
  const [w, setW] = useState("");
  const [waist, setWaist] = useState("");
  const [range, setRange] = useState(30);
  const [trackWeight, setTrackWeight] = useState(true);
  useEffect(() => { void storage.getItem("track_weight", true).then((value) => setTrackWeight(value ?? true)); }, []);
  const toggleWeightTracking = (value: boolean) => { setTrackWeight(value); void storage.setItem("track_weight", value); };
  const d = q.data;
  const logs: any[] = d?.logs ?? [];
  const startDate = new Date(`${todayBaku()}T00:00:00Z`);
  startDate.setUTCDate(startDate.getUTCDate() - range + 1);
  const rangeStart = startDate.toISOString().slice(0, 10);
  const visibleLogs = logs.filter((l) => l.date >= rangeStart).slice(-range);
  const change = visibleLogs.length > 1 ? visibleLogs[visibleLogs.length - 1].weight_kg - visibleLogs[0].weight_kg : null;
  const min = Math.min(...visibleLogs.map((l) => l.weight_kg), d?.target ?? 999) - 1;
  const max = Math.max(...visibleLogs.map((l) => l.weight_kg), d?.target ?? 0) + 1;

  const save = async () => {
    try {
      await api("/weight", { body: { weight_kg: +w, waist_cm: +waist || null } });
      setW(""); setWaist(""); q.refetch(); refresh(); refreshDiary(); toast(t.saved);
    } catch { toast(t.error); }
  };

  return (
    <View style={s.root}>
      <Header title={t.progress} onBack={() => router.back()} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        <Card style={s.toggleCard}><View style={s.between}><View style={{ flex: 1, gap: 3 }}><Text style={tx.h3}>{lang === "ru" ? "Отслеживать вес" : lang === "az" ? "Çəkini izləmək" : "Track weight"}</Text><Text style={tx.muted}>{trackWeight ? (lang === "ru" ? "Напоминания включены" : "Weight reminders are enabled") : (lang === "ru" ? "Вес и напоминания отключены" : "Weight tracking and reminders are off")}</Text></View><Switch testID="track-weight-toggle" value={trackWeight} onValueChange={toggleWeightTracking} /></View></Card>
        {trackWeight ? <View style={s.row}>
          {[[t.start_w, d?.start, "w-start"], [t.current_weight, d?.current, "w-current"], [t.target, d?.target, "w-target"]].map(([k, v, id]) => (
            <Card key={id as string} style={s.stat}><Text style={tx.muted}>{k}</Text><Text testID={id as string} style={tx.h2}>{v ?? "—"}</Text></Card>
          ))}
        </View> : null}
        {trackWeight ? <><Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.goal_progress}: <Text testID="goal-progress-pct">{d?.progress_pct ?? 0}%</Text></Text>
          <Bar progress={(d?.progress_pct ?? 0) / 100} color={colors.brandPrimary} />
          <Text style={tx.muted}>{t.weekly_avg}: {d?.weekly_avg ?? "—"} kg</Text>
          <Text style={tx.body}>{t.positive_fb}</Text>
        </Card>
        <Card style={{ gap: spacing.sm }}>
          <View style={s.between}><Text style={tx.h3}>{t.weight_change}</Text><Text style={tx.h3}>{change == null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)} kg`}</Text></View>
          <Text style={tx.muted}>{change == null ? t.weight_need_two : `${t.weight_change_note} · ${range} ${t.days_short}`}</Text>
          <Wrap>{[7, 30, 90].map((n) => <Chip key={n} testID={`weight-range-${n}`} label={`${n} ${t.days_short}`} active={range === n} onPress={() => setRange(n)} />)}</Wrap>
        </Card></> : null}
        {trackWeight ? <Card>
          <View style={s.chart}>
            {visibleLogs.map((l) => (
              <View key={l.date} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
                <View style={{ width: "60%", minWidth: 4, maxWidth: 16, borderRadius: 4, height: ((l.weight_kg - min) / (max - min)) * 120 + 4, backgroundColor: colors.brandPrimary }} />
              </View>
            ))}
          </View>
          <Text style={tx.muted}>{visibleLogs[0]?.date ?? "—"} → {visibleLogs[visibleLogs.length - 1]?.date ?? "—"}</Text>
        </Card> : null}
        {trackWeight ? <ShareProgressCard weight={d} /> : null}
        {trackWeight ? <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.add_weight}</Text>
          <Field testID="weight-input" label={t.weight} keyboardType="decimal-pad" value={w} onChangeText={setW} />
          <Field testID="waist-input" label={t.waist} keyboardType="decimal-pad" value={waist} onChangeText={setWaist} />
          <Btn testID="weight-save" title={t.save} disabled={!(+w >= 30)} onPress={save} />
        </Card> : null}
        {trackWeight ? [...logs].reverse().slice(0, 10).map((l) => (
          <View key={l.date} style={s.logRow}><Text style={tx.body}>{l.date}</Text><Text style={tx.h3}>{l.weight_kg} kg{l.waist_cm ? ` · ${l.waist_cm} cm` : ""}</Text></View>
        )) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  row: { flexDirection: "row", gap: spacing.sm },
  stat: { flex: 1, padding: 12 },
  chart: { flexDirection: "row", height: 130, alignItems: "flex-end", marginBottom: spacing.sm },
  logRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: c.divider },
  toggleCard: { gap: spacing.sm },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
}));
