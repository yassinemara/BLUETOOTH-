import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export const initOTA = async () => {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch (e) {
    console.error('OTA Init Error:', e);
  }
};

export const openGitHubUpdates = async (repoUrl: string) => {
  await Browser.open({ url: repoUrl });
};
