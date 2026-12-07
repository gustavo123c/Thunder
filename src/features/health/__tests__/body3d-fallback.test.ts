import { reportBody3DFallback } from '../components/body3d';

const mockReportIssue = jest.fn();
jest.mock('@/services/monitoring', () => ({
  reportIssue: (...args: unknown[]) => mockReportIssue(...args),
}));

it('reports each fallback reason to monitoring once, with no health data', () => {
  const error = new Error('GL context lost');
  reportBody3DFallback('render_failed', error);
  reportBody3DFallback('render_failed', error);
  reportBody3DFallback('import_failed');

  expect(mockReportIssue).toHaveBeenCalledTimes(2);
  expect(mockReportIssue).toHaveBeenNthCalledWith(
    1,
    'Body3D fell back to the 2D map',
    { feature: 'body3d', reason: 'render_failed' },
    error,
  );
  expect(mockReportIssue.mock.calls[1][1]).toEqual({ feature: 'body3d', reason: 'import_failed' });
});
