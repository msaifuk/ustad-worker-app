import React, { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { createStackNavigator } from '@react-navigation/stack';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangGate } from './utils/i18n';
import { installCrashReporting, ErrorBoundary, setCurrentScreen } from './utils/crash';
import UpdateGate from './utils/UpdateGate';

// Report crashes to our server (and send any saved from last time).
installCrashReporting();
import LoginScreen from './screens/LoginScreen';
import DashboardScreen from './screens/DashboardScreen';
import CommissionScreen from './screens/CommissionScreen';
import AccountScreen from './screens/AccountScreen';
import DocumentsScreen from './screens/DocumentsScreen';
import RegisterScreen from './screens/RegisterScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import MyWorkScreen from './screens/MyWorkScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import BookingDetailScreen from './screens/BookingDetailScreen';
import ChatScreen from './screens/ChatScreen';
import ReviewsScreen from './screens/ReviewsScreen';

const Stack = createStackNavigator();

function AppNavigator() {
  // The app draws behind Android's bottom bar (edge-to-edge); keep every
  // screen above it so the last buttons can be tapped.
  const insets = useContext(SafeAreaInsetsContext);
  const bottom = insets ? insets.bottom : 0;

  const { worker, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1a1a2e' }}>
        <ActivityIndicator size="large" color="#6353f7" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false, cardStyle: { paddingBottom: bottom, backgroundColor: '#ffffff' } }}
      screenListeners={{
        state: (e) => {
          const st = e.data && e.data.state;
          if (st && st.routes) setCurrentScreen(st.routes[st.index].name);
        },
      }}
    >
      {worker ? (
        <>
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen name="Commission" component={CommissionScreen} />
          <Stack.Screen name="Account" component={AccountScreen} />
          <Stack.Screen name="Documents" component={DocumentsScreen} />
          <Stack.Screen name="BookingDetail" component={BookingDetailScreen} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Reviews" component={ReviewsScreen} />
          <Stack.Screen name="MyWork" component={MyWorkScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function RootLayout() {
  return (
    <LangGate>
      <ErrorBoundary>
        <UpdateGate>
          <AuthProvider>
            <AppNavigator />
          </AuthProvider>
        </UpdateGate>
      </ErrorBoundary>
    </LangGate>
  );
}