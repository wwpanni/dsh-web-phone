import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type NativeSessionModule = {
  clearDshCookies(url: string): Promise<boolean>;
};

const nativeModule: NativeSessionModule | null =
  Platform.OS === 'android'
    ? (requireOptionalNativeModule('DshSession') as NativeSessionModule | null)
    : null;

/**
 * Clear the DSH login cookie for the given DSH web address.
 *
 * DSH stores its browser credential in an HttpOnly cookie named
 * `dsh-remote-<base64url(sha256(origin))>`, so the page itself cannot remove it.
 * This asks the Android WebView cookie jar to expire that cookie for the URL's
 * origin without touching cookies of other saved DSH addresses.
 */
export async function clearDshCookies(url: string): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.clearDshCookies(url);
  } catch {
    return false;
  }
}
