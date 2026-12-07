/**
 * Turns the share card into an image and hands it to Instagram or to the system share
 * sheet.
 *
 * Instagram Stories can be opened directly only on Android and only with a Meta (Facebook)
 * App ID (`EXPO_PUBLIC_FACEBOOK_APP_ID`), which Instagram requires as `source_application`.
 * iOS needs native pasteboard code that Expo Go does not have. Everywhere else the image
 * goes through the share sheet, where Instagram → Stories/Feed is one of the options.
 */
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { EXPORT_SIZE, type ShareFormat } from '../themes';

// Public value (it ships in the bundle); optional, see .env.example.
const FACEBOOK_APP_ID = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID ?? '';

const INSTAGRAM_STORY_ACTION = 'com.instagram.share.ADD_TO_STORY';
const FLAG_GRANT_READ_URI_PERMISSION = 1;
/** If Instagram is missing, the intent fails at once; after this, assume it opened. */
const OPEN_GRACE_MS = 1200;

export type ShareOutcome = 'instagram' | 'sheet' | 'unavailable';

/** Whether "Compartilhar no Instagram" can open Stories directly (background images only). */
export function canOpenInstagramStories(transparent: boolean): boolean {
  return Platform.OS === 'android' && FACEBOOK_APP_ID.length > 0 && !transparent;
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

/** Stories directly when possible; otherwise the share sheet. */
export async function shareToInstagram(uri: string, transparent: boolean): Promise<ShareOutcome> {
  if (canOpenInstagramStories(transparent) && (await openInstagramStories(uri))) {
    return 'instagram';
  }
  return shareImage(uri, transparent);
}
