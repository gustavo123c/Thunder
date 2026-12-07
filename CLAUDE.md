# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Thunder is a running app (Expo SDK 58 / React Native, Expo Router, NativeWind 4, TanStack Query, Zustand, Supabase + PostGIS). UI copy is pt-BR; code, comments and commits are English. Full architecture notes (in Portuguese): `docs/ARCHITECTURE.md`; build/EAS steps: `docs/BUILD.md`.

## Release workflow (owner rule)

"Ao terminar uma mudança que eu aprovar: 1) faça commit com uma mensagem clara; 2) publique no Expo rodando eas update --auto --platform android e eas update --auto --platform ios; 3) me diga o que foi publicado. Não publique sem eu aprovar a mudança antes."

- Only after the owner approves the change: commit with a clear message, then run `npx eas-cli@latest update --auto --platform android` and `npx eas-cli@latest update --auto --platform ios`, then report what was published (branch/channel, message, update group IDs).
- Never run `eas update` for a change the owner has not approved.

## Commands

```bash
npm run go                      # Expo Go dev server (add --tunnel for devices on another network)
npm run typecheck               # tsc --noEmit
npm run lint                    # expo lint (React Compiler rules: no setState in effects, no ref reads in render, no Date.now in render)
npm test                        # jest (jest-expo)
npx jest src/domain/training    # one folder / file
npx jest path/to/file.test.tsx -t "test name"   # one test
npm run format:check            # prettier (scripts/generate-anatomy.cjs is a known pre-existing warning)
npm run test:db                 # SQL/RLS tests, see below
EXPO_OFFLINE=1 npx expo export --platform ios --platform android --output-dir /tmp/exp   # bundle check
EXPO_OFFLINE=1 npx expo install <pkg>   # api.expo.dev is blocked in some sandboxes
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, Jest and `test:db` (PostGIS service container) on every push to `main`/`claude/**` and on PRs; keep it green.

`npm run test:db` needs a Postgres 16 with PostGIS reachable through the usual `PG*` env vars (e.g. `PGHOST=localhost PGPORT=54322 PGUSER=postgres PGPASSWORD=postgres` for `supabase start`). Each `supabase/tests/[1-9]*.sql` file runs in a fresh database: `00_supabase_stub.sql` (auth schema/roles) → all migrations → `00_helpers.sql` (`pg_temp.as_user`, `pg_temp.check`, `pg_temp.expect_error`) → the test file. Tests run as `authenticated` without default privileges, so missing grants fail.

## Architecture

**Layers** (enforced by convention, see `docs/ARCHITECTURE.md`): `src/app` = thin Expo Router screens that compose features · `src/features/<name>` = vertical modules (`components/`, `hooks/`, `api/`, optional `store/`/`services/`), exported through `index.ts`; features never import other features — screens in `src/app` (or `src/navigation`) compose them · `src/domain` = pure TS, unit-tested, SI units · `src/services` = Supabase/Mapbox/storage adapters · `src/components` = shared UI · `src/lib/format.ts` = the only place values are formatted for display. Tests must not live in `src/app` (every file there becomes a route); route-level tests go in `src/navigation/__tests__`.

**Navigation gate**: `src/navigation/useAppGate.ts` derives `signed_out | terms | onboarding | ready | loading | error` from auth, the current Terms of Use acceptance (`features/legal`, bump `TERMS_VERSION` to ask again) and profile; `src/app/_layout.tsx` uses `Stack.Protected` groups with it. New stack screens must be registered in the `ready` group there (header options included). Every file in `src/app/(tabs)` must be a `Tabs.Screen` (checked by `src/navigation/__tests__/tabs-layout.test.ts`). Tabs: Início (`home`, the entry route: today's plan session, `WeekSummary`, `LatestRun`, `CommunityPreview`) · Treino · Correr · Histórico · Perfil; the feed and groups live on the `community` stack screen (`?tab=groups`), opened from Início.

**Run recording** (`features/run-tracking`): location task → `RunRecorder.ingest` (serial queue) → GPS filter → SQLite (`local_points`, survives app kills) → Zustand store → `useLiveMetrics`. Finish saves locally, fills `useFinishedRunStore` (summary + simplified route) and opens `/run/finished` at once (no network); the upload (`buildFinishRunPayload` → RPC `finish_run`, idempotent by `client_id`) runs in the background and the summary shows its status. Offline runs stay pending and `useRunTrackingBootstrap` re-uploads. The summary (`progress/RunCelebration`) computes records and medals from the cached activity plus the local run (`useRunCelebration`) and stores medals once the run has a server id. The background task is registered at module scope (imported at the top of the root layout). `RunRecorder` takes injected repository/tracker/clock so tests use in-memory fakes.

**Voice cues** (`domain/run-session/voice-cues.ts` decides, `lib/format.ts#spokenCue` words it, `services/speech` speaks via expo-speech): one cue per finished km. A workout started from Treino carries `ActiveWorkout.runSteps` (`domain/run-session/workout-steps.ts#expandWorkout`: warm-up, each rep and recovery, cool-down; steps end by time or distance); `useWorkoutSteps` keeps the step cursor, announces each step change and the end (voice + haptic) and feeds the fixed `WorkoutStepBanner` on the record screen. On by default, toggled on the record screen (`useVoiceSettings`, persisted).

**Expo Go mode** (`lib/runtime.ts#isExpoGo`): `@rnmapbox/maps` throws on import without native code, so `components/map/RouteMap` only `require`s it outside Expo Go and falls back to the SVG `RouteSketch`; GPS uses a foreground tracker with keep-awake. Keep any new native-only module behind the same kind of guard.

**Supabase**:

- Migrations are idempotent (`create … if not exists`, `drop policy if exists`, `create or replace`) so they can be re-run safely. Every table has RLS + explicit grants (column-level for updates).
- Owner rule: apply database changes yourself with the Supabase MCP (inspect the existing tables first, then `apply_migration` with a descriptive snake_case name, mirrored as a file in `supabase/migrations/`), then check the result (tables, policies, `get_advisors`) and the hand-written types. Never ask the owner to paste SQL. Ask before anything destructive (dropping a table or column, deleting data, changing the type of a column that has data).
- RPCs are `SECURITY INVOKER` so RLS applies. The `SECURITY DEFINER` exceptions:
  - the RLS helpers `can_view_run`, `can_view_run_row`, `is_group_member`, `owns_group`, `owns_run` and `shares_group_with` live in the **`private` schema**, which PostgREST does not expose (not callable via `/rest/v1/rpc`). `authenticated` has `usage` on the schema and `execute` on them; `anon` has neither. Policies (including `storage.objects`) and RPCs call them as `private.<name>(…)`. New policy helpers go there too, never in `public`;
  - in `public`, because the app calls them: `join_group` (only ever adds the caller) and `delete_my_account` (only ever deletes the caller; storage files are removed by the app first). The advisors flag these two on purpose.
- Policies use `(select auth.uid())` (evaluated once per statement) and `to authenticated`; every foreign key has an index. `supabase/tests/99_private_helpers.sql` checks all three. Run visibility: own, `public`, or `followers` when you follow the author **or share a group**; `private` never appears in groups.
- `profiles` is readable by every signed-in user, so it only holds public fields (name, @username, photo, level). Body data, birth date, sex, goal and the health consent live in owner-only `profile_private` (the app reads both in `fetchProfile`). Runs get a generated `is_plausible` (≤ 300 km, no faster than 2'00"/km) that group rankings and the medal check (`check_achievement` trigger) rely on.
- Health data (pains, `health_anamnese`, `run_feedback`) needs the optional consent in `profile_private.health_consent_at`; without it the app hides the pain map, questionnaire and post-run feedback. `revoke_health_consent()` deletes that data. Minimum age is 12 (checked in `terms_acceptances`).
- `src/services/supabase/database.types.ts` is hand-written — update it with schema changes. RPC JSON is parsed defensively in `services/supabase/*-json.ts`.
- Query keys: run-related queries live under the `['runs']` prefix (feed, activity, details) so invalidating `['runs']` after upload/delete refreshes streaks, dashboard and feed; group queries under `['groups']`, pains under `['pains', userId]`, plans under `['plan', userId]` (the list of `SavedPlan`; `usePlan` selects the active one), the runner's own workouts under `['saved-workouts', userId]`.

**3D body (Check-up)**: `features/health/components/body3d/Body3D.tsx` renders `assets/models/body-{male,female}.glb` with React Three Fiber (`fiber.ts` → `@react-three/fiber/native` + expo-gl; `fiber.web.ts` → DOM build). Zones are glTF materials named `zone_<region>_<side>` (`domain/health/body-zones.ts`); touches use the plain responder props (drag = rotate around Y, pinch or +/− = zoom, vertical drag while zoomed = pan, tap = raycast pick); the sex comes from the profile and any render failure falls back to the 2D `BodyMap`. Models are regenerated with `scripts/blender` (see `docs/BODY_MODEL.md`); keep them free of Draco/meshopt (no WebAssembly on Hermes). Jest replaces `Body3D` with a stub in `jest.setup.js`.

**Training generator** (`src/domain/training`): rule-based, no AI. `workout-generator.ts` builds running sessions (paces offset from the recent average pace), `pain-load.ts` maps body-map pains to load cuts/session swaps per region, `custom-goal.ts` reads the free-text "Outro" goal. Plans are stored as JSON in `generated_workouts` (shape changes must stay backward compatible with saved rows). `training-plan.ts` builds the multi-week plan (`training_plans`): it only says which session type and duration on which day; unless the runner wrote the steps, the workout itself is generated on the day (`PlanCard` → `generateWorkout`), so it follows that day's pains. A planned session is marked done when its run is saved (`ActiveWorkout.planSessionKey`, run detail screen) or by hand on `/plan`. Medals, records, goal progress and celebration highlights are pure functions in `src/domain/insights`. Beginner explanations of each session type live in one file, `domain/training/session-guide.ts` (`SessionGuideSheet`, opened from the plan rows and the workout sheet).

**Plans and workouts written by the runner** (`domain/training/workout-model.ts`, `plan-edits.ts`, `workout-edits.ts`; one model: plan → weeks → sessions → `Workout` → steps/repeat blocks):

- A `Workout` is a list of steps (`warmup | run | interval | recovery | cooldown`, each ending by time or distance, optional pace or effort target) and repeat blocks (`6× (400 m + 2 min)`, no nesting). `validateWorkout` (limits in `WORKOUT_LIMITS`) gates saving; `estimateWorkout` gives the live total; `toRunSteps` feeds the record screen banner/voice exactly like a generated workout; `formatWorkoutDescription` writes the one-sentence summary shown in `SessionGuideSheet` before the standard guide.
- Plan sessions without `workout` are still generated on the day (pains apply); a session the runner edits gets fixed steps (`PlanSession.workout`) and `edited: true` ("Editado"). Generated plans keep their first version in `training_plans.original_plan` ("Restaurar plano original"); plans built from scratch (`manualTrainingPlan`, easy 30-min runs) have none. Several plans per user, one `is_active` (partial unique index; switch with the `activate_training_plan` RPC).
- Writes go through a persisted outbox (`features/workouts/store/training-outbox.store.ts` + `sync.ts`): the change is applied to the query cache at once, kept on the device and sent in the background (`flushTrainingOutbox`, retried on the next load); pending changes are merged over server data on read. The editor also keeps an unsaved draft (`workout-draft.store.ts`). Activating and deleting plans need a connection.
- Screens: `/plan?id=` (edit mode: drag to reorder via `DraggableList`, change day, duplicate, remove, add, rename), `/plans` (list + "Gerar para a minha meta" / "Montar do zero" → `/plan/new`, `/plan/manual`), `/workout/edit` (`?planId&session`, `?saved=`, or new with templates). "Meus treinos" (favorite, duplicate, delete, start) lives in the Treino tab.
- `complete_half` (half marathon) is a goal like 5k/10k: race plans up to 16 weeks with 120-min long runs (`HALF_LONG_FACTOR`); 120 min is never offered in the free workout builder.

**Share card** (`features/share`): `ShareCard` is laid out at 360 pt and captured with react-native-view-shot at 1080×1920 (Stories) or 1080×1350 (feed); themes in `themes.ts` (fixed colors, incl. photo background and a transparent PNG sticker). The run reaches `/share` through `useShareCardStore` (from `/run/finished` and the owner's run page). "Compartilhar no Instagram" opens Stories directly only on Android with `EXPO_PUBLIC_FACEBOOK_APP_ID` (intent `com.instagram.share.ADD_TO_STORY`); otherwise the system share sheet (expo-sharing).

## Design system (editorial, light first)

- Look: Strava/Runna/Apple Fitness. Content sits **open on the page** — no bordered boxes. Separate rows with 1 px hairlines (`h-px bg-hairline`, `border-b border-hairline`), sections with 28–36 px of space (`gap-7`/`gap-8`), screens with 24 px side margins (`Screen` uses `px-6`). `Card` is a borderless white surface with a barely-there shadow (`useSoftShadow`), only for content that must lift off the page (a workout sheet, a modal block).
- Neutrals are themed through CSS variables set at the root (`theme/AppThemeProvider.tsx`, `theme/theme.ts`, palette in `theme/palette.js`); class names keep their _role_ in both modes — `bg-ink-900` page (#F7F8FA), `bg-ink-800` surface (#FFFFFF), `bg-ink-700` subtle fill (chips, tracks), `text-ink-50` primary (#121212), `text-ink-400` labels (#6B7280), `border-hairline`. Light is the default (storage key `thunder.theme-preference.v2`); dark stays available in Settings. Never add `dark:` variants. For colors in props (icons, SVG, navigation, Mapbox) use `useThemeColors()`.
- One accent, sports orange `#FC4C02` (`bg-bolt-500`, `colors.brand`), used sparingly: the primary CTA, the active indicator, records. `text-accent`/`theme.accent` is a darker orange in light mode (#C93A00, 4.5:1 on white) for links and small text; text on the orange fill is `text-onbolt` (white).
- Type: Inter (loaded in `theme/fonts.ts`) for titles and numbers, the system font for body text. Class names keep their role: `font-display` titles (Inter ExtraBold, tight tracking), `font-mono` numbers (Inter Bold), `font-mono-heavy` hero numbers (Inter Black), `font-mono-medium` small uppercase labels (Inter SemiBold); add `fontVariant: ['tabular-nums']` to changing numbers. Don't combine a custom family with `font-bold`-style classes. Pace is shown as `5'16"` (`formatPaceTrack`).
- Components: `SegmentedControl` (iOS-style track; `variant="underline"` for view tabs), `Button` (pill; `secondary` is a grey fill, `ghost` is text), `LaneProgress` (thin bar), `RunCard` (open editorial row: date, title, three numbers, route thumbnail on the right). Text links (`text-accent font-semibold`) instead of pill buttons for secondary actions.
- `Animated.View` doesn't take NativeWind `className` — put layout classes on a plain `View`. Content inside `<Modal>` must be wrapped in `ThemeScope` to get the theme variables.
- Motion: tokens (durations, easings, springs, stagger) and `useReduceMotion` live in `theme/motion.ts`; animate only transform/opacity on the UI thread (Reanimated 4, shared values via `.get()/.set()` for the React Compiler). Screen transitions are native and centralized in `navigation/transitions.ts` (push slides from the right, modals from the bottom, tabs `shift`; fades with reduced motion). Building blocks: `PressableScale` (+ `haptic()`), `Reveal` (staggered enter, first 8 items), `Skeleton`/`RunListSkeleton` (shimmer) instead of spinners for content, `AnimatedNumber` (count-up, final value for screen readers), `SheetModal` (backdrop fade + sheet spring, animated exit) for every bottom sheet, `showToast()` for calm confirmations. Shared element transitions need Reanimated's native feature flag, so they wait for a native build. Jest uses the compiled Reanimated/Worklets mocks (`jest.setup.js`).
- Flash/bolt animations go through `LightningFlash` / `useReduceMotion` (skipped when the OS asks for reduced motion). Copy is technical and calm, no hype or exclamation marks.

## Testing notes

- `@testing-library/react-native` v14: `render` is async (`await render(...)`); no `UNSAFE_*` queries — use `testID`.
- Wrap query-using components in a fresh `QueryClient` with `retry: false, gcTime: Infinity` and call `queryClient.clear()` in `afterEach` (otherwise GC timers hang Jest).
- `jest.setup.js` mocks AsyncStorage and `expo-crypto.randomUUID`. NativeWind classes are not applied under Jest; `src/theme/__tests__/theme.test.tsx` uses the `react-native-css-interop` test harness when real styles must be checked.
- Mock `@/services/supabase/client` (`{ supabase: {} }`) plus the feature's `api/*.api.ts` module; mock `expo-router` when components navigate.
