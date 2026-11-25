import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Lang, setGuestLang, useI18n } from "@/src/i18n";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";
import { Btn, Chip, Ionicons } from "@/src/ui";

const INTRO_SEEN_KEY = "welcome_intro_seen_v2";

export async function hasSeenWelcomeIntro() {
  return !!(await storage.getItem<boolean>(INTRO_SEEN_KEY, false));
}

export function WelcomeIntro({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const s = useS();
  const introRef = useRef<ScrollViewInstance>(null);
  const [introSlide, setIntroSlide] = useState(0);

  const introSlides = [
    { icon: "scan-outline", title: t.intro_scan, description: t.intro_scan_sub },
    { icon: "book-outline", title: t.intro_diary, description: t.intro_diary_sub },
    { icon: "analytics-outline", title: t.intro_goals, description: t.intro_goals_sub },
  ] as const;

  useEffect(() => {
    const frame = requestAnimationFrame(() => introRef.current?.scrollTo({ x: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [width]);

  const finish = () => {
    void storage.setItem(INTRO_SEEN_KEY, true);
    onDone();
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

  return (
    <View style={s.root}>
      <LinearGradient colors={[colors.brandTertiary, colors.surface]} locations={[0, 0.7]} style={s.introBackground} />
      <View style={[s.introHeader, { paddingTop: insets.top + spacing.sm }]}>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {(["az", "ru", "en"] as Lang[]).map((l) => (
            <Chip key={l} testID={`intro-lang-${l}`} label={l.toUpperCase()} active={lang === l} onPress={() => setGuestLang(l)} />
          ))}
        </View>
        <Pressable testID="intro-close-button" accessibilityRole="button" accessibilityLabel={t.cancel} onPress={finish} style={s.closeButton}>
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
          onPress={() => introSlide < introSlides.length - 1 ? goToIntroSlide(introSlide + 1) : finish()}
        />
      </View>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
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
  introFooter: { paddingHorizontal: spacing.lg, gap: spacing.md },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.sm },
  pagerDot: { width: 8, height: 8, borderRadius: 99, backgroundColor: c.borderStrong },
  pagerDotActive: { width: 24, backgroundColor: c.brandPrimary },
  slideTitle: { maxWidth: 360, fontSize: 28, fontWeight: "900", color: c.onSurface, lineHeight: 34, textAlign: "center" },
  slideDescription: { maxWidth: 360, fontSize: 16, color: c.onSurfaceTertiary, lineHeight: 24, textAlign: "center", paddingHorizontal: spacing.sm },
}));
