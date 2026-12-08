import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInRight, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NushMascot } from "@/src/mascot";
import { Btn, Card, Header, Ionicons, useText } from "@/src/ui";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { useI18n } from "@/src/i18n";

const pages = ["ai", "improvements", "more", "nutrition"] as const;

function VoiceWave() {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1, true);
  }, [pulse]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scaleY: interpolate(pulse.value, [0, 1], [0.72, 1.18]) }] }));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 28 }}>
      {[10, 18, 26, 18, 10, 22, 14].map((height, index) => <Animated.View key={index} style={[{ width: 4, height, borderRadius: 4, backgroundColor: "#C7F36B" }, animated]} />)}
    </View>
  );
}

function ScoreDots() {
  const { colors } = useTheme();
  return <View style={{ width: 150, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
    {Array.from({ length: 60 }, (_, i) => <View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: i < 44 ? ["#78C68A", "#C7F36B", "#FFD15C", "#F59D57", "#EE776A"][Math.min(4, Math.floor(i / 10))] : colors.surfaceTertiary }} />)}
  </View>;
}

export default function WhatsNew() {
  const { lang } = useI18n();
  const { colors } = useTheme();
  const tx = useText();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const ru = lang === "ru";
  const az = lang === "az";
  const copy = {
    title: ru ? "Что нового?" : az ? "Nə yenidir?" : "What’s new?",
    next: ru ? "Далее" : az ? "Növbəti" : "Next",
    done: ru ? "Готово" : az ? "Hazırdır" : "Done",
    aiTitle: ru ? "ИИ-подсчёт калорий через текст и голос возвращается!" : az ? "Mətn və səslə AI kalori hesablaması qayıdır!" : "AI calorie counting by text and voice is back!",
    aiSub: ru ? "Опиши приём пищи текстом или голосом — Nush AI посчитает калории." : az ? "Yeməyi mətnlə və ya səslə təsvir et — Nush AI kaloriləri hesablasın." : "Describe a meal by text or voice and Nush AI will estimate the calories.",
    listening: ru ? "Слушаю" : az ? "Dinləyirəm" : "Listening",
    all: ru ? "И ещё много улучшений во всех разделах" : az ? "Bütün bölmələrdə daha çox yenilik" : "Many more improvements across the app",
    nutrition: ru ? "Встречай оценку питания!" : az ? "Qidalanma qiymətini kəşf et!" : "Meet your nutrition score!",
    nutritionSub: ru ? "Открывай разбор клетчатки, овощей, фруктов и переработанной еды." : az ? "Lif, tərəvəz, meyvə və işlənmiş qidaların təhlilinə bax." : "Open a breakdown of fibre, vegetables, fruit and processed food.",
  };
  const bullets = ru ? [
    ["Тренировки в зале", "Суперсеты, дроп-сеты и подсказки веса прямо в тренировке."],
    ["Контроль питания", "Порции, вода на главном экране, сканирование и отправка приёма пищи."],
    ["Рецепты", "Импорт по ссылке, собственные рецепты и новые подборки."],
    ["Активность", "Бег, плавание, велосипед и более точное распознавание тренировок."],
    ["Замеры", "Можно отключить отслеживание веса и напоминания."],
  ] : az ? [
    ["Məşqlər", "Superset, drop-set və məşq zamanı çəki məsləhətləri."],
    ["Qidalanma nəzarəti", "Porsiyalar, su, skan və yeməyi paylaşmaq."],
    ["Reseptlər", "Linkdən idxal, şəxsi reseptlər və yeni kolleksiyalar."],
    ["Fəaliyyət", "Qaçış, üzgüçülük, velosiped və daha dəqiq tanıma."],
    ["Ölçülər", "Çəki izləməsini və xatırlatmaları söndürmək olar."],
  ] : [
    ["Gym workouts", "Supersets, drop sets and weight suggestions inside a workout."],
    ["Nutrition control", "Portions, water, scanning and meal sharing."],
    ["Recipes", "Import by link, your own recipes and new collections."],
    ["Activity", "Running, swimming, cycling and better workout recognition."],
    ["Measurements", "Turn off weight tracking and reminders when you want."],
  ];
  const current = pages[page];
  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <Header title={copy.title} right={<Pressable onPress={() => router.back()} hitSlop={12} style={s.close}><Ionicons name="close" size={25} color={colors.onSurface} /></Pressable>} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]} showsVerticalScrollIndicator={false}>
        {current === "ai" ? <Animated.View entering={FadeInRight.duration(350)} style={s.page}>
          <View style={s.hero}><View style={s.listening}><VoiceWave /><Text style={[tx.h3, { flex: 1 }]}>{copy.listening}</Text><Text style={tx.body}>00:36</Text></View><NushMascot size={190} /><View style={s.roundButtons}><View style={s.circle}><Ionicons name="mic-outline" size={30} color={colors.onSurfaceInverse} /></View><View style={[s.circle, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="text-outline" size={30} color={colors.onSurface} /></View></View></View>
          <Text style={s.pageTitle}>{copy.aiTitle}</Text><Text style={[tx.body, s.center]}>{copy.aiSub}</Text>
        </Animated.View> : null}
        {current === "improvements" || current === "more" ? <Animated.View entering={FadeInRight.duration(350)} style={s.page}>
          <Text style={s.pageTitle}>{copy.all}</Text><View style={{ gap: spacing.md }}>{bullets.map(([title, body], i) => <Animated.View key={title} entering={FadeInDown.delay(i * 70)}><Card style={s.feature}><Ionicons name={i === 0 ? "barbell-outline" : i === 1 ? "restaurant-outline" : i === 2 ? "book-outline" : i === 3 ? "flame-outline" : "body-outline"} size={24} color={colors.onSurface} /><View style={{ flex: 1, gap: 6 }}><Text style={tx.h3}>{title}</Text><Text style={tx.body}>{body}</Text></View><Ionicons name="checkmark-circle" size={22} color={colors.success} /></Card></Animated.View>)}</View>
        </Animated.View> : null}
        {current === "nutrition" ? <Animated.View entering={FadeInRight.duration(350)} style={s.page}>
          <Text style={s.pageTitle}>{copy.nutrition}</Text><Text style={[tx.body, s.center]}>{copy.nutritionSub}</Text><Card style={s.scoreCard}><ScoreDots /><View style={{ alignItems: "center", gap: 5 }}><Text style={s.score}>74</Text><Text style={tx.body}>{ru ? "из 100" : az ? "100-dən" : "out of 100"}</Text><Text style={s.good}>{ru ? "Хорошо" : az ? "Yaxşı" : "Good"}</Text></View></Card><Card style={{ gap: spacing.sm }}><Text style={tx.h3}>{ru ? "Что повлияло" : az ? "Nə təsir etdi" : "What contributed"}</Text><Text style={tx.body}>{ru ? "Чечевичный суп 8 г · овсянка с ягодами 5 г · яблоко 3 г" : az ? "Mərci şorbası 8 q · giləmeyvəli yulaf 5 q · alma 3 q" : "Lentil soup 8 g · berry oats 5 g · apple 3 g"}</Text></Card>
        </Animated.View> : null}
        <View style={s.dots}>{pages.map((_, i) => <View key={i} style={[s.dot, { backgroundColor: i === page ? colors.onSurface : colors.surfaceTertiary }]} />)}</View>
        <Btn title={page === pages.length - 1 ? copy.done : copy.next} onPress={() => page === pages.length - 1 ? router.back() : setPage(page + 1)} icon={page === pages.length - 1 ? "checkmark" : "arrow-forward"} />
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.lg },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  page: { minHeight: 520, gap: spacing.md },
  hero: { minHeight: 390, justifyContent: "center", alignItems: "center", gap: spacing.lg },
  listening: { width: "100%", minHeight: 70, borderRadius: radius.pill, backgroundColor: c.surfaceSecondary, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  roundButtons: { flexDirection: "row", gap: spacing.md },
  circle: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
  pageTitle: { fontSize: 28, lineHeight: 34, fontWeight: "800", color: c.onSurface, textAlign: "center", letterSpacing: -0.5 },
  center: { textAlign: "center" },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, padding: spacing.md },
  scoreCard: { minHeight: 220, flexDirection: "row", alignItems: "center", justifyContent: "space-around", gap: spacing.md },
  score: { fontSize: 64, lineHeight: 70, fontWeight: "900", color: c.onSurface },
  good: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.brandTertiary, color: c.success, fontWeight: "800" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8, paddingVertical: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
}));
