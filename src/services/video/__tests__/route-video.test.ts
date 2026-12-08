import { requireOptionalNativeModule } from 'expo';

import { encodeFramesToMp4, isRouteVideoEncoderAvailable } from '../route-video';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

it('is unavailable without the native module (Expo Go, older builds)', async () => {
  jest.mocked(requireOptionalNativeModule).mockReturnValue(null);
  expect(isRouteVideoEncoderAvailable()).toBe(false);
  await expect(
    encodeFramesToMp4(['a.jpg'], 'out.mp4', { fps: 30, width: 2, height: 2 }),
  ).rejects.toThrow();
});

it('passes the frames and the video size to the native encoder', async () => {
  const encodeFrames = jest.fn(async () => 'file:///cache/out.mp4');
  jest.mocked(requireOptionalNativeModule).mockReturnValue({ encodeFrames });
  expect(isRouteVideoEncoderAvailable()).toBe(true);
  await expect(
    encodeFramesToMp4(['a.jpg', 'a.jpg', 'b.jpg'], 'file:///cache/out.mp4', {
      fps: 30,
      width: 1080,
      height: 1920,
    }),
  ).resolves.toBe('file:///cache/out.mp4');
  expect(encodeFrames).toHaveBeenCalledWith(
    ['a.jpg', 'a.jpg', 'b.jpg'],
    'file:///cache/out.mp4',
    30,
    1080,
    1920,
  );
});
