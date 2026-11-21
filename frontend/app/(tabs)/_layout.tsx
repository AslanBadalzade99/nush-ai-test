import React from "react";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Platform } from "react-native";

import { useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { useTheme } from "@/src/theme";
import { Ionicons } from "@/src/ui";

const TABS = [
  { name: "index", key: "tab_home", icon: "home", sf: "house.fill" },
  { name: "diary", key: "tab_diary", icon: "book", sf: "book.closed.fill" },
  { name: "scanner", key: "tab_scan", icon: "scan", sf: "viewfinder" },
  { name: "recipes", key: "recipe_library", icon: "book", sf: "book.fill" },
  { name: "profile", key: "pro", icon: "person", sf: "person.fill" },
] as const;

export default function TabsLayout() {
  const { t } = useI18n();
  const { colors } = useTheme();
  if (usesNativeTabs)
    return (
      <NativeTabs tintColor={colors.brandPrimary}>
        {TABS.map((tb) => (
          <NativeTabs.Trigger key={tb.name} name={tb.name}>
            <NativeTabs.Trigger.Icon sf={tb.sf as any} />
            <NativeTabs.Trigger.Label>{t[tb.key]}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandPrimary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surfaceSecondary, borderTopColor: colors.border, ...(Platform.OS === "web" ? { height: 64 } : {}) },
        tabBarItemStyle: { alignSelf: "center" },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}>
      {TABS.map((tb) => (
        <Tabs.Screen key={tb.name} name={tb.name}
          options={{
            title: t[tb.key],
            tabBarButtonTestID: `tab-${tb.name}`,
            tabBarIcon: ({ color, focused }) => <Ionicons name={(focused ? tb.icon : `${tb.icon}-outline`) as any} size={24} color={color} />,
          }} />
      ))}
    </Tabs>
  );
}
