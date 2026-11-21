import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useI18n } from "@/src/i18n";
import { isTestStore, useSubscription } from "@/src/revenuecat";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Header, Ionicons, toast, useText } from "@/src/ui";

export default function Paywall() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const { offerings, isSubscribed, activeEntitlement, identityReady, identityError, isLoading, purchase, restore, isPurchasing, isRestoring } = useSubscription();
  const pkgs = offerings?.current?.availablePackages ?? [];
  const [selId, setSelId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const sel = pkgs.find((p) => p.identifier === selId) ?? pkgs.find((p) => p.packageType === "ANNUAL") ?? pkgs[0];

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const doBuy = async (pkg: PurchasesPackage) => {
    setConfirm(false);
    try {
      const info = await purchase(pkg);
      if (info.entitlements.active.pro) { toast(t.premium_active); close(); }
    } catch (e: any) {
      if (e?.userCancelled) return;
      toast(e?.message === "identity_not_ready" ? t.identity_error : e?.message || t.error);
    }
  };
  const doRestore = async () => {
    try {
      const info = await restore();
      toast(info.entitlements.active.pro ? t.premium_active : t.no_purchases);
    } catch (e: any) { toast(e?.message || t.error); }
  };
  const periodLabel = (p: PurchasesPackage) => (p.packageType === "ANNUAL" ? t.annual : p.packageType === "MONTHLY" ? t.monthly : p.product.title);

  return (
    <View style={s.root}>
      <Header title={t.paywall_title} onBack={close} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        <Card style={{ backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary, gap: spacing.sm }}>
          {[t.pw1, t.pw2, t.pw3, t.pw4].map((x) => (
            <View key={x} style={s.feat}><Ionicons name="checkmark-circle" size={20} color={colors.brandSecondary} /><Text style={{ color: colors.onBrandPrimary, fontSize: 15, flex: 1 }}>{x}</Text></View>
          ))}
        </Card>
        {identityError ? <Card testID="identity-error"><Text style={[tx.body, { color: colors.error }]}>{t.identity_error}</Text></Card> : null}
        {isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : isSubscribed ? (
          <Card testID="premium-status" style={{ gap: spacing.sm }}>
            <Text style={tx.h2}>{t.premium_active}</Text>
            {activeEntitlement?.expirationDate ? <Text style={tx.muted}>{activeEntitlement.willRenew ? t.renews : t.until} {activeEntitlement.expirationDate.slice(0, 10)}</Text> : null}
            <Text style={tx.muted}>{t.manage_in_store}</Text>
          </Card>
        ) : pkgs.length === 0 ? (
          <Card testID="offerings-unavailable"><Text style={tx.body}>{t.subs_unavailable}</Text></Card>
        ) : (
          <>
            {pkgs.map((p) => {
              const intro = p.product.introPrice;
              return (
                <Pressable key={p.identifier} testID={`plan-${p.packageType.toLowerCase()}`} onPress={() => setSelId(p.identifier)} style={[s.plan, sel?.identifier === p.identifier && s.planActive]}>
                  <View style={{ flex: 1 }}>
                    <Text style={tx.h3}>{periodLabel(p)}</Text>
                    {intro ? <Text style={[tx.muted, { color: colors.brandPrimary }]}>{intro.price === 0 ? `${intro.periodNumberOfUnits} ${t.free_trial_unit}` : intro.priceString}</Text> : null}
                    {p.packageType === "ANNUAL" && p.product.pricePerMonthString ? <Text style={tx.muted}>{p.product.pricePerMonthString} / {t.monthly.toLowerCase()}</Text> : null}
                  </View>
                  <Text style={tx.h2}>{p.product.priceString}</Text>
                </Pressable>
              );
            })}
            <Btn testID="subscribe-button" title={t.subscribe} loading={isPurchasing} disabled={!identityReady || !sel}
              onPress={() => (isTestStore ? setConfirm(true) : sel && doBuy(sel))} />
          </>
        )}
        <Btn testID="restore-button" title={t.restore} variant="ghost" loading={isRestoring} onPress={doRestore} />
        <Text style={[tx.muted, { textAlign: "center" }]}>{t.renew_terms}</Text>
        {isTestStore ? <Text testID="test-store-note" style={[tx.muted, { textAlign: "center", color: colors.warning }]}>{t.mock_note}</Text> : null}
      </ScrollView>
      <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => setConfirm(false)}>
        <View style={s.backdrop}>
          <Card testID="purchase-confirm-modal" style={{ gap: spacing.md, width: "100%", maxWidth: 400 }}>
            <Text style={tx.h2}>{t.subscribe}: {sel && periodLabel(sel)} · {sel?.product.priceString}</Text>
            <Text style={tx.body}>{t.mock_note}</Text>
            <Btn testID="purchase-confirm-yes" title={t.subscribe} onPress={() => sel && doBuy(sel)} />
            <Btn testID="purchase-confirm-no" title={t.cancel} variant="ghost" onPress={() => setConfirm(false)} />
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  feat: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  plan: { flexDirection: "row", alignItems: "center", padding: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: c.border, backgroundColor: c.surfaceSecondary },
  planActive: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
}));
