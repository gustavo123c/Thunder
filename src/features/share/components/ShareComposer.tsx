import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { haptic } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { showToast } from '@/components/ui/Toast';
import {
  FINAL_FRAME,
  ROUTE_VIDEO,
  type VideoFrame,
  videoFrameAt,
} from '@/domain/share/route-video';
import { isRouteVideoEncoderAvailable } from '@/services/video/route-video';
import { useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

import {
  canOpenInstagramStories,
  captureCard,
  type ShareOutcome,
  shareImage,
  shareToInstagram,
} from '../services/share-image';
import { createRouteVideo, shareVideo } from '../services/share-video';
import type { ShareCardData } from '../share-card.store';
import {
  CARD_SIZE,
  type ShareFormat,
  SHARE_THEMES,
  shareTheme,
  type ShareThemeId,
} from '../themes';
import { ShareCard, type ShareCardHandle } from './ShareCard';

type ShareKind = ShareFormat | 'video';

const FORMATS = [
  { value: 'story', label: 'Stories' },
  { value: 'feed', label: 'Feed' },
  { value: 'video', label: 'Vídeo' },
] as const satisfies readonly { value: ShareKind; label: string }[];

/** Resolves after the next two frames, so a state change is on screen before a capture. */
const nextPaint = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

/** Loops the video timeline in the preview while `active`. */
function usePreviewFrame(active: boolean): VideoFrame {
  const [frame, setFrame] = useState<VideoFrame>(FINAL_FRAME);
  useEffect(() => {
    if (!active) return;
    let id = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      setFrame(videoFrameAt(((now - start) / 1000) % ROUTE_VIDEO.durationS));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);
  return frame;
}

/** Side margins of the screen plus room for the controls under the preview. */
const PREVIEW_MARGIN = 48;
const PREVIEW_MAX_HEIGHT_RATIO = 0.56;

type ShareComposerProps = {
  card: ShareCardData;
};

/**
 * Chooses format and theme, previews the card at the size it will be shared and sends it
 * to Instagram (Stories directly where the platform allows) or to any other app.
 */
export function ShareComposer({ card }: ShareComposerProps) {
  const theme = useThemeColors();
  const window = useWindowDimensions();
  const cardRef = useRef<ShareCardHandle>(null);
  const [kind, setKind] = useState<ShareKind>('story');
  const [themeId, setThemeId] = useState<ShareThemeId>('storm');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState<'instagram' | 'other' | 'video' | null>(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoFrame, setVideoFrame] = useState<VideoFrame>(FINAL_FRAME);
  const reduceMotion = useReduceMotion();
  const video = kind === 'video';
  const format: ShareFormat = video ? 'story' : kind;
  const previewFrame = usePreviewFrame(video && !reduceMotion && busy !== 'video');
  const encoderAvailable = isRouteVideoEncoderAvailable();
  const themes = video ? SHARE_THEMES.filter((option) => option.id !== 'sticker') : SHARE_THEMES;

  const selected = shareTheme(themeId);
  const transparent = themeId === 'sticker';
  const size = CARD_SIZE[format];
  const scale = Math.min(
    (window.width - PREVIEW_MARGIN) / size.width,
    (window.height * PREVIEW_MAX_HEIGHT_RATIO) / size.height,
  );
  const direct = canOpenInstagramStories(transparent);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: format === 'story' ? [9, 16] : [4, 5],
      quality: 0.9,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) {
      setPhotoUri(asset.uri);
      setThemeId('photo');
    }
  }

  function chooseTheme(id: ShareThemeId) {
    haptic('selection');
    setThemeId(id);
    if (id === 'photo' && !photoUri) void pickPhoto();
  }

  function chooseKind(next: ShareKind) {
    setKind(next);
    // A video has no transparency: the sticker becomes the default theme.
    if (next === 'video' && themeId === 'sticker') setThemeId('storm');
  }

  async function makeVideo() {
    if (busy) return;
    setBusy('video');
    setVideoProgress(0);
    try {
      const uri = await createRouteVideo({
        showFrame: (frame) => {
          setVideoFrame(frame);
          return nextPaint();
        },
        capture: () => captureCard(cardRef, 'story', false),
        onProgress: setVideoProgress,
      });
      if ((await shareVideo(uri)) === 'unavailable') {
        showToast('Este aparelho não permite compartilhar vídeos por aqui.');
      }
    } catch {
      showToast('Não foi possível gerar o vídeo. Tente de novo.');
    } finally {
      setBusy(null);
      setVideoFrame(FINAL_FRAME);
    }
  }

  async function send(target: 'instagram' | 'other') {
    if (busy) return;
    setBusy(target);
    try {
      const uri = await captureCard(cardRef, format, transparent);
      const outcome: ShareOutcome =
        target === 'instagram'
          ? await shareToInstagram(uri, transparent)
          : await shareImage(uri, transparent);
      if (outcome === 'unavailable') {
        showToast('Este aparelho não permite compartilhar imagens por aqui.');
      }
    } catch {
      showToast('Não foi possível gerar a imagem. Tente de novo.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentContainerClassName="gap-6 px-6 pb-12 pt-5"
      showsVerticalScrollIndicator={false}
    >
      {/* The card is laid out at full size and scaled down for the preview; the capture
          uses the unscaled view, so the image does not depend on the screen size. */}
      <View
        testID="share-preview"
        className="self-center overflow-hidden rounded-2xl"
        style={{
          width: size.width * scale,
          height: size.height * scale,
          // A dark backdrop shows the white text of the transparent sticker.
          backgroundColor: transparent ? '#3A3D45' : theme.ink[700],
        }}
      >
        <View
          style={{
            width: size.width,
            height: size.height,
            transform: [
              { translateX: ((scale - 1) * size.width) / 2 },
              { translateY: ((scale - 1) * size.height) / 2 },
              { scale },
            ],
          }}
        >
          <ShareCard
            ref={cardRef}
            card={card}
            format={format}
            theme={selected}
            photoUri={photoUri}
            frame={
              busy === 'video' ? videoFrame : video && !reduceMotion ? previewFrame : undefined
            }
          />
        </View>
      </View>

      <SegmentedControl
        options={FORMATS}
        value={kind}
        onChange={chooseKind}
        accessibilityLabel="Formato"
      />

      <View className="gap-3">
        <Text className="font-mono-medium text-[11px] uppercase tracking-[1.4px] text-ink-400">
          Estilo
        </Text>
        <View accessibilityRole="radiogroup" className="flex-row justify-between">
          {themes.map((option) => {
            const active = option.id === themeId;
            return (
              <Pressable
                key={option.id}
                testID={`share-theme-${option.id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={option.label}
                onPress={() => chooseTheme(option.id)}
                className="min-h-[44px] min-w-[52px] items-center gap-1.5 active:opacity-70"
              >
                <View
                  className="h-11 w-11 items-center justify-center rounded-full"
                  style={{
                    borderWidth: 2,
                    borderColor: active ? '#FC4C02' : 'transparent',
                  }}
                >
                  <View
                    className="h-8 w-8 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: option.swatch,
                      borderWidth: option.id === 'sticker' || option.id === 'light' ? 1 : 0,
                      borderColor: theme.ink[500],
                      borderStyle: option.id === 'sticker' ? 'dashed' : 'solid',
                    }}
                  />
                </View>
                <Text
                  className={`text-[12px] ${active ? 'font-semibold text-ink-50' : 'text-ink-400'}`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {themeId === 'photo' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void pickPhoto()}
            hitSlop={8}
            className="self-start py-1 active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-accent">
              {photoUri ? 'Trocar foto' : 'Escolher foto'}
            </Text>
          </Pressable>
        ) : null}
        {themeId === 'sticker' ? (
          <Text className="text-[13px] leading-[19px] text-ink-400">
            Fundo transparente: no Instagram, cole sobre uma foto sua nos Stories.
          </Text>
        ) : null}
      </View>

      {video ? (
        <View className="gap-3">
          {reduceMotion ? (
            <Text className="text-[13px] leading-[19px] text-ink-400">
              Prévia sem animação porque o movimento reduzido está ativado no aparelho. O vídeo
              gerado é animado.
            </Text>
          ) : null}
          {encoderAvailable ? (
            <>
              <Button
                testID="share-video"
                label={
                  busy === 'video'
                    ? `Gerando vídeo… ${Math.round(videoProgress * 100)}%`
                    : 'Gerar vídeo'
                }
                icon="videocam-outline"
                loading={busy === 'video'}
                disabled={busy !== null}
                onPress={() => void makeVideo()}
              />
              <Text className="text-center text-[13px] leading-[19px] text-ink-400">
                Vídeo de 10 segundos em 9:16. Na próxima tela, escolha Instagram e depois Reels.
              </Text>
            </>
          ) : (
            <Text
              testID="share-video-unavailable"
              className="text-[13px] leading-[19px] text-ink-400"
            >
              Gerar o vídeo precisa da versão instalada do app. No Expo Go, só a prévia funciona.
            </Text>
          )}
        </View>
      ) : (
        <View className="gap-3">
          <Button
            label="Compartilhar no Instagram"
            icon="logo-instagram"
            loading={busy === 'instagram'}
            disabled={busy !== null}
            onPress={() => void send('instagram')}
          />
          {!direct ? (
            <Text className="text-center text-[13px] leading-[19px] text-ink-400">
              Na próxima tela, escolha Instagram e depois Stories ou Feed.
            </Text>
          ) : null}
          <Button
            label="Outros apps"
            icon="share-outline"
            variant="secondary"
            loading={busy === 'other'}
            disabled={busy !== null}
            onPress={() => void send('other')}
          />
        </View>
      )}
    </ScrollView>
  );
}
