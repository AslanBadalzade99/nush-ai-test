import { LinearGradient } from "expo-linear-gradient";
import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Lang, setGuestLang, useI18n } from "@/src/i18n";
import { NushMascot } from "@/src/mascot";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Chip, Field, Ionicons, toast } from "@/src/ui";

export default function Login() {
  const { t, lang } = useI18n();
  const { login, register, googleLogin, telegramLogin, appleLogin } = useAuth();
  const insets = useSafeAreaInsets();
  const s = useS();
  const { colors } = useTheme();
  const [mode, setMode] = useState<"welcome" | "login" | "register">("welcome");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [telegramSdkReady, setTelegramSdkReady] = useState(Platform.OS !== "web");
  const [welcomeSlide, setWelcomeSlide] = useState(0);

  useEffect(() => {
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
    if (Platform.OS !== "web") return;
    const existing = (window as any).Telegram?.WebApp;
    if (existing) {
      existing.ready?.();
      setTelegramSdkReady(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onload = () => {
      (window as any).Telegram?.WebApp?.ready?.();
      setTelegramSdkReady(true);
    };
    script.onerror = () => setTelegramSdkReady(true);
    document.head.appendChild(script);
    return () => script.remove();
  }, []);

  const signInTelegram = async () => {
    const miniApp = Platform.OS === "web" ? (window as any).Telegram?.WebApp : null;
    if (!miniApp?.initData) return toast(t.telegram_open);
    try {
      miniApp.ready?.();
      await telegramLogin(miniApp.initData);
    } catch (e) {
      toast(e instanceof ApiError && e.detail.includes("not configured") ? t.telegram_setup : t.error);
    }
  };

  const signInApple = async () => {
    try {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(24));
      const nonce = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      const credential = await AppleAuthentication.signInAsync({ nonce, requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      if (!credential.identityToken) throw new Error("Apple did not return an identity token");
      const name = credential.fullName ? AppleAuthentication.formatFullName(credential.fullName) : "";
      await appleLogin(credential.identityToken, name, nonce);
    } catch (e) {
      if ((e as any)?.code !== "ERR_REQUEST_CANCELED") toast(e instanceof ApiError && e.status ? e.detail : t.error);
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register(email.trim(), password, name.trim());
    } catch (e) {
      toast(e instanceof ApiError && e.status ? e.detail : t.network);
    } finally {
      setBusy(false);
    }
  };

  const langs = (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {(["az", "ru", "en"] as Lang[]).map((l) => (
        <Chip key={l} testID={`lang-${l}`} label={l.toUpperCase()} active={lang === l} onPress={() => setGuestLang(l)} />
      ))}
    </View>
  );

  const introSlides = [
    { icon: "scan-outline", title: t.intro_scan, description: t.intro_scan_sub },
    { icon: "book-outline", title: t.intro_diary, description: t.intro_diary_sub },
    { icon: "analytics-outline", title: t.intro_goals, description: t.intro_goals_sub },
  ] as const;
  const activeSlide = introSlides[welcomeSlide];

  if (mode === "welcome")
    return (
      <View style={s.root}>
        <LinearGradient colors={[colors.brandPrimary, colors.surface]} locations={[0, 0.75]} style={{ position: "absolute", inset: 0 } as any} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: spacing.lg, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }}>
          {langs}
          <View style={{ flex: 1, justifyContent: "center", gap: spacing.md, paddingVertical: spacing.xl }}>
            <View style={s.logo}><NushMascot size={58} /></View>
            <Text testID="brand-name" style={s.brand}>Nush AI</Text>
            <View style={s.hero}>
              <View style={s.heroGlow} />
              <View style={s.heroIconWrap}>
                <Ionicons name={activeSlide.icon} size={64} color={colors.brandPrimary} />
              </View>
              <View style={s.heroBadge}><Ionicons name="sparkles-outline" size={15} color={colors.onBrandPrimary} /><Text style={s.heroBadgeText}>Nush AI</Text></View>
            </View>
            <Text style={s.tagline}>{activeSlide.title}</Text>
            <Text style={s.sub}>{activeSlide.description}</Text>
            <View style={s.pager} accessibilityRole="tablist">
              {introSlides.map((slide, index) => (
                <Pressable key={slide.title} testID={`welcome-slide-${index}`} accessibilityRole="tab" accessibilityState={{ selected: welcomeSlide === index }} accessibilityLabel={`${index + 1} / ${introSlides.length}`} onPress={() => setWelcomeSlide(index)} style={[s.pagerDot, welcomeSlide === index && s.pagerDotActive]} />
              ))}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Btn testID="telegram-login-button" title={t.telegram} icon="paper-plane" variant="secondary" loading={!telegramSdkReady} onPress={signInTelegram} />
            <Btn testID="welcome-start-button" title={welcomeSlide === introSlides.length - 1 ? t.start : t.next} variant="secondary" onPress={() => welcomeSlide < introSlides.length - 1 ? setWelcomeSlide(welcomeSlide + 1) : setMode("register")} />
            <Btn testID="welcome-login-button" title={t.login} variant="ghost" onPress={() => setMode("login")} />
          </View>
        </ScrollView>
      </View>
    );

  return (
    <KeyboardAwareScrollView style={s.root} bottomOffset={24} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg, gap: spacing.md }}>
      <Pressable testID="auth-back-button" onPress={() => setMode("welcome")} style={{ width: 44, height: 44, justifyContent: "center" }}>
        <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
      </Pressable>
      <Text style={s.title}>{mode === "login" ? t.login : t.register}</Text>
      {mode === "register" ? <Field testID="auth-name-input" label={t.name} value={name} onChangeText={setName} /> : null}
      <Field testID="auth-email-input" label={t.email} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field testID="auth-password-input" label={t.password} value={password} onChangeText={setPassword} secureTextEntry />
      <Btn testID="auth-submit-button" title={mode === "login" ? t.login : t.register} loading={busy} disabled={!email || password.length < 6} onPress={submit} />
      <Btn testID="google-login-button" title={t.google} icon="logo-google" variant="ghost" onPress={() => googleLogin().catch(() => toast(t.error))} />
      {appleAvailable ? <AppleAuthentication.AppleAuthenticationButton testID="apple-login-button" buttonType={mode === "login" ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN : AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={12} style={{ height: 48, width: "100%" }} onPress={signInApple} /> : null}
      <Btn testID="telegram-login-button" title={t.telegram} icon="paper-plane" variant="ghost" loading={!telegramSdkReady} onPress={signInTelegram} />
      <Pressable testID="auth-switch-mode" onPress={() => setMode(mode === "login" ? "register" : "login")} style={{ padding: spacing.sm, alignItems: "center" }}>
        <Text style={s.link}>{mode === "login" ? t.no_account : t.have_account}</Text>
      </Pressable>
      <Text style={s.disclaimer}>{t.medical_disclaimer}</Text>
    </KeyboardAwareScrollView>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  logo: { width: 92, height: 92, borderRadius: 30, backgroundColor: c.surfaceSecondary, alignItems: "center", justifyContent: "center" },
  brand: { fontSize: 44, fontWeight: "900", color: c.onBrand, letterSpacing: -1.5 },
  hero: { height: 190, alignItems: "center", justifyContent: "center", marginVertical: spacing.xs },
  heroGlow: { position: "absolute", width: 176, height: 176, borderRadius: 88, backgroundColor: c.brandTertiary },
  heroIconWrap: { width: 142, height: 142, borderRadius: 48, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
  heroBadge: { position: "absolute", right: "18%", bottom: 15, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: c.brandPrimary },
  heroBadgeText: { color: c.onBrandPrimary, fontSize: 12, fontWeight: "800" },
  tagline: { fontSize: 24, fontWeight: "800", color: c.onSurface, lineHeight: 30, textAlign: "center" },
  sub: { fontSize: 16, color: c.onSurfaceTertiary, lineHeight: 23, textAlign: "center", minHeight: 48 },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.sm },
  pagerDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: c.borderStrong },
  pagerDotActive: { width: 24, backgroundColor: c.brandPrimary },
  title: { fontSize: 30, fontWeight: "800", color: c.onSurface },
  link: { color: c.brandPrimary, fontWeight: "700", fontSize: 15 },
  disclaimer: { fontSize: 12, color: c.muted, textAlign: "center" },
}));
