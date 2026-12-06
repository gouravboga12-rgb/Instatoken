import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Alert,
  StatusBar,
  SafeAreaView,
  Platform,
  PermissionsAndroid,
  Share,
  Linking,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../context/AuthContext';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

interface WebContainerScreenProps {
  route: any;
  navigation: any;
}

export const WebContainerScreen: React.FC<WebContainerScreenProps> = ({
  route,
  navigation,
}) => {
  const { initialUrl, role } = route.params;
  const webViewRef = useRef<WebView>(null);

  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeRole, setActiveRole] = useState<'patient' | 'hospital'>(
    role === 'hospital' ? 'hospital' : 'patient'
  );

  useEffect(() => {
    setActiveRole(role === 'hospital' ? 'hospital' : 'patient');
  }, [role]);

  // Navigate WebView when new URL is passed via push notification or deep link
  useEffect(() => {
    if (route.params?.initialUrl && webViewRef.current) {
      webViewRef.current.injectJavaScript(`window.location.href = '${route.params.initialUrl}';`);
    }
  }, [route.params?.initialUrl, route.params?.timestamp]);

  useEffect(() => {
    try {
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        offlineAccess: false,
      });
    } catch (e) {
      console.warn('GoogleSignin configure error:', e);
    }

    if (Platform.OS === 'android') {
      try {
        PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]).catch(() => {});
      } catch (e) {}
    }

    const backAction = () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      if (activeRole === 'hospital' && webViewRef.current) {
        setActiveRole('patient');
        webViewRef.current.injectJavaScript(
          `window.__NATIVE_ROLE__ = 'patient'; window.location.href = 'https://instatoken.in/login'; true;`
        );
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    // Listen for notification taps to route patient to appointment pass
    const responseSub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data && (data.url || data.tokenId)) {
        const targetUrl = data.url || `https://instatoken.in/confirmation/${data.tokenId}`;
        webViewRef.current?.injectJavaScript(`window.location.href = '${targetUrl}';`);
      }
    });

    // Auto-register device push token strictly with active portal role
    registerPushToken(undefined, undefined, activeRole);

    return () => {
      backHandler.remove();
      responseSub.remove();
    };
  }, [canGoBack, activeRole]);

  const registerPushToken = async (
    patientPhone?: string,
    patientTokenId?: string,
    clientRole: 'patient' | 'hospital' = 'patient',
    hospitalId?: string
  ) => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status === 'granted') {
        const tokenData = await Notifications.getDevicePushTokenAsync();
        const fcmToken = tokenData?.data;
        if (fcmToken) {
          await axios.post('https://instatoken.in/api/notifications/register-token', {
            fcmToken,
            phone: clientRole === 'patient' ? patientPhone || undefined : undefined,
            tokenId: clientRole === 'patient' ? patientTokenId || undefined : undefined,
            hospitalId: clientRole === 'hospital' ? hospitalId || undefined : undefined,
            platform: Platform.OS,
            role: clientRole,
          });
        }
      }
    } catch (e) {
      // ignore registration errors
    }
  };

  const handleRequestLocation = async () => {
    try {
      // 1. Check if device location services are enabled
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        if (Platform.OS === 'android') {
          try {
            await Location.enableNetworkProviderAsync();
          } catch (e) {
            Alert.alert(
              'Location Services Off',
              'Please turn on your device GPS / Location switch to detect your exact area and nearby hospitals.',
              [{ text: 'OK' }]
            );
            return;
          }
        } else {
          Alert.alert(
            'Location Services Off',
            'Please turn on Location Services in phone settings to detect your exact area.',
            [{ text: 'OK' }]
          );
          return;
        }
      }

      // 2. Request permission if not granted
      let { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        const req = await Location.requestForegroundPermissionsAsync();
        status = req.status;
      }

      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'InstaToken needs location permission to calculate real-time hospital distances and detect your area. Please allow permission in App Settings.',
          [{ text: 'OK' }]
        );
        return;
      }

      // 3. Fetch exact GPS coordinates with High accuracy
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      if (loc && loc.coords) {
        const { latitude, longitude, accuracy } = loc.coords;
        const injectedScript = `
          if (window.__handleNativeLocation) {
            window.__handleNativeLocation(${JSON.stringify({
              lat: latitude,
              lng: longitude,
              accuracy: accuracy || 10,
            })});
          }
        `;
        webViewRef.current?.injectJavaScript(injectedScript);
      }
    } catch (err: any) {
      console.warn('Native GPS Location error:', err);
      try {
        const lastLoc = await Location.getLastKnownPositionAsync();
        if (lastLoc && lastLoc.coords) {
          const { latitude, longitude } = lastLoc.coords;
          const injectedScript = `
            if (window.__handleNativeLocation) {
              window.__handleNativeLocation(${JSON.stringify({
                lat: latitude,
                lng: longitude,
                accuracy: 50,
              })});
            }
          `;
          webViewRef.current?.injectJavaScript(injectedScript);
          return;
        }
      } catch (e) {}

      Alert.alert(
        'GPS Signal Unavailable',
        'Could not obtain GPS lock. Please check your device location switch and try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleMessage = async (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);

      if (data.type === 'LOGOUT') {
        const logoutRole = data.role || activeRole;
        try {
          const savedRole = await AsyncStorage.getItem('saved_active_role');
          if (savedRole === logoutRole) {
            await AsyncStorage.removeItem('saved_active_role');
          }
          if (logoutRole === 'patient') {
            await GoogleSignin.signOut().catch(() => {});
            const tokenData = await Notifications.getDevicePushTokenAsync().catch(() => null);
            if (tokenData?.data) {
              axios
                .post('https://instatoken.in/api/notifications/unregister-token', { fcmToken: tokenData.data })
                .catch(() => {});
            }
          }
        } catch (e) {}

        setActiveRole('patient');
        webViewRef.current?.injectJavaScript(
          `window.__NATIVE_ROLE__ = 'patient'; window.location.href = 'https://instatoken.in/login'; true;`
        );
      } else if (data.type === 'SWITCH_PORTAL') {
        const nextRole: 'patient' | 'hospital' = data.role === 'hospital' ? 'hospital' : 'patient';
        setActiveRole(nextRole);
        webViewRef.current?.injectJavaScript(`window.__NATIVE_ROLE__ = '${nextRole}'; true;`);
      } else if (data.type === 'GOOGLE_SIGN_IN') {
        await triggerNativeGoogleSignIn();
      } else if (data.type === 'REQUEST_GPS_LOCATION') {
        await handleRequestLocation();
      } else if (data.type === 'REGISTER_PUSH' || data.type === 'PATIENT_LOGGED_IN') {
        await AsyncStorage.setItem('saved_active_role', 'patient');
        await registerPushToken(data.phone, data.tokenId, 'patient');
      } else if (data.type === 'HOSPITAL_LOGGED_IN') {
        await AsyncStorage.setItem('saved_active_role', 'hospital');
        await registerPushToken(undefined, undefined, 'hospital', data.hospitalId);
      } else if (data.type === 'SHARE') {
        try {
          await Share.share({
            title: data.title || 'InstaToken Appointment Pass',
            message: data.text ? `${data.text}\n${data.url || ''}` : data.url,
            url: data.url,
          });
        } catch (e) {}
      } else if (data.type === 'OPEN_URL' || data.type === 'DOWNLOAD_PDF') {
        if (data.url) {
          Linking.openURL(data.url).catch(() => {});
        }
      } else if (data.type === 'HAPTIC_CHIME' || data.type === 'TOKEN_CALLED') {
        if (activeRole === 'hospital') return;
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          if (data.payload) {
            const tok = data.payload.tokenNo || '';
            const doc = (data.payload.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
            Speech.speak(`Token ${tok}, Doctor ${doc} is calling.`, {
              language: 'en-IN',
              rate: 0.95,
            });
          }
        } catch (e) {
          // ignore
        }
      }
    } catch (e) {
      // not a json message
    }
  };

  const triggerNativeGoogleSignIn = async () => {
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      // Clear cached native Google session so Android always shows the Gmail account selector
      try {
        await GoogleSignin.signOut();
      } catch (e) {}
      const response = await GoogleSignin.signIn();
      const profile = response.data?.user || (response as any).user;

      if (profile && profile.email) {
        const injectedScript = `
          if (window.__handleNativeGoogleLogin) {
            window.__handleNativeGoogleLogin(${JSON.stringify({
              name: profile.name,
              email: profile.email,
              picture: profile.photo,
              given_name: profile.givenName,
              family_name: profile.familyName,
            })});
          }
        `;
        webViewRef.current?.injectJavaScript(injectedScript);
      }
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        console.log('Google Sign in cancelled by user');
      } else {
        Alert.alert('Google Sign-In Error', error.message || 'Could not complete Google Sign-In.');
      }
    }
  };

  const injectedJavaScriptBeforeContentLoaded = `
    window.__IS_INSTATOKEN_NATIVE_APP__ = true;
    window.__NATIVE_ROLE__ = '${role}';
    try {
      const isHospitalPath = function() {
        const p = (window.location && window.location.pathname) || '';
        return (p.startsWith('/hospital/') || p === '/hospital' || p.startsWith('/hospital-login') || p.startsWith('/hospital-signup')) && !p.startsWith('/hospital-details') && !p.startsWith('/hospitals');
      };
      const origRemove = localStorage.removeItem.bind(localStorage);
      localStorage.removeItem = function(key) {
        origRemove(key);
        if (key === 'insta_user' && window.__NATIVE_ROLE__ === 'patient' && !isHospitalPath()) {
          window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'LOGOUT', role: 'patient' }));
        } else if ((key === 'insta_hospital_user' || key === 'insta_hospital_auth_token') && (window.__NATIVE_ROLE__ === 'hospital' || isHospitalPath())) {
          window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'LOGOUT', role: 'hospital' }));
        }
      };

      const origSet = localStorage.setItem.bind(localStorage);
      localStorage.setItem = function(key, val) {
        origSet(key, val);
        if (key === 'insta_user') {
          try {
            const u = JSON.parse(val);
            if (u && u.phone) {
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'REGISTER_PUSH',
                phone: u.phone,
                role: 'patient'
              }));
            }
          } catch(e) {}
        } else if (key === 'insta_hospital_user') {
          window.__NATIVE_ROLE__ = 'hospital';
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'HOSPITAL_LOGGED_IN',
            role: 'hospital'
          }));
        }
      };

      setTimeout(function() {
        try {
          if (window.__NATIVE_ROLE__ === 'patient' && !isHospitalPath()) {
            const raw = localStorage.getItem('insta_user');
            if (raw) {
              const u = JSON.parse(raw);
              if (u && u.phone) {
                window.ReactNativeWebView?.postMessage(JSON.stringify({
                  type: 'REGISTER_PUSH',
                  phone: u.phone,
                  role: 'patient'
                }));
              }
            }
          } else if (window.__NATIVE_ROLE__ === 'hospital' || isHospitalPath()) {
            const rawH = localStorage.getItem('insta_hospital_user');
            if (rawH) {
              window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'HOSPITAL_LOGGED_IN',
                role: 'hospital'
              }));
            }
          }
        } catch(e) {}
      }, 600);
    } catch(e) {}
    true;
  `;

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: activeRole === 'hospital' ? '#0F172A' : '#FFFFFF' },
      ]}
    >
      <StatusBar
        barStyle={activeRole === 'hospital' ? 'light-content' : 'dark-content'}
        backgroundColor={activeRole === 'hospital' ? '#0F172A' : '#FFFFFF'}
      />

      {/* Loading Progress Indicator */}
      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator
            size="small"
            color={activeRole === 'hospital' ? '#38BDF8' : '#0F52BA'}
          />
        </View>
      )}

      {/* 100% Full-Screen Web Panel - Zero Native Overlay */}
      <WebView
        ref={webViewRef}
        source={{ uri: initialUrl }}
        style={styles.webView}
        injectedJavaScriptBeforeContentLoaded={injectedJavaScriptBeforeContentLoaded}
        onMessage={handleMessage}
        onNavigationStateChange={(navState) => {
          setCanGoBack(navState.canGoBack);
          const navUrl = navState.url || '';
          if (navUrl.includes('instatoken.in')) {
            const isHospPortalUrl =
              (navUrl.includes('/hospital/') ||
                navUrl.includes('/hospital-login') ||
                navUrl.includes('/hospital-signup')) &&
              !navUrl.includes('/hospital-details') &&
              !navUrl.includes('/hospitals/');
            const detectedRole: 'patient' | 'hospital' = isHospPortalUrl ? 'hospital' : 'patient';
            setActiveRole((prev) => {
              if (prev !== detectedRole) {
                webViewRef.current?.injectJavaScript(`window.__NATIVE_ROLE__ = '${detectedRole}'; true;`);
              }
              return detectedRole;
            });
          }
        }}
        originWhitelist={['*']}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        geolocationEnabled={true}
        allowFileAccess={true}
        allowsBackForwardNavigationGestures={true}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={true}
        thirdPartyCookiesEnabled={true}
        sharedCookiesEnabled={true}
        mixedContentMode="compatibility"
        onShouldStartLoadWithRequest={(request) => {
          const url = request.url || '';
          const externalSchemes = [
            'tel:',
            'mailto:',
            'whatsapp:',
            'intent:',
            'upi:',
            'tez:',
            'phonepe:',
            'paytmmp:',
            'gpay:',
            'bhim:',
            'credpay:',
            'amazonpay:',
            'mobikwik:',
            'freecharge:',
            'razorpay:',
          ];
          if (externalSchemes.some(s => url.startsWith(s)) || url.includes('api.whatsapp.com')) {
            if (url.startsWith('intent://')) {
              const schemeMatch = url.match(/;scheme=([^;]+)/i);
              const fallbackMatch = url.match(/;S\.browser_fallback_url=([^;]+)/);
              const body = url.replace(/^intent:\/\//i, '').split('#Intent')[0];
              const fallbackUrl = fallbackMatch?.[1] ? decodeURIComponent(fallbackMatch[1]) : '';
              if (schemeMatch?.[1]) {
                Linking.openURL(`${schemeMatch[1]}://${body}`).catch(() => {
                  if (fallbackUrl) Linking.openURL(fallbackUrl).catch(() => {});
                  else Linking.openURL(url).catch(() => {});
                });
              } else if (fallbackUrl) {
                Linking.openURL(fallbackUrl).catch(() => {});
              } else {
                Linking.openURL(url).catch(() => {});
              }
            } else {
              Linking.openURL(url).catch(() => {});
            }
            return false;
          }
          return true;
        }}
        pullToRefreshEnabled={true}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0,
  },
  loader: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    zIndex: 99,
    alignItems: 'center',
  },
  webView: {
    flex: 1,
  },
});
