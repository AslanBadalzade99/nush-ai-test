import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Share, Text } from "react-native";
import { router } from "expo-router";
import { api } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { makeStyles, spacing } from "@/src/theme";
import { Btn, Card, Field, Header, toast, useText } from "@/src/ui";

export default function RecipeImport() {
  const { lang } = useI18n(); const tx = useText(); const s = useS(); const [url, setUrl] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const importIt = async () => { if (!url.trim()) return; setBusy(true); try { await api("/recipes/import", { body: { url: url.trim() } }); setDone(true); toast(lang === "ru" ? "Рецепт сохранён как черновик" : "Recipe saved as a draft"); } catch { toast(lang === "ru" ? "Не удалось прочитать ссылку" : "Could not read this link"); } finally { setBusy(false); } };
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={s.content}><Header title={lang === "ru" ? "Импорт рецепта" : "Import recipe"} onBack={() => router.back()} /><Card style={s.card}><Text style={tx.h2}>{lang === "ru" ? "Добавь ссылку" : "Paste a recipe link"}</Text><Text style={tx.muted}>{lang === "ru" ? "Поддерживаются ссылки YouTube, TikTok и Instagram. Рецепт сохранится как личный черновик." : "YouTube, TikTok and Instagram links are supported. The recipe is saved as a private draft."}</Text><Field label="URL" placeholder="https://..." value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" /><Btn title={lang === "ru" ? "Импортировать" : "Import"} loading={busy} onPress={importIt} />{done ? <><Text style={tx.muted}>{lang === "ru" ? "Готово — открой библиотеку рецептов." : "Done — open your recipe library."}</Text><Btn testID="share-imported-recipe" title={lang === "ru" ? "Поделиться ссылкой" : "Share recipe link"} icon="share-social-outline" variant="secondary" onPress={() => { void Share.share({ message: url.trim() }); }} /></> : null}</Card></ScrollView></KeyboardAvoidingView>;
}
const useS = makeStyles((c) => ({ root: { flex: 1, backgroundColor: c.surface }, content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }, card: { gap: spacing.md } }));
