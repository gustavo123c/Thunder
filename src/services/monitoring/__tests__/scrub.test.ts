import type { ErrorEvent } from '@sentry/react-native';

import { FILTERED, scrubBreadcrumb, scrubEvent, scrubText, scrubUrl, scrubValue } from '../scrub';

const USER_ID = '7f0c2a52-0000-4000-8000-000000000001';

describe('scrubText', () => {
  it('masks e-mails, coordinate pairs and tokens', () => {
    expect(scrubText('signup failed for ana.souza+run@gmail.com')).toBe(
      'signup failed for [email]',
    );
    expect(scrubText('bad point -23.550520, -46.633308 dropped')).toBe(
      'bad point [coords] dropped',
    );
    expect(scrubText('POINT(-46.633308 -23.550520)')).toBe('POINT([coords])');
    expect(scrubText('jwt eyJhbGciOi.eyJzdWIiOi.abc_DEF-123')).toBe('jwt [token]');
  });

  it('keeps ordinary messages intact', () => {
    expect(scrubText('Network request failed (5.2 s)')).toBe('Network request failed (5.2 s)');
  });
});

describe('scrubUrl', () => {
  it('drops query strings, which carry Supabase filters', () => {
    expect(scrubUrl('https://x.supabase.co/rest/v1/pain_logs?user_id=eq.123&select=*')).toBe(
      'https://x.supabase.co/rest/v1/pain_logs',
    );
    expect(scrubUrl('thunder://run/abc#token=1')).toBe('thunder://run/abc');
  });
});

describe('scrubValue', () => {
  it('filters personal, health and location keys at any depth', () => {
    const input = {
      run: {
        id: 'r1',
        distance_m: 5000,
        route: [[-46.6, -23.5]],
        start_point: 'POINT(0 0)',
        points: [{ lat: -23.5, lng: -46.6 }],
      },
      profile: { full_name: 'Ana Souza', username: 'ana', email: 'a@b.co', weight_kg: 60 },
      pains: [{ region: 'knee', intensity: 7 }],
      anamnese: { par_q: { q1: true } },
      health_consent_at: '2026-01-01',
      run_feedback: { effort: 8 },
    };
    expect(scrubValue(input)).toEqual({
      run: { id: 'r1', distance_m: 5000, route: FILTERED, start_point: FILTERED, points: FILTERED },
      profile: { full_name: FILTERED, username: FILTERED, email: FILTERED, weight_kg: FILTERED },
      pains: FILTERED,
      anamnese: FILTERED,
      health_consent_at: FILTERED,
      run_feedback: FILTERED,
    });
  });

  it('stops at a maximum depth', () => {
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 12; i += 1) deep = { child: deep };
    expect(JSON.stringify(scrubValue(deep))).toContain(FILTERED);
  });
});

describe('scrubEvent', () => {
  const event: ErrorEvent = {
    type: undefined,
    message: 'failed for ana@x.com',
    user: { id: USER_ID, email: 'ana@x.com', username: 'ana', ip_address: '10.0.0.1', name: 'Ana' },
    server_name: 'Ana’s iPhone',
    exception: {
      values: [
        {
          type: 'Error',
          value: 'GPS fix at -23.550520,-46.633308 rejected',
          stacktrace: { frames: [{ filename: 'app.js', lineno: 1, vars: { password: 'x' } }] },
        },
      ],
    },
    request: {
      url: 'https://x.supabase.co/rest/v1/runs?id=eq.1',
      data: { a: 1 },
      headers: { a: 'b' },
    },
    contexts: {
      app: { app_name: 'Thunder', app_version: '0.1.0' },
      os: { name: 'iOS', version: '19.0' },
      device: { name: 'Ana’s iPhone', model: 'iPhone16,1' },
      ota_updates: { update_id: 'abc', channel: 'production' },
      user_profile: { full_name: 'Ana' },
      store: { health: { pains: [] } },
    },
    extra: { payload: { location: 'x' }, attempt: 2 },
    tags: { screen: 'home' },
    breadcrumbs: [
      { category: 'console', message: 'profile {"full_name":"Ana"}' },
      {
        category: 'fetch',
        data: { url: 'https://x.supabase.co/rest/v1/pain_logs?user_id=eq.1', status_code: 500 },
      },
    ],
  };

  const scrubbed = scrubEvent(event);

  it('keeps only the anonymous user id', () => {
    expect(scrubbed.user).toEqual({ id: USER_ID });
    expect(scrubbed.server_name).toBeUndefined();
  });

  it('masks messages and exception values, and drops local variables', () => {
    expect(scrubbed.message).toBe('failed for [email]');
    const exception = scrubbed.exception?.values?.[0];
    expect(exception?.value).toBe('GPS fix at [coords] rejected');
    expect(exception?.stacktrace?.frames?.[0]).toEqual({ filename: 'app.js', lineno: 1 });
  });

  it('keeps only the request path', () => {
    expect(scrubbed.request).toEqual({ url: 'https://x.supabase.co/rest/v1/runs' });
  });

  it('keeps device/app/update contexts but drops custom ones and the device name', () => {
    expect(Object.keys(scrubbed.contexts ?? {}).sort()).toEqual([
      'app',
      'device',
      'os',
      'ota_updates',
    ]);
    expect(scrubbed.contexts?.app).toEqual({ app_name: 'Thunder', app_version: '0.1.0' });
    expect(scrubbed.contexts?.os).toEqual({ name: 'iOS', version: '19.0' });
    expect(scrubbed.contexts?.device).toEqual({ name: FILTERED, model: 'iPhone16,1' });
    expect(scrubbed.contexts?.ota_updates).toEqual({ update_id: 'abc', channel: 'production' });
  });

  it('filters extras and breadcrumbs', () => {
    expect(scrubbed.extra).toEqual({ payload: { location: FILTERED }, attempt: 2 });
    expect(scrubbed.tags).toEqual({ screen: 'home' });
    expect(scrubbed.breadcrumbs?.[0]).toEqual({
      category: 'console',
      message: undefined,
      data: undefined,
    });
    expect(scrubbed.breadcrumbs?.[1]?.data).toEqual({
      url: 'https://x.supabase.co/rest/v1/pain_logs',
      status_code: 500,
    });
  });

  it('does not mutate the original event', () => {
    expect(event.user?.email).toBe('ana@x.com');
  });
});

describe('scrubBreadcrumb', () => {
  it('keeps only component names on touch breadcrumbs', () => {
    expect(
      scrubBreadcrumb({
        category: 'touch',
        message: 'Touch event within element: Joelho esquerdo',
        data: { path: [{ name: 'Pressable', label: 'Joelho esquerdo', file: 'BodyMap.tsx' }] },
      }),
    ).toEqual({ category: 'touch', message: undefined, data: { path: [{ name: 'Pressable' }] } });
  });

  it('drops navigation params and query strings', () => {
    expect(
      scrubBreadcrumb({
        category: 'navigation',
        data: { from: '/people?q=ana', to: '/user/123', params: { q: 'ana' } },
      }),
    ).toEqual({
      category: 'navigation',
      data: { from: '/people', to: '/user/123', params: FILTERED },
    });
  });

  it('never keeps the e-mail carried to the auth code screens', () => {
    const crumb = scrubBreadcrumb({
      category: 'navigation',
      message: 'Navigated to /verify-email?email=ana@thunder.app',
      data: {
        from: '/sign-up',
        to: '/verify-email?email=ana%40thunder.app',
        params: { email: 'ana@thunder.app' },
        route: { name: 'verify-email', params: { email: 'ana@thunder.app' } },
      },
    });
    expect(JSON.stringify(crumb)).not.toMatch(/ana(@|%40)thunder/);
  });
});
