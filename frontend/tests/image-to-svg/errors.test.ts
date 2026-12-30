import { describe, expect, it } from 'vitest';
import { PipelineError, toPipelineErrorPayload } from '@/lib/image-to-svg/errors';

describe('PipelineError', () => {
  it('carries a machine-readable code with optional hint and details', () => {
    const error = new PipelineError('complexity-limit', 'Too many rectangles.', {
      hint: 'Use Exact Appearance.',
      details: { maxRects: 1000, recommendedMode: 'exact-appearance' },
    });
    expect(error.code).toBe('complexity-limit');
    expect(error.name).toBe('PipelineError');
    expect(error.hint).toBe('Use Exact Appearance.');
    expect(error.details).toEqual({ maxRects: 1000, recommendedMode: 'exact-appearance' });
  });
});

describe('toPipelineErrorPayload', () => {
  it('serializes PipelineError instances without losing the code', () => {
    const payload = toPipelineErrorPayload(new PipelineError('cancelled', 'Stopped.'));
    expect(payload).toEqual({ code: 'cancelled', message: 'Stopped.', hint: undefined, details: undefined });
  });

  it('wraps unknown errors as internal errors', () => {
    expect(toPipelineErrorPayload(new Error('boom'))).toMatchObject({ code: 'internal-error', message: 'boom' });
    expect(toPipelineErrorPayload('plain string')).toMatchObject({ code: 'internal-error', message: 'plain string' });
  });
});
