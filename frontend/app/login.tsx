import { LinearGradient } from "expo-linear-gradient";
import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, View, useWindowDimensions, type ImageStyle, type ScrollViewInstance } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Lang, setGuestLang, useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";
import { Btn, Chip, Field, Ionicons, toast } from "@/src/ui";

export default function Login() {
  const { t, lang } = useI18n();
  const { login, register, googleLogin, telegramLogin, appleLogin } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const s = useS();
  const { colors } = useTheme();
  const introRef = useRef<ScrollViewInstance>(null);
  const [mode, setMode] = useState<"welcome" | "login" | "register">("welcome");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [telegramSdkReady, setTelegramSdkReady] = useState(Platform.OS !== "web");
  const [introLoaded, setIntroLoaded] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const [introSlide, setIntroSlide] = useState(0);

  useEffect(() => {
    let active = true;
    void storage.getItem<boolean>("welcome_intro_seen", false).then((seen) => {
      if (!active) return;
      setShowIntro(!seen);
      setIntroLoaded(true);
    }).catch(() => {
      if (!active) return;
      setShowIntro(true);
      setIntroLoaded(true);
    });
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
    if (Platform.OS !== "web") return () => { active = false; };
    const existing = (window as any).Telegram?.WebApp;
    if (existing) {
      existing.ready?.();
      setTelegramSdkReady(true);
      return () => { active = false; };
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
    return () => { active = false; script.remove(); };
  }, []);

  useEffect(() => {
    if (!showIntro) return;
    const frame = requestAnimationFrame(() => introRef.current?.scrollTo({ x: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [showIntro, width]);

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
  const closeIntro = (continueToRegistration = false) => {
    void storage.setItem("welcome_intro_seen", true);
    setShowIntro(false);
    setMode(continueToRegistration ? "register" : "welcome");
  };
  const openIntro = () => {
    setIntroSlide(0);
    setShowIntro(true);
  };
  const updateIntroSlide = (offset: number) => {
    const index = Math.max(0, Math.min(introSlides.length - 1, Math.round(offset / Math.max(width, 1))));
    setIntroSlide((current) => current === index ? current : index);
  };
  const goToIntroSlide = (index: number) => {
    const next = Math.max(0, Math.min(introSlides.length - 1, index));
    setIntroSlide(next);
    introRef.current?.scrollTo({ x: width * next, animated: true });
  };

  if (!introLoaded)
    return <View style={[s.root, s.loading]}><ActivityIndicator color={colors.brandPrimary} /></View>;

  if (showIntro)
    return (
      <View style={s.root}>
        <LinearGradient colors={[colors.brandTertiary, colors.surface]} locations={[0, 0.7]} style={s.introBackground} />
        <View style={[s.introHeader, { paddingTop: insets.top + spacing.sm }]}>
          {langs}
          <Pressable testID="intro-close-button" accessibilityRole="button" accessibilityLabel={t.cancel} onPress={() => closeIntro()} style={s.closeButton}>
            <Ionicons name="close" size={24} color={colors.onSurface} />
          </Pressable>
        </View>
        <ScrollView
          ref={introRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(event) => updateIntroSlide(event.nativeEvent.contentOffset.x)}
          onScrollEndDrag={(event) => updateIntroSlide(event.nativeEvent.contentOffset.x)}
          onMomentumScrollEnd={(event) => updateIntroSlide(event.nativeEvent.contentOffset.x)}
          style={s.introPager}
        >
          {introSlides.map((slide, index) => (
            <View key={slide.title} testID={`intro-page-${index}`} style={[s.introPage, { width, paddingHorizontal: spacing.lg }]}>
              <View style={s.slideVisual}>
                <View style={[s.slideGlow, { backgroundColor: index === 0 ? colors.brandTertiary : index === 1 ? colors.brandSecondary : colors.info }]} />
                <View style={[s.slideIconFrame, { borderColor: index === 2 ? colors.info : colors.brandPrimary }]}>
                  <Ionicons name={slide.icon} size={76} color={index === 2 ? colors.info : colors.brandPrimary} />
                </View>
                <View style={[s.slideBadge, { backgroundColor: index === 2 ? colors.info : colors.brandPrimary }]}>
                  <Ionicons name="sparkles-outline" size={16} color={colors.onBrandPrimary} />
                  <Text style={[s.slideBadgeText, { color: colors.onBrandPrimary }]}>Nush AI</Text>
                </View>
              </View>
              <Text style={s.slideTitle}>{slide.title}</Text>
              <Text style={s.slideDescription}>{slide.description}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={[s.introFooter, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={s.pager} accessibilityRole="tablist">
            {introSlides.map((slide, index) => (
              <Pressable key={slide.title} testID={`intro-dot-${index}`} accessibilityRole="tab" accessibilityState={{ selected: introSlide === index }} accessibilityLabel={`${index + 1} / ${introSlides.length}`} onPress={() => goToIntroSlide(index)} style={[s.pagerDot, introSlide === index && s.pagerDotActive]} />
            ))}
          </View>
          <Btn
            testID="intro-next-button"
            title={introSlide === introSlides.length - 1 ? t.start : t.next}
            onPress={() => introSlide < introSlides.length - 1 ? goToIntroSlide(introSlide + 1) : closeIntro(true)}
          />
        </View>
      </View>
    );

  if (mode === "welcome")
    return (
      <View style={s.root}>
        <LinearGradient colors={[colors.brandPrimary, colors.surface]} locations={[0, 0.75]} style={{ position: "absolute", inset: 0 } as any} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: spacing.lg, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }}>
          {langs}
          <View style={{ flex: 1, justifyContent: "center", gap: spacing.md, paddingVertical: spacing.xl }}>
            <Image source={require("../assets/nush-ai-avatar-v2.png")} style={s.logo as ImageStyle} accessibilityLabel="Nush AI" />
            <Text testID="brand-name" style={s.brand}>Nush AI</Text>
            <Text style={s.tagline}>{t.tagline}</Text>
            <Text style={s.sub}>{t.welcome_sub}</Text>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Btn testID="welcome-intro-replay-button" title={t.intro_replay} icon="sparkles-outline" variant="ghost" onPress={openIntro} />
            <Btn testID="telegram-login-button" title={t.telegram} icon="paper-plane" variant="secondary" loading={!telegramSdkReady} onPress={signInTelegram} />
            <Btn testID="welcome-start-button" title={t.start} variant="secondary" onPress={() => setMode("register")} />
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
  loading: { alignItems: "center", justifyContent: "center" },
  introBackground: { position: "absolute", inset: 0 },
  introHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  closeButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  introPager: { flex: 1 },
  introPage: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, paddingBottom: spacing.md },
  slideVisual: { height: 248, width: "100%", alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  slideGlow: { position: "absolute", width: 210, height: 210, borderRadius: 105, opacity: 0.35 },
  slideIconFrame: { width: 176, height: 176, borderRadius: 56, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceSecondary, borderWidth: 1.5 },
  slideBadge: { position: "absolute", right: "15%", bottom: 24, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99 },
  slideBadgeText: { fontSize: 13, fontWeight: "800" },
  slideTitle: { maxWidth: 360, fontSize: 28, fontWeight: "900", color: c.onSurface, lineHeight: 34, textAlign: "center" },
  slideDescription: { maxWidth: 360, fontSize: 16, color: c.onSurfaceTertiary, lineHeight: 24, textAlign: "center", paddingHorizontal: spacing.sm },
  introFooter: { paddingHorizontal: spacing.lg, gap: spacing.md },
  logo: { width: 92, height: 92, borderRadius: 30, backgroundColor: c.surfaceSecondary },
  brand: { fontSize: 44, fontWeight: "900", color: c.onBrand, letterSpacing: -1.5 },
  tagline: { fontSize: 24, fontWeight: "800", color: c.onSurface, lineHeight: 30, textAlign: "center" },
  sub: { fontSize: 16, color: c.onSurfaceTertiary, lineHeight: 23, textAlign: "center", minHeight: 48 },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.sm },
  pagerDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: c.borderStrong },
  pagerDotActive: { width: 24, backgroundColor: c.brandPrimary },
  title: { fontSize: 30, fontWeight: "800", color: c.onSurface },
  link: { color: c.brandPrimary, fontWeight: "700", fontSize: 15 },
  disclaimer: { fontSize: 12, color: c.muted, textAlign: "center" },
}));
