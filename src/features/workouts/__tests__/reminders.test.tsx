import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import { updateSession } from '@/domain/training/plan-edits';
import { generateTrainingPlan } from '@/domain/training/training-plan';
import {
  getNotificationPermission,
  replaceScheduledNotifications,
  requestNotificationPermission,
} from '@/services/notifications/notifications';

import { ReminderSettings } from '../reminders/ReminderSettings';
import {
  cancelWorkoutReminders,
  REMINDER_PREFIX,
  reminderNotifications,
  resetReminderSync,
  syncWorkoutReminders,
} from '../reminders/schedule';
import { useReminderSettings } from '../store/reminder-settings.store';

jest.mock('@/services/notifications/notifications', () => ({
  getNotificationPermission: jest.fn(),
  requestNotificationPermission: jest.fn(),
  replaceScheduledNotifications: jest.fn(),
  cancelScheduledNotifications: jest.fn(),
}));

const plan = generateTrainingPlan({
  goal: 'complete_5k',
  level: 'beginner',
  weeks: 6,
  sessionsPerWeek: 3,
});
const saved = { startDate: '2026-12-07', plan, completed: [] as string[] };
const NOW = new Date(2026, 11, 7, 12, 0);
const SEVEN = { hour: 7, minute: 0 };

beforeEach(() => {
  resetReminderSync();
  useReminderSettings.setState({ enabled: false, time: SEVEN });
  jest.mocked(replaceScheduledNotifications).mockReset().mockResolvedValue(undefined);
  jest.mocked(requestNotificationPermission).mockReset();
  jest.mocked(getNotificationPermission).mockReset().mockResolvedValue('granted');
});

describe('reminderNotifications', () => {
  it('names the session of the day and its length', () => {
    const [first] = reminderNotifications(saved, SEVEN, NOW);
    expect(first).toMatchObject({
      id: `${REMINDER_PREFIX}2026-12-8`,
      title: 'Treino de hoje',
      at: new Date(2026, 11, 8, 7, 0),
    });
    const session = plan.weeks[0]!.sessions[0]!;
    expect(first!.body).toMatch(/^Hoje: .+ · \d+ min$/);
    expect(first!.body).toContain(`${session.durationMin} min`);
  });

  it('uses the title of a workout the runner wrote', () => {
    const edited = updateSession(plan, '1-1', {
      workout: {
        id: 'w',
        title: 'Intervalado 6× 400 m',
        sessionType: 'intervals',
        nodes: [{ id: 's', kind: 'run', duration: { type: 'time', seconds: 1200 } }],
      },
    });
    const [first] = reminderNotifications({ ...saved, plan: edited }, SEVEN, NOW);
    expect(first!.body).toBe('Hoje: Intervalado 6× 400 m · 20 min');
  });
});

describe('syncWorkoutReminders', () => {
  it('does nothing while reminders were never turned on', async () => {
    await syncWorkoutReminders(saved, { enabled: false, time: SEVEN }, NOW);
    expect(replaceScheduledNotifications).not.toHaveBeenCalled();
  });

  it('schedules once and again only when the plan or time changes', async () => {
    await syncWorkoutReminders(saved, { enabled: true, time: SEVEN }, NOW);
    await syncWorkoutReminders(saved, { enabled: true, time: SEVEN }, NOW);
    expect(replaceScheduledNotifications).toHaveBeenCalledTimes(1);
    expect(jest.mocked(replaceScheduledNotifications).mock.calls[0]![0]).toBe(REMINDER_PREFIX);

    // Session marked done → that day disappears.
    await syncWorkoutReminders(
      { ...saved, completed: ['1-1'] },
      { enabled: true, time: SEVEN },
      NOW,
    );
    const items = jest.mocked(replaceScheduledNotifications).mock.calls[1]![1];
    expect(items.some((i) => i.id.endsWith('2026-12-8'))).toBe(false);

    await syncWorkoutReminders(saved, { enabled: true, time: { hour: 18, minute: 30 } }, NOW);
    const later = jest.mocked(replaceScheduledNotifications).mock.calls[2]![1];
    expect(later[0]!.at.getHours()).toBe(18);
  });

  it('cancels everything when turned off or without an active plan', async () => {
    await syncWorkoutReminders(saved, { enabled: true, time: SEVEN }, NOW);
    await syncWorkoutReminders(null, { enabled: true, time: SEVEN }, NOW);
    expect(jest.mocked(replaceScheduledNotifications).mock.calls[1]![1]).toEqual([]);
    await syncWorkoutReminders(saved, { enabled: true, time: SEVEN }, NOW);
    await syncWorkoutReminders(saved, { enabled: false, time: SEVEN }, NOW);
    expect(jest.mocked(replaceScheduledNotifications).mock.calls[3]![1]).toEqual([]);
  });

  it('runs one reschedule at a time, so the latest plan always wins', async () => {
    const log: string[] = [];
    let release: () => void = () => undefined;
    jest
      .mocked(replaceScheduledNotifications)
      .mockImplementationOnce(async (_prefix, items) => {
        log.push(`start ${items.length}`);
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        log.push('end first');
      })
      .mockImplementationOnce(async (_prefix, items) => {
        log.push(`start ${items.length}`);
      });
    const first = syncWorkoutReminders(saved, { enabled: true, time: SEVEN }, NOW);
    const second = syncWorkoutReminders(
      { ...saved, completed: ['1-1'] },
      { enabled: true, time: SEVEN },
      NOW,
    );
    await Promise.resolve();
    expect(log).toEqual([expect.stringMatching(/^start/)]);
    release();
    await Promise.all([first, second]);
    expect(log).toEqual([log[0], 'end first', expect.stringMatching(/^start/)]);
  });

  it('cancels on sign out only when reminders are on', async () => {
    const { cancelScheduledNotifications } = jest.requireMock(
      '@/services/notifications/notifications',
    ) as { cancelScheduledNotifications: jest.Mock };
    await cancelWorkoutReminders();
    expect(cancelScheduledNotifications).not.toHaveBeenCalled();
    useReminderSettings.setState({ enabled: true });
    await cancelWorkoutReminders();
    expect(cancelScheduledNotifications).toHaveBeenCalledWith(REMINDER_PREFIX);
  });
});

describe('ReminderSettings', () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  afterEach(() => client.clear());

  it('asks permission only when turned on, then shows the time', async () => {
    jest.mocked(requestNotificationPermission).mockResolvedValue(true);
    await render(<ReminderSettings />, { wrapper });
    expect(requestNotificationPermission).not.toHaveBeenCalled();
    expect(screen.queryByTestId('reminder-time')).toBeNull();

    await fireEvent(screen.getByTestId('reminder-toggle'), 'valueChange', true);
    expect(requestNotificationPermission).toHaveBeenCalledTimes(1);
    expect(useReminderSettings.getState().enabled).toBe(true);
    expect(screen.getByText('07:00')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('reminder-time'));
    await fireEvent.press(screen.getByTestId('reminder-time-18:30'));
    expect(useReminderSettings.getState().time).toEqual({ hour: 18, minute: 30 });
  });

  it('stays off and explains when permission is denied', async () => {
    jest.mocked(requestNotificationPermission).mockResolvedValue(false);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(<ReminderSettings />, { wrapper });
    await fireEvent(screen.getByTestId('reminder-toggle'), 'valueChange', true);
    expect(useReminderSettings.getState().enabled).toBe(false);
    expect(alert).toHaveBeenCalledWith(
      'Notificações desativadas',
      expect.any(String),
      expect.any(Array),
    );
    alert.mockRestore();
  });

  it('turns off without asking anything', async () => {
    useReminderSettings.setState({ enabled: true });
    await render(<ReminderSettings />, { wrapper });
    await fireEvent(screen.getByTestId('reminder-toggle'), 'valueChange', false);
    expect(useReminderSettings.getState().enabled).toBe(false);
    expect(requestNotificationPermission).not.toHaveBeenCalled();
  });

  it('warns when notifications were blocked in the system settings', async () => {
    useReminderSettings.setState({ enabled: true });
    jest.mocked(getNotificationPermission).mockResolvedValue('denied');
    await render(<ReminderSettings />, { wrapper });
    expect(await screen.findByText('Notificações bloqueadas nos ajustes do celular')).toBeTruthy();
  });
});
