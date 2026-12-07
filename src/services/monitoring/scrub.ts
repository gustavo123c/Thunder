import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * Removes personal and health data from crash reports before they leave the
 * device. Only the anonymous user id survives; names, e-mails, pains, the health
 * questionnaire, body data and anything location/route shaped are dropped.
 *
 * Applied in `beforeSend` and `beforeBreadcrumb` (see ./index.ts). Pure, so it is
 * unit tested without the SDK.
 */

export const FILTERED = '[Filtered]';

/**
 * Keys whose values are never sent, matched against each object key at any depth
 * (case-insensitive, `_`/`-` ignored). Covers profile, health and location data.
 */
const SENSITIVE_KEY =
  /(e?mail|name|username|phone|address|birth|sex|weight|height|bmi|pain|anamnese|health|injur|surger|medication|condition|parq|consent|feedback|symptom|note|comment|body|location|coords?|latitude|longitude|^lat$|^lng$|^lon$|altitude|accuracy|heading|route|polyline|points?$|geometry|geojson|track|startpoint|endpoint|token|password|secret|authorization|apikey|cookie|session)/;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
/** "-23.55052, -46.633308", "POINT(-46.6 -23.5)" and similar coordinate pairs. */
const COORDINATE_PAIR = /-?\d{1,3}\.\d{3,}\s*[, ]\s*-?\d{1,3}\.\d{3,}/g;
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;

const MAX_DEPTH = 8;

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key.toLowerCase().replace(/[_-]/g, ''));
}

/** Masks e-mails, coordinate pairs and tokens inside free text (error messages, logs). */
export function scrubText(text: string): string {
  return text
    .replace(EMAIL, '[email]')
    .replace(COORDINATE_PAIR, '[coords]')
    .replace(JWT, '[token]');
}

/** Drops the query string and fragment: Supabase REST filters carry ids and values. */
export function scrubUrl(url: string): string {
  const cut = url.search(/[?#]/);
  return scrubText(cut === -1 ? url : url.slice(0, cut));
}

/** Deep copy of `value` with sensitive keys filtered and free text masked. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubText(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return FILTERED;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[key] = isSensitiveKey(key) ? FILTERED : scrubValue(item, depth + 1);
  }
  return out;
}

/** Contexts filled by the SDK about the device/app/update; everything else is dropped. */
const ALLOWED_CONTEXTS = new Set([
  'app',
  'device',
  'os',
  'runtime',
  'react_native_context',
  'ota_updates',
  'expo_go',
  'trace',
  'monitoring',
]);

const SAFE_CONTEXT_FIELDS: Record<string, string[]> = {
  app: ['app_name'],
  os: ['name'],
  runtime: ['name'],
};

function scrubRecord<T extends Record<string, unknown>>(record: T | undefined): T | undefined {
  return record ? (scrubValue(record) as T) : undefined;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const next: ErrorEvent = { ...event };

  // Only the anonymous id: never e-mail, name, username or IP address.
  next.user = event.user?.id ? { id: String(event.user.id) } : undefined;
  delete next.server_name;

  if (event.message) next.message = scrubText(event.message);
  if (event.logentry) {
    next.logentry = {
      ...event.logentry,
      message: event.logentry.message ? scrubText(event.logentry.message) : undefined,
      params: undefined,
    };
  }

  if (event.exception?.values) {
    next.exception = {
      ...event.exception,
      values: event.exception.values.map((exception) => ({
        ...exception,
        value: exception.value ? scrubText(exception.value) : exception.value,
        stacktrace: exception.stacktrace && {
          ...exception.stacktrace,
          // Local variables can hold anything the function was working on.
          frames: exception.stacktrace.frames?.map(({ vars: _vars, ...frame }) => frame),
        },
      })),
    };
  }

  if (event.request) {
    next.request = { url: event.request.url ? scrubUrl(event.request.url) : undefined };
  }

  if (event.contexts) {
    const contexts: NonNullable<ErrorEvent['contexts']> = {};
    for (const [key, context] of Object.entries(event.contexts)) {
      if (!ALLOWED_CONTEXTS.has(key) || !context) continue;
      const scrubbed = scrubRecord(context) ?? {};
      // Product names ("iOS", "Hermes", "Thunder") are safe; the device name is not
      // (it is often "<owner>'s iPhone") and stays filtered.
      for (const field of SAFE_CONTEXT_FIELDS[key] ?? []) {
        if (typeof context[field] === 'string') scrubbed[field] = context[field];
      }
      contexts[key] = scrubbed;
    }
    next.contexts = contexts;
  }

  next.extra = scrubRecord(event.extra);
  next.tags = scrubRecord(event.tags);
  if (event.breadcrumbs) {
    next.breadcrumbs = event.breadcrumbs
      .map(scrubBreadcrumb)
      .filter((crumb): crumb is Breadcrumb => crumb !== null);
  }
  return next;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  // Console output can contain anything that was logged (profiles, payloads).
  if (breadcrumb.category === 'console') {
    return { ...breadcrumb, message: undefined, data: undefined };
  }

  // Touch breadcrumbs name the touched element by its accessibility label, which can
  // be a body region ("Joelho esquerdo") or a runner's name: keep component names only.
  if (breadcrumb.category === 'touch' || breadcrumb.category?.startsWith('ui.')) {
    const path = Array.isArray(breadcrumb.data?.path) ? (breadcrumb.data.path as unknown[]) : [];
    return {
      ...breadcrumb,
      message: undefined,
      data: {
        path: path.map((entry) =>
          entry && typeof entry === 'object' && 'name' in entry ? { name: entry.name } : {},
        ),
      },
    };
  }

  const next: Breadcrumb = { ...breadcrumb };
  if (breadcrumb.message) next.message = scrubText(breadcrumb.message);
  if (breadcrumb.data) {
    const data = scrubValue(breadcrumb.data) as Record<string, unknown>;
    for (const key of ['url', 'from', 'to']) {
      if (typeof data[key] === 'string') data[key] = scrubUrl(data[key]);
    }
    // Navigation breadcrumbs carry route params (search terms, ids typed by the user).
    if ('params' in data) data.params = FILTERED;
    next.data = data;
  }
  return next;
}
