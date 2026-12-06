// Root Navigator — Night Pitch Dark Theme & Smooth Transitions
import React from 'react';
import { NavigationContainer, DarkTheme, DefaultTheme, NavigationState } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../hooks/useAuth';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';
import { PeladaDetailsScreen } from '../screens/pelada/PeladaDetailsScreen';
import { GroupScreen } from '../screens/pelada/GroupScreen';
import { ManageMembersScreen } from '../screens/pelada/ManageMembersScreen';
import { LivePeladaScreen } from '../screens/pelada/LivePeladaScreen';
import { PostGameScreen } from '../screens/pelada/PostGameScreen';
import { CreatePeladaScreen } from '../screens/pelada/CreatePeladaScreen';
import { NotificationsScreen } from '../screens/home/NotificationsScreen';
import { VerifyEmailScreen } from '../screens/auth/VerifyEmailScreen';
import { ActivityIndicator, View } from 'react-native';
import { colors, themeState } from '../constants/theme';

export type AppStackParamList = {
  MainTabs: undefined;
  /** grupo (ex.: INFUT): qualquer edicao da serie serve, a tela abre a mais nova */
  Group: { peladaId: string };
  PeladaDetails: { peladaId: string; quickRsvp?: boolean };
  ManageMembers: { peladaId: string };
  LivePelada: { peladaId: string; openConfigOnStart?: boolean };
  PostGame: { peladaId: string };
  CreatePelada: undefined;
  Notifications: undefined;
};

const AppStack = createNativeStackNavigator<AppStackParamList>();

function buildNavTheme() {
  const base = themeState.mode === 'light' ? DefaultTheme : DarkTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.textPrimary,
      border: colors.border,
      notification: colors.primary,
    },
  };
}

// Guarda a tela atual para que trocar a paleta (que remonta a arvore) nao volte ao inicio
let savedNavState: NavigationState | undefined;

function AuthenticatedStack() {
  return (
    <AppStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade_from_bottom',
      }}
    >
      <AppStack.Screen name="MainTabs" component={MainTabs} />
      <AppStack.Screen
        name="Group"
        component={GroupScreen}
        options={{ animation: 'slide_from_right' }}
      />
      <AppStack.Screen
        name="PeladaDetails"
        component={PeladaDetailsScreen}
        options={{ animation: 'slide_from_right' }}
      />
      <AppStack.Screen
        name="ManageMembers"
        component={ManageMembersScreen}
        options={{ animation: 'slide_from_right' }}
      />
      <AppStack.Screen
        name="LivePelada"
        component={LivePeladaScreen}
        options={{ animation: 'fade_from_bottom' }}
      />
      <AppStack.Screen
        name="PostGame"
        component={PostGameScreen}
        options={{ animation: 'fade_from_bottom' }}
      />
      <AppStack.Screen
        name="CreatePelada"
        component={CreatePeladaScreen}
        options={{ animation: 'slide_from_bottom' }}
      />
      <AppStack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ animation: 'slide_from_right', title: 'Notificações' }}
      />
    </AppStack.Navigator>
  );
}

export function RootNavigator() {
  const { isAuthenticated, isLoading, needsEmailVerification } = useAuth();

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (needsEmailVerification) {
    return <VerifyEmailScreen />;
  }

  return (
    <NavigationContainer
      theme={buildNavTheme()}
      initialState={savedNavState}
      onStateChange={(state) => {
        savedNavState = state;
      }}
    >
      {isAuthenticated ? <AuthenticatedStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
