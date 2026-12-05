/*
 * brackt - Collegiate club volleyball tournament hub
 * Copyright (C) 2026 Andrew Chang
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "~/auth/session";
import { AuthRecoveryHandler } from "~/auth/AuthRecoveryHandler";
import { initMonitoring, wrapRoot } from "~/monitoring/sentry";
import { NotificationsRealtimeProvider } from "~/notifications/NotificationsRealtimeProvider";
import { PushNotificationProvider } from "~/notifications/PushNotificationProvider";
import { useThemeColors } from "~/theme/colors";
import { FONT_SOURCES } from "~/ui/fonts";

// Deep links (push notifications, shared URLs) land on stack screens; keep the
// tabs underneath so there is always a back button.
export const unstable_settings = {
  initialRouteName: "(tabs)",
};

initMonitoring();

// Keep the splash up until the brand fonts load, so text never flashes in the
// system font first.
void SplashScreen.preventAutoHideAsync();

function RootStack() {
  const colors = useThemeColors();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { color: colors.foreground, fontFamily: "Archivo_700Bold" },
        headerBackTitleStyle: { fontFamily: "PlusJakartaSans_500Medium" },
        headerTintColor: colors.primary,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
        // Keep back transitions sliding in from the left (iOS-style) on Android too.
        animation: Platform.OS === "android" ? "ios_from_right" : "default",
        animationTypeForReplace: "pop",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="sign-in"
        options={{ title: "Sign in", presentation: "modal" }}
      />
      <Stack.Screen
        name="sign-up"
        options={{ title: "Create account", presentation: "modal" }}
      />
      <Stack.Screen
        name="forgot-password"
        options={{ title: "Reset password", presentation: "modal" }}
      />
      <Stack.Screen
        name="reset-password"
        options={{ title: "New password", presentation: "modal" }}
      />
      <Stack.Screen
        name="notifications"
        options={{ title: "Notifications", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="invite/[token]"
        options={{ title: "Accept invite", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="schedule"
        options={{ title: "Host schedule", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="admin/index"
        options={{ title: "Admin", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="admin/flags"
        options={{ title: "Content flags", headerBackTitle: "Admin" }}
      />
      <Stack.Screen
        name="admin/users"
        options={{ title: "Users", headerBackTitle: "Admin" }}
      />
      <Stack.Screen
        name="tournament/[slug]/index"
        options={{
          headerBackTitle: "Tournaments",
          // Deep-link / cold-start back uses replace("/"); pop animates from the left.
          animationTypeForReplace: "pop",
        }}
      />
      <Stack.Screen
        name="tournament/[slug]/pools"
        options={{ title: "Pools", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/bracket"
        options={{ title: "Bracket", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/scoring"
        options={{ title: "Scores", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/packet"
        options={{ title: "Packet", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/waiver"
        options={{ title: "Waiver", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/payment"
        options={{ title: "Payment", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/email"
        options={{ title: "Email", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/chat"
        options={{ title: "Chat", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/register"
        options={{ title: "Register", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/settings/pool"
        options={{ title: "Pool settings", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/settings/bracket"
        options={{ title: "Bracket settings", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/settings/payment"
        options={{ title: "Payment settings", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/settings/waiver"
        options={{ title: "Waiver settings", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/settings/packet"
        options={{ title: "Packet settings", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/index"
        options={{ title: "Manage", headerBackTitle: "Tournament" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/setup"
        options={{ title: "Setup", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/registrations"
        options={{ title: "Registrations", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/pools"
        options={{ title: "Pools", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/bracket"
        options={{ title: "Bracket", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/schedule"
        options={{ title: "Schedule", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/details"
        options={{ title: "Name and listing", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/host/staff"
        options={{ title: "Staff", headerBackTitle: "Manage" }}
      />
      <Stack.Screen
        name="tournament/[slug]/scoreboard"
        options={{
          headerShown: false,
          presentation: "fullScreenModal",
          contentStyle: { backgroundColor: "#09090b" },
        }}
      />
      <Stack.Screen
        name="tournament/new"
        options={{ title: "Create tournament", headerBackTitle: "Tournaments" }}
      />
      <Stack.Screen
        name="tournament/[slug]/matches/[matchSlug]"
        options={{ headerBackTitle: "Back" }}
      />
    </Stack>
  );
}

function RootLayout() {
  const scheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts(FONT_SOURCES);

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  // On a load error the app still runs, in the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <AuthRecoveryHandler>
          <NotificationsRealtimeProvider>
            <PushNotificationProvider>
              <StatusBar style={scheme === "dark" ? "light" : "dark"} />
              <RootStack />
            </PushNotificationProvider>
          </NotificationsRealtimeProvider>
        </AuthRecoveryHandler>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(RootLayout);
