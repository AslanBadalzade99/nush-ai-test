import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useI18n } from "@/src/i18n";
import { applyReminders, loadReminders, storeReminders, ReminderKey, Reminders, remindersSupported } from "@/src/reminders";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Header, Ionicons, toast, useText } from "@/src/ui";

const KEYS: ReminderKey[] = ["breakfast", "lunch", "water", "evening"];
const ICON = { breakfast: "sunny-outline", lunch: "restaurant-outline", water: "water-outline", evening: "moon-outline" } as const;
const pad = (n: number) => String(n).padStart(2, "0");

export default function RemindersScreen() {
  const { t, lang } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const [r, setR] = useState<Reminders | null>(null);
  const [perm, setPerm] = useState<{ granted: boolean; canAskAgain: boolean } | null>(null);

  useEffect(() => {
    loadReminders().then(setR);
    if (remindersSupported) Notifications.getPermissionsAsync().then((p) => setPerm({ granted: p.granted, canAskAgain: p.canAskAgain }));
  }, []);

  const ask = async () => {
    const p = await Notifications.requestPermissionsAsync();
    setPerm({ granted: p.granted, canAskAgain: p.canAskAgain });
    return p.granted;
  };

  // Edits are only stored; scheduling happens once on Save (avoids duplicate schedules from fast taps).
  const save = (next: Reminders) => {
    setR(next);
    storeReminders(next);
  };
  const commit = async () => {
    if (!r) return;
    if (remindersSupported && Object.values(r).some((x) => x.enabled) && !perm?.granted && perm?.canAskAgain) await ask();
    await applyReminders(r, lang);
    toast(t.saved);
  };

  const shift = (k: ReminderKey, mins: number) => {
    if (!r) return;
    const total = (r[k].hour * 60 + r[k].minute + mins + 1440) % 1440;
    save({ ...r, [k]: { ...r[k], hour: Math.floor(total / 60), minute: total % 60 } });
  };

  return (
    <View style={s.root}>
      <Header title={t.reminders} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        <Text style={tx.body}>{t.reminders_sub}</Text>
        {!remindersSupported && <Card testID="reminders-web-note"><Text style={tx.body}>{t.reminders_web}</Text></Card>}
        {remindersSupported && perm && !perm.granted && (
          <Card testID="reminders-permission" style={{ gap: spacing.sm }}>
            <Text style={tx.body}>{t.reminders_perm}</Text>
            {perm.canAskAgain
              ? <Btn testID="reminders-allow" title={t.allow} onPress={ask} />
              : <Btn testID="reminders-open-settings" title={t.open_settings} onPress={() => Linking.openSettings()} />}
          </Card>
        )}
        {r && KEYS.map((k) => (
          <Card key={k} testID={`reminder-${k}`} style={{ gap: spacing.sm }}>
            <View style={s.row}>
              <Ionicons name={ICON[k]} size={22} color={colors.brandPrimary} />
              <Text style={[tx.h3, { flex: 1 }]}>{(t as any)[`rem_${k}`]}</Text>
              <Switch testID={`reminder-toggle-${k}`} value={r[k].enabled} onValueChange={(v) => save({ ...r, [k]: { ...r[k], enabled: v } })}
                trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }} />
            </View>
            {r[k].enabled && (
              <View style={s.row}>
                <Pressable testID={`reminder-earlier-${k}`} onPress={() => shift(k, -15)} style={s.step}><Ionicons name="remove" size={20} color={colors.onSurface} /></Pressable>
                <Text testID={`reminder-time-${k}`} style={[tx.h2, { flex: 1, textAlign: "center" }]}>{pad(r[k].hour)}:{pad(r[k].minute)}</Text>
                <Pressable testID={`reminder-later-${k}`} onPress={() => shift(k, 15)} style={s.step}><Ionicons name="add" size={20} color={colors.onSurface} /></Pressable>
              </View>
            )}
          </Card>
        ))}
        <Btn testID="reminders-save" title={t.save} variant="secondary" onPress={commit} />
        <Text style={[tx.muted, { textAlign: "center" }]}>{t.reminders_lang}</Text>
      </ScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  step: { width: 48, height: 44, borderRadius: radius.pill, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
}));
