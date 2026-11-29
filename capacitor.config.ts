import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.rimai.app',
  appName: 'RimAI',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#04060c',
  },
};

export default config;
