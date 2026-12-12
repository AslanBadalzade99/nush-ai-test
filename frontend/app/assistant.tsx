import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, ApiError } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { boostActive, useSub } from "@/src/data";
import { useSubscription } from "@/src/revenuecat";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Chip, Header, Ionicons, toast, useText } from "@/src/ui";

export default function Assistant() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const hist = useQuery({ queryKey: ["chat"], queryFn: () => api<any[]>("/ai/chat") });
  const sub = useSub();
  const { isSubscribed } = useSubscription();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<FlatList>(null);

  const send = async (text = msg) => {
    if (!text.trim() || busy) return;
    if (!isSubscribed && !boostActive(sub.data) && sub.data && sub.data.chats_used_today >= sub.data.config.free_chat_daily) { toast(t.limit_reached); return router.push("/paywall"); }
    setMsg(""); setBusy(true); setError("");
    await queryClient.cancelQueries({ queryKey: ["chat"] });
    queryClient.setQueryData(["chat"], (old: any[] = []) => [...old, { id: `tmp${Date.now()}`, role: "user", content: text }]);
    try { await api("/ai/chat", { body: { message: text } }); }
    catch (e) {
      if (e instanceof ApiError && e.status === 429) { toast(t.limit_reached); router.push("/paywall"); } else { const detail = e instanceof ApiError ? e.detail : "NETWORK"; setError(detail === "TIMEOUT" ? "AI is taking too long. Try again." : detail === "NETWORK" ? "Could not reach the AI service." : detail); toast(t.error); }
    } finally { setBusy(false); hist.refetch(); sub.refetch(); }
  };

  return (
    <View style={s.root}>
      <Header title={t.assistant} onBack={() => router.back()} right={
        <Pressable testID="chat-clear" hitSlop={8} onPress={async () => { await api("/ai/chat", { method: "DELETE" }); hist.refetch(); }}>
          <Ionicons name="trash-outline" size={22} color={colors.muted} />
        </Pressable>} />
      <FlatList ref={list} data={hist.data ?? []} keyExtractor={(m) => m.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ padding: spacing.md, gap: spacing.sm, flexGrow: 1 }}
        ListHeaderComponent={<Text style={[tx.muted, { textAlign: "center", marginBottom: spacing.sm }]}>{t.assistant_disclaimer}</Text>}
        ListEmptyComponent={
          <View style={{ gap: spacing.sm, alignItems: "flex-start" }}>
            {[t.q1, t.q2, t.q3].map((q, i) => <Chip key={i} testID={`chat-suggestion-${i}`} label={q} onPress={() => send(q)} />)}
          </View>
        }
        ListFooterComponent={busy ? <ActivityIndicator testID="chat-typing" color={colors.brandPrimary} style={{ alignSelf: "flex-start", margin: spacing.sm }} /> : undefined}
        renderItem={({ item }) => (
          <View testID={`chat-msg-${item.role}`} style={[s.bubble, item.role === "user" ? s.me : s.ai]}>
            <Text style={item.role === "user" ? s.meTxt : tx.body}>
              {String(item.content).replace(/^#+\s*/gm, "").replace(/^\s*[*-]\s+/gm, "• ").split(/\*\*(.+?)\*\*/g).map((part: string, i: number) =>
                i % 2 ? <Text key={i} style={{ fontWeight: "700" }}>{part}</Text> : part.replace(/\*/g, ""))}
            </Text>
          </View>
        )} />
      {error ? <Text testID="chat-error" style={[tx.muted, { color: colors.error, paddingHorizontal: spacing.md, paddingBottom: spacing.xs }]}>{error}</Text> : null}
      <KeyboardStickyView offset={{ opened: insets.bottom }}>
        <View style={[s.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
          <TextInput testID="chat-input" style={s.input} value={msg} onChangeText={setMsg} placeholder={t.ask_placeholder} placeholderTextColor={colors.muted} multiline />
          <Pressable testID="chat-send" onPress={() => send()} style={s.send} disabled={busy}>
            <Ionicons name="arrow-up" size={22} color={colors.onBrandPrimary} />
          </Pressable>
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  bubble: { maxWidth: "85%", padding: 12, borderRadius: radius.md },
  me: { alignSelf: "flex-end", backgroundColor: c.brandPrimary },
  meTxt: { color: c.onBrandPrimary, fontSize: 15, lineHeight: 21 },
  ai: { alignSelf: "flex-start", backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  bar: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: spacing.md, paddingVertical: 10, backgroundColor: c.surfaceTertiary, color: c.onSurface, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
}));
