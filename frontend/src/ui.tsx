import { Ionicons } from "@react-native-vector-icons/ionicons";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleProp, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { makeStyles, radius, spacing, useTheme } from "./theme";

export { Ionicons };

export function Card({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const s = useStyles();
  return <View testID={testID} style={[s.card, style]}>{children}</View>;
}

export function Btn({ title, onPress, variant = "primary", loading, disabled, icon, testID, style }: {
  title: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger"; loading?: boolean; disabled?: boolean;
  icon?: string; testID?: string; style?: StyleProp<ViewStyle>;
}) {
  const s = useStyles();
  const { colors } = useTheme();
  const bg = { primary: colors.brandPrimary, secondary: colors.brandSecondary, ghost: colors.surfaceTertiary, danger: colors.error }[variant];
  const fg = { primary: colors.onBrandPrimary, secondary: colors.onBrandSecondary, ghost: colors.onSurface, danger: colors.onError }[variant];
  return (
    <Pressable testID={testID} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon as any} size={18} color={fg} /> : null}
          <Text style={[s.btnText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, testID, ...p }: TextInputProps & { label?: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput testID={testID} placeholderTextColor={colors.muted} style={s.input} {...p}
        onChangeText={p.keyboardType === "decimal-pad" ? (value) => p.onChangeText?.(value.replace(/,/g, ".")) : p.onChangeText} />
    </View>
  );
}

export function Chip({ label, active, onPress, testID }: { label: string; active?: boolean; onPress: () => void; testID?: string }) {
  const s = useStyles();
  return (
    <Pressable testID={testID} onPress={onPress} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, height: 56 }}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.md, alignItems: "center" }}>
      {children}
    </ScrollView>
  );
}

export function Wrap({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{children}</View>;
}

export function Ring({ size, stroke, progress, color, track, children }: { size: number; stroke: number; progress: number; color: string; track: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const p = Math.max(0, Math.min(1, progress));
  const center = size / 2;
  const angle = Math.max(0.001, p) * 2 * Math.PI;
  const endX = center + r * Math.sin(angle);
  const endY = center - r * Math.cos(angle);
  const arc = `M ${center} ${center - r} A ${r} ${r} 0 ${p > 0.5 ? 1 : 0} 1 ${endX} ${endY}`;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={center} cy={center} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {p >= 0.999 ? <Circle cx={center} cy={center} r={r} stroke={color} strokeWidth={stroke} fill="none" /> : p > 0 ? <Path d={arc} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" /> : null}
      </Svg>
      {children}
    </View>
  );
}

export function Bar({ progress, color }: { progress: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary, overflow: "hidden" }}>
      <View style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <View style={[s.header, { paddingTop: insets.top + spacing.sm }]}>
      {onBack ? (
        <Pressable testID="header-back-button" onPress={onBack} hitSlop={10} style={s.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
        </Pressable>
      ) : null}
      <Text style={s.h1} numberOfLines={1}>{title}</Text>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

// ---- Toast ----
let pushToast: ((m: string) => void) | null = null;
export const toast = (m: string) => pushToast?.(m);
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const s = useStyles();
  useEffect(() => {
    let tm: any;
    pushToast = (m) => {
      setMsg(m);
      clearTimeout(tm);
      tm = setTimeout(() => setMsg(null), 2600);
    };
    return () => { pushToast = null; };
  }, []);
  if (!msg) return null;
  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutUp} pointerEvents="none" style={[s.toast, { bottom: insets.bottom + 96 }]}>
      <Text testID="toast-message" style={s.toastText}>{msg}</Text>
    </Animated.View>
  );
}

export const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.surfaceSecondary, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: c.border,
    shadowColor: c.shadow, shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  btn: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  btnText: { fontSize: 16, fontWeight: "700", letterSpacing: 0.2 },
  label: { fontSize: 13, fontWeight: "600", color: c.onSurfaceTertiary },
  input: { minHeight: 50, borderRadius: radius.md, backgroundColor: c.surfaceTertiary, paddingHorizontal: spacing.md, fontSize: 16, color: c.onSurface },
  chip: { height: 36, flexShrink: 0, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: "center", backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  chipActive: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  chipText: { fontSize: 14, fontWeight: "600", color: c.onSurfaceSecondary },
  chipTextActive: { color: c.onBrandPrimary },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md, paddingBottom: spacing.sm, backgroundColor: c.surface, gap: spacing.sm },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -10 },
  h1: { fontSize: 26, fontWeight: "800", color: c.onSurface, letterSpacing: -0.5, flexShrink: 1 },
  toast: { position: "absolute", left: spacing.md, right: spacing.md, backgroundColor: c.surfaceInverse, borderRadius: radius.md, padding: spacing.md },
  toastText: { color: c.onSurfaceInverse, fontSize: 15, fontWeight: "600" },
}));

export const useText = makeStyles((c) => ({
  h2: { fontSize: 20, fontWeight: "800", color: c.onSurface, letterSpacing: -0.3 },
  h3: { fontSize: 16, fontWeight: "700", color: c.onSurface },
  body: { fontSize: 15, color: c.onSurfaceSecondary, lineHeight: 21 },
  muted: { fontSize: 13, color: c.muted },
  big: { fontSize: 34, fontWeight: "800", color: c.onSurface, letterSpacing: -1 },
}));
