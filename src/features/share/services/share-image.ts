/**
 * Turns the share card into an image and hands it to Instagram or to the system share
 * sheet.
 *
 * Instagram Stories opens directly only with a Meta (Facebook) App ID
 * (`EXPO_PUBLIC_FACEBOOK_APP_ID`), which Instagram requires as `source_application`:
 * - Android: the `ADD_TO_STORY` intent (background images only);
 * - iOS: react-native-share writes the image to the pasteboard the way Instagram expects
 *   and opens `instagram-stories://share` (background image, or the transparent card as a
 *   sticker). It is native code, so not in Expo Go; `instagram-stories` must be in
 *   `LSApplicationQueriesSchemes` (react-native-share plugin in app.json).
 * Everywhere else, or when Instagram is not installed, the image goes through the share
 * sheet, where Instagram → Stories/Feed is one of the options.
 */
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Linking, Platform, type View } from 'react-native';
import type { Social } from 'react-native-share';
import { captureRef } from 'react-native-view-shot';

import { isExpoGo } from '@/lib/runtime';

import { EXPORT_SIZE, type ShareFormat } from '../themes';

// Public value (it ships in the bundle); optional, see .env.example.
const FACEBOOK_APP_ID = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID ?? '';

const INSTAGRAM_STORY_ACTION = 'com.instagram.share.ADD_TO_STORY';
const FLAG_GRANT_READ_URI_PERMISSION = 1;
/** If Instagram is missing, the intent fails at once; after this, assume it opened. */
const OPEN_GRACE_MS = 1200;

export type ShareOutcome = 'instagram' | 'sheet' | 'unavailable';

/** Background behind the transparent card when it goes to Stories as a sticker (iOS). */
const STICKER_BACKDROP = { top: '#0B0F14', bottom: '#1C2230' } as const;

/** Whether "Compartilhar no Instagram" can try to open Stories directly. */
export function canOpenInstagramStories(transparent: boolean): boolean {
  if (FACEBOOK_APP_ID.length === 0) return false;
  if (Platform.OS === 'android') return !transparent;
  return Platform.OS === 'ios' && !isExpoGo;
}

/** Renders the card at the Instagram size. PNG keeps the sticker's transparency. */
export async function captureCard(
  ref: RefObject<ComponentRef<typeof View> | null>,
  format: ShareFormat,
  transparent: boolean,
): Promise<string> {
  const size = EXPORT_SIZE[format];
  return captureRef(ref, {
    format: transparent ? 'png' : 'jpg',
    quality: 0.95,
    width: size.width,
    height: size.height,
    result: 'tmpfile',
  });
}

/** Opens the system share sheet with the image. */
export async function shareImage(uri: string, transparent: boolean): Promise<ShareOutcome> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(uri, {
    mimeType: transparent ? 'image/png' : 'image/jpeg',
    UTI: transparent ? 'public.png' : 'public.jpeg',
    dialogTitle: 'Compartilhar corrida',
  });
  return 'sheet';
}

async function openInstagramStories(uri: string): Promise<boolean> {
  try {
    const contentUri = await FileSystem.getContentUriAsync(uri);
    const started = IntentLauncher.startActivityAsync(INSTAGRAM_STORY_ACTION, {
      data: contentUri,
      type: 'image/*',
      flags: FLAG_GRANT_READ_URI_PERMISSION,
      extra: { source_application: FACEBOOK_APP_ID },
    }).then(
      () => true,
      () => false,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const grace = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), OPEN_GRACE_MS);
    });
    try {
      return await Promise.race([started, grace]);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

type NativeShare = typeof import('react-native-share').default;

/** react-native-share, loaded only where its native code exists (never in Expo Go). */
function loadNativeShare(): NativeShare | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-share') as typeof import('react-native-share')).default;
  } catch {
    return null;
  }
}

async function openInstagramStoriesIos(uri: string, transparent: boolean): Promise<boolean> {
  try {
    if (!(await Linking.canOpenURL('instagram-stories://share'))) return false;
    const share = loadNativeShare();
    if (!share) return false;
    await share.shareSingle({
      social: 'instagramstories' as Social.InstagramStories,
      appId: FACEBOOK_APP_ID,
      ...(transparent
        ? {
            stickerImage: uri,
            backgroundTopColor: STICKER_BACKDROP.top,
            backgroundBottomColor: STICKER_BACKDROP.bottom,
          }
        : { backgroundImage: uri }),
    });
    return true;
  } catch {
    return false;
  }
}

/** Stories directly when possible; otherwise the share sheet. */
export async function shareToInstagram(uri: string, transparent: boolean): Promise<ShareOutcome> {
  if (canOpenInstagramStories(transparent)) {
    const opened =
      Platform.OS === 'ios'
        ? await openInstagramStoriesIos(uri, transparent)
        : await openInstagramStories(uri);
    if (opened) return 'instagram';
  }
  return shareImage(uri, transparent);
}
