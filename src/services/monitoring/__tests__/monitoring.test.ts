const mockSentry = {
  init: jest.fn(),
  setUser: jest.fn(),
  wrap: jest.fn((root: unknown) => ({ wrapped: root })),
  withScope: jest.fn(),
  captureMessage: jest.fn(),
};
jest.mock('@sentry/react-native', () => mockSentry);
jest.mock('expo-updates', () => ({ channel: 'preview' }));

const mockRuntime = { isExpoGo: false };
jest.mock('@/lib/runtime', () => ({
  get isExpoGo() {
    return mockRuntime.isExpoGo;
  },
}));

const DSN = 'https://public@o0.ingest.sentry.io/0';

function load() {
  let mod!: typeof import('../index');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('../index');
  });
  return mod;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRuntime.isExpoGo = false;
  delete process.env.EXPO_PUBLIC_SENTRY_DSN;
});

it('stays off without a DSN', () => {
  const monitoring = load();
  expect(monitoring.initMonitoring()).toBe(false);
  monitoring.setMonitoringUser('u1');
  monitoring.reportIssue('x');
  expect(mockSentry.init).not.toHaveBeenCalled();
  expect(mockSentry.setUser).not.toHaveBeenCalled();
  expect(mockSentry.withScope).not.toHaveBeenCalled();
  const Root = () => null;
  expect(monitoring.wrapRoot(Root)).toBe(Root);
});

it('stays off in Expo Go even with a DSN', () => {
  process.env.EXPO_PUBLIC_SENTRY_DSN = DSN;
  mockRuntime.isExpoGo = true;
  expect(load().initMonitoring()).toBe(false);
  expect(mockSentry.init).not.toHaveBeenCalled();
});

it('initialises without personal data and scrubs every event', () => {
  process.env.EXPO_PUBLIC_SENTRY_DSN = DSN;
  const monitoring = load();
  expect(monitoring.initMonitoring()).toBe(true);

  const options = mockSentry.init.mock.calls[0][0];
  expect(options).toMatchObject({
    dsn: DSN,
    environment: 'preview',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
  });
  expect(options.tracesSampleRate).toBeUndefined();
  const event = options.beforeSend({ user: { id: 'u1', email: 'a@b.co' } });
  expect(event.user).toEqual({ id: 'u1' });

  monitoring.setMonitoringUser('u1');
  expect(mockSentry.setUser).toHaveBeenLastCalledWith({ id: 'u1' });
  monitoring.setMonitoringUser(null);
  expect(mockSentry.setUser).toHaveBeenLastCalledWith(null);
});
