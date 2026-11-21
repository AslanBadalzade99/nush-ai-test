import { useQuery } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { Platform, Share, Text, View } from "react-native";
import { captureRef } from "react-native-view-shot";

import { api } from "./api";
import { useAuth } from "./auth";
import { useI18n } from "./i18n";
import { makeStyles, radius, spacing, useTheme } from "./theme";
import { Btn, Ionicons, toast } from "./ui";

export function ShareProgressCard({ weight }: { weight: any }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { colors } = useTheme();
  const s = useS();
  const ref = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const weekly = useQuery({ queryKey: ["weekly"], queryFn: () => api<any[]>("/weekly") });
  const days = weekly.data ?? [];
  const logged = days.filter((d) => d.kcal > 0);
  const avg = logged.length ? Math.round(logged.reduce((a, d) => a + d.kcal, 0) / logged.length) : 0;
  const change = weight?.start && weight?.current ? Math.round((weight.current - weight.start) * 10) / 10 : 0;
  const goal = user?.targets?.calories || 1;
  const max = Math.max(goal, ...days.map((d) => d.kcal));

  const share = async () => {
    const text = `${t.ref_share_msg} ${user?.referral_code ?? ""} · ${t.share_text} ${logged.length}/7 · ${avg} ${t.kcal} · ${change > 0 ? "+" : ""}${change} kg — Nush AI`;
    setBusy(true);
    try {
      if (Platform.OS !== "web" && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(ref, { format: "png", quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: t.share_progress });
      } else if (Platform.OS === "web" && !(navigator as any).share) {
        await navigator.clipboard.writeText(text);
        toast(t.copied);
      } else await Share.share({ message: text });
    } catch {
      toast(t.error);
    } finally { setBusy(false); }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View ref={ref} collapsable={false} style={s.card} testID="share-card">
        <View style={s.row}>
          <View style={s.logo}><Ionicons name="leaf" size={18} color={colors.onBrandSecondary} /></View>
          <Text style={s.brand}>Nush AI</Text>
          <View style={{ flex: 1 }} />
          <Text style={s.small}>{t.my_week}</Text>
        </View>
        <View style={s.chart}>
          {days.map((d) => (
            <View key={d.date} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <View style={{ height: 70, justifyContent: "flex-end" }}>
                <View style={{ width: 14, borderRadius: 5, height: Math.max(4, (d.kcal / max) * 70), backgroundColor: colors.brandSecondary, opacity: d.kcal ? 1 : 0.3 }} />
              </View>
              <Text style={s.small}>{d.date.slice(8)}</Text>
            </View>
          ))}
        </View>
        <View style={s.row}>
          {[[`${logged.length}/7`, t.days_logged], [`${avg}`, `${t.kcal} / ${t.day.toLowerCase()}`], [`${change > 0 ? "+" : ""}${change} kg`, t.weight]].map(([v, l]) => (
            <View key={l} style={{ flex: 1 }}><Text style={s.big}>{v}</Text><Text style={s.small}>{l}</Text></View>
          ))}
        </View>
        <Text style={s.small}>nush.az · {t.ref_code_label}: {user?.referral_code}</Text>
      </View>
      <Btn testID="share-progress-button" title={t.share_progress} icon="share-social" variant="secondary" loading={busy} onPress={share} />
    </View>
  );
}

const useS = makeStyles((c) => ({
  card: { backgroundColor: c.brandPrimary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  logo: { width: 30, height: 30, borderRadius: 9, backgroundColor: c.brandSecondary, alignItems: "center", justifyContent: "center" },
  brand: { color: c.onBrandPrimary, fontSize: 18, fontWeight: "900" },
  chart: { flexDirection: "row" },
  big: { color: c.onBrandPrimary, fontSize: 22, fontWeight: "800" },
  small: { color: c.onBrandPrimary, opacity: 0.8, fontSize: 12 },
}));
