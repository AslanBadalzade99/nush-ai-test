import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, router } from "expo-router";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { api, todayBaku } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Bar, Card, Header, Ring, useText } from "@/src/ui";

export default function NutritionScore() {
  const { date = todayBaku() } = useLocalSearchParams<{ date?: string }>(); const { lang } = useI18n(); const { colors } = useTheme(); const tx = useText(); const s = useS();
  const score = useQuery({ queryKey: ["nutrition-score", date], queryFn: () => api<any>(`/nutrition-score?date=${date}`) });
  return <ScrollView style={s.root} contentContainerStyle={s.content}><Header title={lang === "ru" ? "Оценка питания" : "Nutrition score"} onBack={() => router.back()} />{score.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : <>{<Card style={s.hero}><Ring size={150} stroke={14} progress={(score.data?.score ?? 0) / 100} color={colors.success} track={colors.surfaceTertiary}><Text style={s.big}>{score.data?.score ?? 0}</Text></Ring><Text style={tx.h2}>{score.data?.grade}</Text><Text style={tx.muted}>{date}</Text></Card>}<Card style={s.card}><Text style={tx.h3}>{lang === "ru" ? "Что повлияло" : "What contributed"}</Text>{(score.data?.breakdown ?? []).map((item: any) => <View key={item.key} style={s.row}><View style={s.rowTop}><Text style={tx.body}>{item.label}</Text><Text style={tx.body}>{item.value}%</Text></View><Bar progress={item.value / 100} color={item.key === "protein" ? colors.protein : item.key === "fibre" ? colors.brandSecondary : colors.carbs} /></View>)}</Card><Card style={s.card}><Text style={tx.h3}>{lang === "ru" ? "Итоги дня" : "Day totals"}</Text><Text style={tx.body}>{Math.round(score.data?.totals?.kcal ?? 0)} kcal · P {Math.round(score.data?.totals?.protein ?? 0)} g · C {Math.round(score.data?.totals?.carbs ?? 0)} g · F {Math.round(score.data?.totals?.fat ?? 0)} g</Text>{(score.data?.contributors ?? []).map((item: string) => <Text key={item} style={tx.muted}>• {item}</Text>)}</Card></>}</ScrollView>;
}
const useS = makeStyles((c) => ({ root: { flex: 1, backgroundColor: c.surface }, content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }, hero: { alignItems: "center", gap: spacing.sm, borderColor: c.success }, big: { color: c.onSurface, fontSize: 34, fontWeight: "900" }, card: { gap: spacing.md }, row: { gap: 6 }, rowTop: { flexDirection: "row", justifyContent: "space-between" } }));
