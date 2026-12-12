import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, Share, Text, View, type ImageStyle } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useSubscription } from "@/src/revenuecat";
import { ReferralCard } from "@/src/referral";
import { applyReminders, hasSavedReminders, loadReminders } from "@/src/reminders";
import { refreshDiary } from "@/src/data";
import { Lang, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, setColorScheme, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Chip, Field, Header, Ionicons, toast, useText, Wrap } from "@/src/ui";

export default function Profile() {
  const { t, lang } = useI18n();
  const { user, setUser, logout, refresh } = useAuth();
  const { colors, preference } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const { isSubscribed, activeEntitlement } = useSubscription();
  const tg = user?.targets ?? {};
  const [edit, setEdit] = useState<any>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [fb, setFb] = useState("");
  const [savingPhoto, setSavingPhoto] = useState(false);
  const p = user?.profile ?? {};

  const setLang = async (l: Lang) => { await api("/language", { method: "PUT", body: { language: l } }); setUser({ ...user!, language: l }); refreshDiary(); if (await hasSavedReminders()) applyReminders(await loadReminders(), l).catch(() => {}); };
  const saveTargets = async () => {
    try {
      const r = await api("/targets", { method: "PUT", body: Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, +(v as any)])) });
      setUser({ ...user!, targets: r }); setEdit(null); toast(t.saved);
    } catch { toast(t.error); }
  };
  const exportData = async () => {
    const d = await api("/account/export");
    const json = JSON.stringify(d, null, 2);
    if (Platform.OS === "web") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = "nush-data.json"; a.click();
    } else await Share.share({ message: json });
  };
  const del = async () => {
    try { await api("/account", { method: "DELETE" }); await logout(); } catch { toast(t.error); }
  };
  const sendFb = async () => { if (fb.trim().length < 3) return; await api("/feedback", { body: { message: fb } }); setFb(""); toast(t.feedback_sent); };
  const changePhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return toast(t.photo_permission);
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (result.canceled || !result.assets[0]) return;
      setSavingPhoto(true);
      const image = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 512, height: 512 } }], { compress: 0.68, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      if (!image.base64) throw new Error("Photo encoding failed");
      const updated = await api<any>("/profile/avatar", { method: "PUT", body: { image_base64: image.base64 } });
      setUser({ ...user!, ...updated });
      toast(t.photo_saved);
    } catch { toast(t.error); }
    finally { setSavingPhoto(false); }
  };
  const row = (icon: string, label: string, onPress: () => void, id: string) => (
    <Pressable testID={id} onPress={onPress} style={s.row}>
      <Ionicons name={icon as any} size={20} color={colors.brandPrimary} />
      <Text style={[tx.body, { flex: 1 }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );

  return (
    <View style={s.root}>
      <Header title={t.profile} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: (usesNativeTabs ? insets.bottom : 0) + spacing.lg }}>
        <Card style={s.userCard}>
          <View style={{ alignItems: "center", gap: spacing.xs }}>
            <View style={s.avatar}>{user?.picture ? <Image source={{ uri: user.picture }} style={s.avatarImage as ImageStyle} resizeMode="cover" /> : <Text style={s.avatarTxt}>{(p.name || "N")[0]}</Text>}</View>
            <Pressable testID="profile-change-photo" accessibilityRole="button" onPress={changePhoto} disabled={savingPhoto} style={s.photoButton}>
              {savingPhoto ? <ActivityIndicator size="small" color={colors.brandPrimary} /> : <Ionicons name="camera-outline" size={16} color={colors.brandPrimary} />}
              <Text style={[tx.muted, { color: colors.brandPrimary }]}>{savingPhoto ? t.saving_photo : t.change_photo}</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1 }}>
            <Text testID="profile-name" style={tx.h2}>{p.name}</Text>
            <Text style={tx.muted}>{user?.email}</Text>
            <Text style={tx.muted}>{p.age} · {p.height_cm} cm · {p.weight_kg} kg → {p.target_weight_kg} kg</Text>
          </View>
        </Card>
        <Pressable testID="profile-subscription-card" onPress={() => router.push("/paywall")}>
          <Card style={{ backgroundColor: isSubscribed ? colors.brandPrimary : colors.brandSecondary, borderWidth: 0 }}>
            <Text style={[tx.h3, { color: isSubscribed ? colors.onBrandPrimary : colors.onBrandSecondary }]}>
              {isSubscribed ? `${t.premium_active}${activeEntitlement?.expirationDate ? ` · ${t.until} ${activeEntitlement.expirationDate.slice(0, 10)}` : ""}` : `${t.free} → ${t.upgrade} ★`}
            </Text>
          </Card>
        </Pressable>
        <ReferralCard />
        <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.targets}</Text>
          {edit ? (
            <>
              {[["calories", t.calories], ["protein_g", t.protein], ["carbs_g", t.carbs], ["fat_g", t.fat], ["water_ml", `${t.water} (ml)`]].map(([k, l]) => (
                <Field key={k} testID={`target-${k}`} label={l} keyboardType="number-pad" value={String(edit[k])} onChangeText={(v) => setEdit({ ...edit, [k]: v })} />
              ))}
              <Btn testID="targets-save" title={t.save} onPress={saveTargets} />
            </>
          ) : (
            <Pressable testID="targets-edit" onPress={() => setEdit({ calories: tg.calories, protein_g: tg.protein_g, carbs_g: tg.carbs_g, fat_g: tg.fat_g, water_ml: tg.water_ml })}>
              <Text style={tx.body}>{tg.calories} {t.kcal} · P{tg.protein_g} C{tg.carbs_g} F{tg.fat_g} · {t.water} {tg.water_ml} ml</Text>
              <Text style={tx.muted}>{t.bmi} {tg.bmi} · BMR {tg.bmr} · TDEE {tg.tdee} — {t.estimated} ✎</Text>
            </Pressable>
          )}
        </Card>
        <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.language}</Text>
          <Wrap>{(["az", "ru", "en", "es", "fr", "de", "it", "tr", "ar", "pl"] as Lang[]).map((l) => <Chip key={l} testID={`profile-lang-${l}`} label={{ az: "Azərbaycanca", ru: "Русский", en: "English", es: "Español", fr: "Français", de: "Deutsch", it: "Italiano", tr: "Türkçe", ar: "العربية", pl: "Polski" }[l] || l} active={user?.language === l} onPress={() => setLang(l)} />)}</Wrap>
          <Text style={tx.h3}>{t.dark_mode}</Text>
          <Wrap>{([["system", null], ["light", "light"], ["dark", "dark"]] as const).map(([k, v]) => <Chip key={k} testID={`theme-${k}`} label={t[k]} active={preference === (v ?? "system")} onPress={() => setColorScheme(v)} />)}</Wrap>
        </Card>
        <Card style={{ paddingVertical: 4 }}>
          {row("create-outline", t.edit_profile, () => router.push("/edit-profile"), "profile-edit")}
          {row("trending-down", t.progress, () => router.push("/progress"), "profile-progress")}
          {row("chatbubbles-outline", t.assistant, () => router.push("/assistant"), "profile-assistant")}
          {row("notifications-outline", t.reminders, () => router.push("/reminders"), "profile-reminders")}
          {row("book-outline", t.recipe_library, () => router.push("/recipes"), "profile-recipes")}
          {row("link-outline", lang === "ru" ? "Импортировать рецепт" : "Import recipe", () => router.push("/recipe-import"), "profile-recipe-import")}
          {row("sparkles-outline", lang === "ru" ? "Что нового?" : lang === "az" ? "Nə yenidir?" : "What’s new?", () => router.push("/whats-new"), "profile-whats-new")}
          {row("cart-outline", t.shopping_list, () => router.push("/shopping"), "profile-shopping")}
          {row("download-outline", t.export_data, () => exportData().catch(() => toast(t.error)), "profile-export")}
          {row("document-text-outline", t.privacy, () => WebBrowser.openBrowserAsync("https://nush.az/privacy"), "profile-privacy")}
          {row("reader-outline", t.terms, () => WebBrowser.openBrowserAsync("https://nush.az/terms"), "profile-terms")}
        </Card>
        <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{t.support}</Text>
          <Field testID="feedback-input" value={fb} onChangeText={setFb} multiline placeholder="..." />
          <Btn testID="feedback-send" title={t.send} variant="ghost" onPress={sendFb} />
        </Card>
        <Btn testID="logout-button" title={t.logout} variant="ghost" icon="log-out-outline" onPress={logout} />
        {confirmDel ? (
          <Card testID="delete-confirm" style={{ gap: spacing.sm }}>
            <Text style={tx.body}>{t.delete_confirm}</Text>
            <Btn testID="delete-confirm-yes" title={t.delete_account} variant="danger" onPress={del} />
            <Btn testID="delete-confirm-no" title={t.cancel} variant="ghost" onPress={() => setConfirmDel(false)} />
          </Card>
        ) : <Btn testID="delete-account-button" title={t.delete_account} variant="danger" onPress={() => setConfirmDel(true)} />}
        <Text style={[tx.muted, { textAlign: "center" }]} onPress={refresh}>{t.medical_disclaimer}</Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  userCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 2, borderColor: c.brandPrimary },
  avatarImage: { width: "100%", height: "100%" },
  avatarTxt: { fontSize: 24, fontWeight: "800", color: c.onBrandTertiary },
  photoButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.divider },
}));
