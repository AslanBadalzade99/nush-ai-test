import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Share, Text, View } from "react-native";

import { api, ApiError } from "./api";
import { useAuth } from "./auth";
import { useI18n } from "./i18n";
import { queryClient } from "./query-client";
import { spacing, useTheme } from "./theme";
import { Btn, Card, Field, toast, useText } from "./ui";

export function ReferralCard() {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const { colors } = useTheme();
  const tx = useText();
  const q = useQuery({ queryKey: ["referral"], queryFn: () => api("/referral") });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const d = q.data;
  const boosted = d?.boost_until && new Date(d.boost_until) > new Date();

  const redeem = async () => {
    setBusy(true);
    try {
      await api("/referral/redeem", { body: { code } });
      toast(t.ref_success); setCode("");
      q.refetch(); refresh(); queryClient.invalidateQueries({ queryKey: ["sub"] });
    } catch (e) {
      const m: Record<string, string> = { INVALID_CODE: t.ref_invalid, OWN_CODE: t.ref_own, ALREADY_REDEEMED: t.ref_used, NOT_NEW_USER: t.ref_old };
      toast((e instanceof ApiError && m[e.detail]) || t.error);
    } finally { setBusy(false); }
  };

  return (
    <Card testID="referral-card" style={{ gap: spacing.sm }}>
      <Text style={tx.h3}>{t.ref_title}</Text>
      <Text style={tx.body}>{t.ref_sub}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text testID="referral-code" style={[tx.big, { color: colors.brandPrimary, flex: 1, letterSpacing: 3 }]}>{d?.code ?? "—"}</Text>
        <Btn testID="referral-share" title={t.ref_share} icon="share-social" variant="ghost"
          onPress={() => Share.share({ message: `${t.ref_share_msg} ${d?.code} — https://nush.az` })} />
      </View>
      <Text style={tx.muted}>{t.ref_invited}: {d?.invited ?? 0}{boosted ? ` · ${t.ref_boost_until} ${d.boost_until.slice(0, 10)}` : ""}</Text>
      {d && !d.redeemed && (
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}><Field testID="referral-input" placeholder={t.ref_enter} autoCapitalize="characters" value={code} onChangeText={setCode} /></View>
          <Btn testID="referral-redeem" title={t.add} loading={busy} disabled={code.trim().length < 4} onPress={redeem} />
        </View>
      )}
      <Text style={tx.muted}>{t.ref_note}</Text>
    </Card>
  );
}
