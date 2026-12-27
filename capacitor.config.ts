// Capacitor configuration for packaging Eastud as an Android APK.
// Install @capacitor/cli and @capacitor/android locally when ready to build in Android Studio.

const config = {
  appId: 'com.suloro.eastud',
  appName: 'Eastud',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#18181B',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_taskflow',
      iconColor: '#18181B',
    },
  },
};

export default config;
