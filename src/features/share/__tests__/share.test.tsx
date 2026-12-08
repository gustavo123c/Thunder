import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { ShareComposer } from '../components/ShareComposer';
import type { ShareCardData } from '../share-card.store';

const mockCapture = jest.fn(async (_ref: unknown, _options: unknown) => 'file:///cache/card.jpg');
jest.mock('react-native-view-shot', () => ({
  captureRef: (ref: unknown, options: unknown) => mockCapture(ref, options),
}));

const mockShare = jest.fn(async (_url: string, _options: unknown) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: (url: string, options: unknown) => mockShare(url, options),
}));

const mockStartActivity = jest.fn(async (_action: string, _params: unknown) => ({}));
jest.mock('expo-intent-launcher', () => ({
  startActivityAsync: (action: string, params: unknown) => mockStartActivity(action, params),
}));

jest.mock('expo-file-system/legacy', () => ({
  getContentUriAsync: async (uri: string) => uri.replace('file://', 'content://'),
}));

const mockEncode = jest.fn(async (_frames: string[], output: string, _options: unknown) => output);
const mockEncoderAvailable = jest.fn(() => true);
jest.mock('@/services/video/route-video', () => ({
  isRouteVideoEncoderAvailable: () => mockEncoderAvailable(),
  encodeFramesToMp4: (frames: string[], output: string, options: unknown) =>
    mockEncode(frames, output, options),
}));

// A three-state timeline keeps the capture loop short in tests.
jest.mock('@/domain/share/route-video', () => {
  const actual = jest.requireActual('@/domain/share/route-video');
  return {
    ...actual,
    planRouteVideo: () => ({
      renders: [
        { route: 0, distance: 0, time: 0, pace: 0 },
        { route: 0.5, distance: 0, time: 0, pace: 0 },
        actual.FINAL_FRAME,
      ],
      sequence: [0, 0, 1, 2, 2, 2],
    }),
  };
});

const mockDeleted: string[] = [];
jest.mock('expo-file-system', () => {
  class Directory {
    uri = 'file:///cache/route-video';
    exists = false;
    delete() {}
    create() {}
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      const last = parts[parts.length - 1];
      this.uri = parts.length > 1 ? `file:///cache/route-video/${String(last)}` : String(last);
    }
    get exists() {
      return true;
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});

// Reduced motion keeps the looping preview (requestAnimationFrame) out of the tests.
jest.mock('@/theme/motion', () => ({
  ...jest.requireActual('@/theme/motion'),
  useReduceMotion: () => true,
}));

const mockPick = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (options: unknown) => mockPick(options),
}));

const card: ShareCardData = {
  startedAt: '2026-12-05T09:30:00.000Z',
  distanceM: 5020,
  movingTimeS: 1500,
  route: [
    [-46.65, -23.56],
    [-46.64, -23.55],
    [-46.63, -23.56],
  ],
  workoutLabel: '6× 400 m',
  badges: ['Novo recorde nos 5 km · 24:54'],
};

afterEach(() => {
  jest.clearAllMocks();
  mockDeleted.length = 0;
});

describe('ShareComposer', () => {
  it('shows the run on the card', async () => {
    await render(<ShareComposer card={card} />);
    expect(screen.getByTestId('share-card-distance')).toHaveTextContent('5,02');
    expect(screen.getByText('6× 400 m')).toBeOnTheScreen();
    expect(screen.getByText('Novo recorde nos 5 km · 24:54')).toBeOnTheScreen();
    expect(screen.getByText('THUNDER')).toBeOnTheScreen();
  });

  it('exports a Stories image through the share sheet when Stories cannot be opened', async () => {
    await render(<ShareComposer card={card} />);
    await fireEvent.press(screen.getByLabelText('Compartilhar no Instagram'));
    await waitFor(() => expect(mockShare).toHaveBeenCalled());
    expect(mockCapture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ format: 'jpg', width: 1080, height: 1920 }),
    );
    expect(mockShare).toHaveBeenCalledWith(
      'file:///cache/card.jpg',
      expect.objectContaining({ mimeType: 'image/jpeg' }),
    );
    expect(mockStartActivity).not.toHaveBeenCalled();
  });

  it('exports the feed format and a transparent sticker', async () => {
    await render(<ShareComposer card={card} />);
    await fireEvent.press(screen.getByText('Feed'));
    await fireEvent.press(screen.getByTestId('share-theme-sticker'));
    expect(screen.getByText(/Fundo transparente/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Outros apps'));
    await waitFor(() => expect(mockShare).toHaveBeenCalled());
    expect(mockCapture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ format: 'png', width: 1080, height: 1350 }),
    );
    expect(mockShare).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ mimeType: 'image/png' }),
    );
  });

  it('puts the stats over a photo from the library', async () => {
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///photo.jpg' }] });
    await render(<ShareComposer card={card} />);
    await fireEvent.press(screen.getByTestId('share-theme-photo'));
    expect(await screen.findByTestId('share-card-photo')).toBeOnTheScreen();
    expect(mockPick).toHaveBeenCalledWith(expect.objectContaining({ aspect: [9, 16] }));
    expect(screen.getByText('Trocar foto')).toBeOnTheScreen();
  });
});

describe('Route video', () => {
  it('captures each state of the card, encodes them in order and shares the MP4', async () => {
    let shot = 0;
    mockCapture.mockImplementation(async () => `file:///cache/frame-${shot++}.jpg`);
    await render(<ShareComposer card={card} />);
    await fireEvent.press(screen.getByText('Vídeo'));
    // The transparent sticker cannot be a video.
    expect(screen.queryByTestId('share-theme-sticker')).toBeNull();
    expect(screen.getByText(/movimento reduzido está ativado/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('share-video'));
    await waitFor(() => expect(mockShare).toHaveBeenCalled());

    expect(mockCapture).toHaveBeenCalledTimes(3);
    expect(mockCapture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ format: 'jpg', width: 1080, height: 1920 }),
    );
    expect(mockEncode).toHaveBeenCalledWith(
      [
        'file:///cache/frame-0.jpg',
        'file:///cache/frame-0.jpg',
        'file:///cache/frame-1.jpg',
        'file:///cache/frame-2.jpg',
        'file:///cache/frame-2.jpg',
        'file:///cache/frame-2.jpg',
      ],
      'file:///cache/route-video/thunder-corrida.mp4',
      expect.objectContaining({ fps: 30, width: 1080, height: 1920 }),
    );
    expect(mockShare).toHaveBeenCalledWith(
      'file:///cache/route-video/thunder-corrida.mp4',
      expect.objectContaining({ mimeType: 'video/mp4' }),
    );
    // The captured frames do not stay in the cache.
    expect(mockDeleted).toEqual([
      'file:///cache/frame-0.jpg',
      'file:///cache/frame-1.jpg',
      'file:///cache/frame-2.jpg',
    ]);
    expect(screen.getByLabelText('Gerar vídeo')).toBeOnTheScreen();
  });

  it('only previews where the encoder is not in the build (Expo Go)', async () => {
    mockEncoderAvailable.mockReturnValue(false);
    await render(<ShareComposer card={card} />);
    await fireEvent.press(screen.getByText('Vídeo'));
    expect(screen.getByTestId('share-video-unavailable')).toBeOnTheScreen();
    expect(screen.queryByTestId('share-video')).toBeNull();
    mockEncoderAvailable.mockReturnValue(true);
  });
});

describe('Instagram Stories on Android', () => {
  const original = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    process.env.EXPO_PUBLIC_FACEBOOK_APP_ID = '1234567890';
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    delete process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;
  });

  function load(): typeof import('../services/share-image') {
    let mod: typeof import('../services/share-image') | undefined;
    jest.isolateModules(() => {
      mod = jest.requireActual('../services/share-image');
    });
    return mod!;
  }

  it('opens Stories directly with the app id as source_application', async () => {
    const { canOpenInstagramStories, shareToInstagram } = load();
    expect(canOpenInstagramStories(false)).toBe(true);
    expect(canOpenInstagramStories(true)).toBe(false); // the sticker goes through the sheet
    await expect(shareToInstagram('file:///cache/card.jpg', false)).resolves.toBe('instagram');
    expect(mockStartActivity).toHaveBeenCalledWith(
      'com.instagram.share.ADD_TO_STORY',
      expect.objectContaining({
        data: 'content:///cache/card.jpg',
        type: 'image/*',
        extra: { source_application: '1234567890' },
      }),
    );
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('falls back to the share sheet when Instagram is not installed', async () => {
    mockStartActivity.mockRejectedValueOnce(new Error('ActivityNotFoundException'));
    const { shareToInstagram } = load();
    await expect(shareToInstagram('file:///cache/card.jpg', false)).resolves.toBe('sheet');
    expect(mockShare).toHaveBeenCalled();
  });

  it('uses the share sheet without an app id', async () => {
    delete process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;
    const { canOpenInstagramStories } = load();
    expect(canOpenInstagramStories(false)).toBe(false);
  });
});

describe('Instagram Stories on iOS', () => {
  const original = Platform.OS;
  const mockShareSingle = jest.fn(async (_options: unknown) => ({ success: true }));

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    process.env.EXPO_PUBLIC_FACEBOOK_APP_ID = '1234567890';
    jest.doMock('react-native-share', () => ({
      __esModule: true,
      default: { shareSingle: (options: unknown) => mockShareSingle(options) },
    }));
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    delete process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;
    jest.dontMock('react-native-share');
  });

  function load(): typeof import('../services/share-image') {
    let mod: typeof import('../services/share-image') | undefined;
    jest.isolateModules(() => {
      mod = jest.requireActual('../services/share-image');
    });
    return mod!;
  }

  it('puts the image on the Stories background through the pasteboard', async () => {
    const { canOpenInstagramStories, shareToInstagram } = load();
    expect(canOpenInstagramStories(false)).toBe(true);
    await expect(shareToInstagram('file:///cache/card.jpg', false)).resolves.toBe('instagram');
    expect(Linking.canOpenURL).toHaveBeenCalledWith('instagram-stories://share');
    expect(mockShareSingle).toHaveBeenCalledWith({
      social: 'instagramstories',
      appId: '1234567890',
      backgroundImage: 'file:///cache/card.jpg',
    });
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('sends the transparent card as a sticker', async () => {
    const { canOpenInstagramStories, shareToInstagram } = load();
    expect(canOpenInstagramStories(true)).toBe(true);
    await shareToInstagram('file:///cache/card.png', true);
    expect(mockShareSingle).toHaveBeenCalledWith(
      expect.objectContaining({ stickerImage: 'file:///cache/card.png' }),
    );
  });

  it('falls back to the share sheet when Instagram is not installed', async () => {
    jest.mocked(Linking.canOpenURL).mockResolvedValue(false);
    const { shareToInstagram } = load();
    await expect(shareToInstagram('file:///cache/card.jpg', false)).resolves.toBe('sheet');
    expect(mockShareSingle).not.toHaveBeenCalled();
    expect(mockShare).toHaveBeenCalled();
  });

  it('falls back when the native share fails', async () => {
    mockShareSingle.mockRejectedValueOnce(new Error('cancelled'));
    const { shareToInstagram } = load();
    await expect(shareToInstagram('file:///cache/card.jpg', false)).resolves.toBe('sheet');
  });
});
