import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { localizePieceUnit, useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Card, Header, Ionicons, useText } from "@/src/ui";

const GROUPS = ["meat", "dairy", "vegetables", "fruits", "grains", "other"];

export default function Shopping() {
  const { t, lang } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const q = useQuery({ queryKey: ["shopping"], queryFn: () => api("/shopping-lists/latest") });
  const toggle = async (id: string) => queryClient.setQueryData(["shopping"], await api(`/shopping-lists/${q.data.id}/toggle/${id}`, { method: "POST" }));
  const items: any[] = q.data?.items ?? [];

  return (
    <View style={s.root}>
      <Header title={t.shopping_list} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        {!items.length && <Text testID="shopping-empty" style={tx.muted}>{t.premium_required} — {t.plans_title}</Text>}
        {GROUPS.map((g) => {
          const list = items.filter((i) => (GROUPS.includes(i.category) ? i.category : "other") === g);
          if (!list.length) return null;
          return (
            <Card key={g} style={{ gap: 4 }}>
              <Text style={tx.h3}>{(t as any)[`sh_${g}`]}</Text>
              {list.map((i) => (
                <Pressable key={i.id} testID={`shop-item-${i.id}`} onPress={() => toggle(i.id)} style={s.row}>
                  <Ionicons name={i.checked ? "checkbox" : "square-outline"} size={22} color={colors.brandPrimary} />
                  <Text style={[tx.body, { flex: 1 }, i.checked && { textDecorationLine: "line-through", color: colors.muted }]}>{i.name}</Text>
                  <Text style={tx.muted} numberOfLines={1}>{localizePieceUnit(i.qty, lang)}</Text>
                </Pressable>
              ))}
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
}));
