import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { AuthProvider } from './src/context/AuthContext';
import { SocketProvider } from './src/context/SocketContext';
import { AppProvider } from './src/context/AppContext';
import { RootNavigator } from './src/navigation/RootNavigator';

// ─── High-Priority Foreground Notification Presentation ───────────────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function App() {
  useEffect(() => {
    // Configure high-priority Android notification channel for Doctor Calling
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('doctor-calling-v2', {
        name: 'Doctor Calling & Turn Alerts',
        description: 'Loud alert and vibration when doctor calls your token',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 200, 500, 200, 600],
        lightColor: '#0055FE',
        sound: 'doctor_calling.wav',
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
      }).catch(() => {});
    }

    // Request notification permission on Android 13+ & iOS
    Notifications.requestPermissionsAsync().catch(() => {});

    // Speak & vibrate natively whenever a TOKEN_CALLED FCM push arrives in foreground/active app
    const recvSub = Notifications.addNotificationReceivedListener((notif) => {
      try {
        const data: any = notif?.request?.content?.data;
        if (data && data.type === 'TOKEN_CALLED') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          const tok = data.tokenNo || '';
          const doc = String(data.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
          Speech.speak(`Token ${tok}, Doctor ${doc} is calling.`, {
            language: 'en-IN',
            rate: 0.95,
          });
        }
      } catch (e) {}
    });

    return () => {
      recvSub.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SocketProvider>
          <AppProvider>
            <StatusBar style="dark" backgroundColor="#FFFFFF" />
            <RootNavigator />
          </AppProvider>
        </SocketProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
