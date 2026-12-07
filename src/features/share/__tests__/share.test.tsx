import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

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
