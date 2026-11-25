// Nush AI's shared indigo, teal, and lime brand system.
import { useEffect, useMemo, useState } from "react";
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

import { storage } from "./utils/storage";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#F5F6FC",
  onSurface: "#17152A",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#34324A",
  surfaceTertiary: "#ECEAFA",
  onSurfaceTertiary: "#5E5A74",
  surfaceInverse: "#1A1530",
  onSurfaceInverse: "#F7F4FF",
  muted: "#706B84",

  brand: "#6848E5",
  onBrand: "#FFFFFF",
  brandPrimary: "#6848E5",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#B8F3EF",
  onBrandSecondary: "#123634",
  brandTertiary: "#E7E2FF",
  onBrandTertiary: "#4E379B",

  success: "#4F7E13",
  onSuccess: "#FFFFFF",
  warning: "#A96D00",
  onWarning: "#FFFFFF",
  error: "#B83D3D",
  onError: "#FFFFFF",
  info: "#126D78",
  onInfo: "#FFFFFF",

  border: "#DDDAEC",
  borderStrong: "#BAB4D3",
  divider: "#E8E5F1",

  protein: "#6848E5",
  carbs: "#AD6F20",
  fat: "#0B7774",
  water: "#0B7774",
  shadow: "#1A1A1A",
};

export type ThemeColors = typeof light;

const dark: ThemeColors = {
  surface: "#0B1020",
  onSurface: "#F5F7FB",
  surfaceSecondary: "#151B2A",
  onSurfaceSecondary: "#E4E8F2",
  surfaceTertiary: "#20283A",
  onSurfaceTertiary: "#A7B0C4",
  surfaceInverse: "#F5F7FB",
  onSurfaceInverse: "#0B1020",
  muted: "#929DB2",

  brand: "#7C5CFF",
  onBrand: "#FFFFFF",
  brandPrimary: "#7C5CFF",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#35D6D0",
  onBrandSecondary: "#061B1D",
  brandTertiary: "#25213F",
  onBrandTertiary: "#C7F36B",

  success: "#C7F36B",
  onSuccess: "#132000",
  warning: "#FFC75A",
  onWarning: "#332100",
  error: "#F47C73",
  onError: "#350A0A",
  info: "#35D6D0",
  onInfo: "#061B1D",

  border: "#2C3549",
  borderStrong: "#48546E",
  divider: "#263044",

  protein: "#9B84FF",
  carbs: "#F3B863",
  fat: "#35D6D0",
  water: "#35D6D0",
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
