import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { makeStyles, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Field, Header, toast, useText } from "@/src/ui";

export default function RecipeReviews() {
  const { t, lang } = useI18n();
  const { rid, title } = useLocalSearchParams<{ rid?: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const tx = useText();
  const s = useS();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const copy = lang === "ru" ? { title: "Отзывы", empty: "Пока нет отзывов", placeholder: "Напиши отзыв…", send: "Оставить отзыв", signIn: "Войдите, чтобы оставить отзыв" } : lang === "az" ? { title: "Rəylər", empty: "Hələ rəy yoxdur", placeholder: "Rəyini yaz…", send: "Rəy göndər", signIn: "Rəy yazmaq üçün daxil ol" } : { title: "Reviews", empty: "No reviews yet", placeholder: "Write a review…", send: "Submit review", signIn: "Log in to leave a review" };
  const reviews = useQuery({
    queryKey: ["recipe-reviews", rid],
    enabled: Boolean(rid),
    queryFn: () => api<{ reviews: any[]; count: number; average: number; mine: any }>(`/recipes/${encodeURIComponent(rid || "")}/reviews`),
  });
  const submit = async () => {
    if (!rid || !rating) return toast(copy.send);
    setSaving(true);
    try {
      await api(`/recipes/${encodeURIComponent(rid)}/reviews`, { method: "POST", body: { rating, text: text.trim() } });
      setText("");
      queryClient.invalidateQueries({ queryKey: ["recipe-reviews", rid] });
      toast(t.saved);
    } catch { toast(t.error); } finally { setSaving(false); }
  };
  const data = reviews.data;
  return (
    <View style={s.root}>
      <Header title={copy.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <Card style={s.summary}>
          <Text style={tx.h2}>{title || copy.title}</Text>
          <Text style={s.average}>{data?.average ? data.average.toFixed(1) : "—"} <Text style={s.star}>★</Text></Text>
          <Text style={tx.muted}>{data?.count || 0} {copy.title.toLowerCase()}</Text>
        </Card>
        <Card style={{ gap: spacing.sm }}>
          <Text style={tx.h3}>{copy.send}</Text>
          <View style={s.stars}>{[1, 2, 3, 4, 5].map((value) => <Pressable key={value} testID={`review-star-${value}`} onPress={() => setRating(value)} hitSlop={8}><Text style={[s.starButton, { color: value <= rating ? colors.warning : colors.muted }]}>★</Text></Pressable>)}</View>
          <Field testID="review-text" value={text} onChangeText={setText} placeholder={copy.placeholder} multiline />
          <Btn testID="review-submit" title={saving ? t.saving_photo : copy.send} loading={saving} disabled={!rating || saving} onPress={() => { void submit(); }} />
        </Card>
        {reviews.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : null}
        {!reviews.isLoading && !(data?.reviews?.length) ? <Card><Text style={tx.muted}>{copy.empty}</Text></Card> : null}
        {(data?.reviews || []).map((item: any) => <Card key={item.id} style={{ gap: spacing.xs }}><Text style={s.reviewStars}>{"★".repeat(Number(item.rating || 0))}{"☆".repeat(Math.max(0, 5 - Number(item.rating || 0)))}</Text>{item.text ? <Text style={tx.body}>{item.text}</Text> : null}<Text style={tx.muted}>{item.created_at ? new Date(item.created_at).toLocaleDateString() : ""}</Text></Card>)}
      </ScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.md },
  summary: { alignItems: "center", gap: spacing.xs },
  average: { color: c.onSurface, fontSize: 42, fontWeight: "900" },
  star: { color: c.warning, fontSize: 28 },
  stars: { flexDirection: "row", gap: spacing.sm },
  starButton: { fontSize: 32 },
  reviewStars: { color: c.warning, fontSize: 20, letterSpacing: 2 },
}));
