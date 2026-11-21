// Nush AI-inspired dark fitness tokens, kept original for Nush AI.
import { useEffect, useMemo, useState } from "react";
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

import { storage } from "./utils/storage";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#F6F5F2",
  onSurface: "#17191C",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#353A40",
  surfaceTertiary: "#EAE9E5",
  onSurfaceTertiary: "#555B62",
  surfaceInverse: "#1C1D20",
  onSurfaceInverse: "#F6F6F7",
  muted: "#70757C",

  brand: "#A94E36",
  onBrand: "#FFFFFF",
  brandPrimary: "#A94E36",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#BCE6F5",
  onBrandSecondary: "#142830",
  brandTertiary: "#F2E2DD",
  onBrandTertiary: "#6B3022",

  success: "#347C52",
  onSuccess: "#FFFFFF",
  warning: "#A96D00",
  onWarning: "#FFFFFF",
  error: "#B83D3D",
  onError: "#FFFFFF",
  info: "#28738A",
  onInfo: "#FFFFFF",

  border: "#DDDCD7",
  borderStrong: "#C3C2BC",
  divider: "#E3E2DE",

  protein: "#B45A43",
  carbs: "#9A6A3F",
  fat: "#3986A3",
  water: "#3986A3",
  shadow: "#1A1A1A",
};

export type ThemeColors = typeof light;

const dark: ThemeColors = {
  surface: "#0D0D0F",
  onSurface: "#F6F6F7",
  surfaceSecondary: "#1C1C1F",
  onSurfaceSecondary: "#E1E1E5",
  surfaceTertiary: "#2A2A2E",
  onSurfaceTertiary: "#A5A5AD",
  surfaceInverse: "#F6F6F7",
  onSurfaceInverse: "#0D0D0F",
  muted: "#A2A2A9",

  brand: "#D98A72",
  onBrand: "#FFFFFF",
  brandPrimary: "#D98A72",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#8DCBE8",
  onBrandSecondary: "#07151C",
  brandTertiary: "#3A2B2A",
  onBrandTertiary: "#F1B29E",

  success: "#79C99D",
  onSuccess: "#08140E",
  warning: "#FFC75A",
  onWarning: "#332100",
  error: "#F47C73",
  onError: "#350A0A",
  info: "#8DCBE8",
  onInfo: "#06121F",

  border: "#343438",
  borderStrong: "#55555C",
  divider: "#303034",

  protein: "#D98A72",
  carbs: "#A9784D",
  fat: "#8DCBE8",
  water: "#8DCBE8",
  shadow: "#000000",
};

export const defaultScheme = "dark" satisfies ColorScheme;
export const themes: { light: ThemeColors; dark?: ThemeColors } = { light, dark };

type SchemePreference = ColorScheme | "system";
let preference: SchemePreference = defaultScheme;
let preferenceLoaded = false;
const preferenceListeners = new Set<(value: SchemePreference) => void>();
storage.getItem<SchemePreference>("theme_preference", defaultScheme).then((value) => {
  if (!preferenceLoaded) preference = value === "light" || value === "dark" || value === "system" ? value : defaultScheme;
  preferenceLoaded = true;
  Appearance.setColorScheme?.(preference === "system" ? "unspecified" : preference);
  preferenceListeners.forEach((listener) => listener(preference));
});

export function setColorScheme(scheme: ColorScheme | null) {
  preference = scheme ?? "system";
  preferenceLoaded = true;
  Appearance.setColorScheme?.(preference === "system" ? "unspecified" : preference);
  void storage.setItem("theme_preference", preference);
  preferenceListeners.forEach((listener) => listener(preference));
}

export function useTheme(): { scheme: ColorScheme; preference: SchemePreference; colors: ThemeColors } {
  const system: string | null = useColorScheme();
  const [selected, setSelected] = useState(preference);
  useEffect(() => {
    preferenceListeners.add(setSelected);
    return () => { preferenceListeners.delete(setSelected); };
  }, []);
  const scheme: ColorScheme = selected === "system" ? (system === "light" ? "light" : "dark") : selected;
  return { scheme, preference: selected, colors: themes[scheme] ?? themes.light };
}

type StyleMap = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function makeStyles(factory: (colors: ThemeColors) => StyleMap): () => StyleMap {
  return function useStyles(): StyleMap {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
