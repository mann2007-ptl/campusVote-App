import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider } from '../context/AuthContext';
import { COLORS } from '../constants/colors';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: COLORS.surface,
          },
          headerTintColor: COLORS.text,
          headerTitleStyle: {
            fontWeight: '800',
            fontSize: 17,
            color: COLORS.text,
          },
          contentStyle: {
            backgroundColor: COLORS.background,
          },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="home" options={{ title: 'CampusVote', headerBackVisible: false }} />
        <Stack.Screen name="join" options={{ title: 'Join Election' }} />
        <Stack.Screen name="candidates" options={{ title: 'Candidate Roster' }} />
        <Stack.Screen name="vote" options={{ title: 'Confirm Ballot' }} />
        <Stack.Screen name="receipt" options={{ title: 'Ballot Sealed', headerBackVisible: false }} />
        <Stack.Screen name="results" options={{ title: 'Live Election Results' }} />
        <Stack.Screen name="candidate-register" options={{ title: 'Candidate Registration' }} />
        <Stack.Screen name="admin" options={{ title: 'Commissioner Desk' }} />
      </Stack>
    </AuthProvider>
  );
}
