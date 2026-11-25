import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, LogBox, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AuthProvider, useAuth } from "@/src/auth";
import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { initializeRevenueCat, SubscriptionProvider } from "@/src/revenuecat";
import { useTheme } from "@/src/theme";
import { ToastHost } from "@/src/ui";
import { hasSeenWelcomeIntro, WelcomeIntro } from "@/src/components/welcome-intro";

LogBox.ignoreAllLogs(true);

try {
  initializeRevenueCat();
} catch (err) {
  console.warn("RevenueCat unavailable:", err);
}

function Gate() {
  const { user } = useAuth();
  const { colors, scheme } = useTheme();
  const [introState, setIntroState] = useState<"loading" | "show" | "done">("loading");

  useEffect(() => {
    let active = true;
    void hasSeenWelcomeIntro().then((seen) => {
      if (active) setIntroState(seen ? "done" : "show");
    }).catch(() => {
      if (active) setIntroState("show");
    });
    return () => { active = false; };
  }, []);

  if (introState === "loading")
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brandPrimary} />
      </View>
    );
  if (introState === "show") return <WelcomeIntro onDone={() => setIntroState("done")} />;
  if (user === undefined)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brandPrimary} />
      </View>
    );
  const onboarded = !!user?.profile;
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={!!user && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add-food" />
          <Stack.Screen name="barcode" />
          <Stack.Screen name="assistant" />
          <Stack.Screen name="progress" />
          <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
          <Stack.Screen name="shopping" />
          <Stack.Screen name="recipes" />
          <Stack.Screen name="reminders" />
          <Stack.Screen name="edit-profile" />
          <Stack.Screen name="workouts" />
          <Stack.Screen name="workout-create" />
        </Stack.Protected>
      </Stack>
      <ToastHost />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <AuthProvider>
              <SubscriptionProvider>
                <Gate />
              </SubscriptionProvider>
            </AuthProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
