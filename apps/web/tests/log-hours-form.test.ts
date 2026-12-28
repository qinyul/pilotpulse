import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Vitest in apps/web transforms TSX with classic React.createElement
(globalThis as unknown as { React: typeof React }).React = React;

import { LogHoursForm } from '../src/features/milestones/components/LogHoursForm';
import { formatHoursLoggedToast, willExceedRemainingCap } from '../src/lib/hoursCap';

describe('Patch 2.2: Frontend Over-Cap Helper & LogHoursForm UX', () => {
  it('willExceedRemainingCap evaluates BILLABLE in integer hundredths and ignores NON_BILLABLE', () => {
    expect(willExceedRemainingCap('BILLABLE', 2, 2)).toBe(false);
    expect(willExceedRemainingCap('BILLABLE', 0.3, 0.3)).toBe(false);
    expect(willExceedRemainingCap('BILLABLE', 2.25, 2)).toBe(true);
    expect(willExceedRemainingCap('NON_BILLABLE', 8, 0)).toBe(false);
  });

  it('formatHoursLoggedToast returns distinct messages for OVER_CAP_PENDING, BILLABLE, and NON_BILLABLE', () => {
    expect(formatHoursLoggedToast('OVER_CAP_PENDING', 3)).toEqual({
      tone: 'warning',
      message: 'Logged 3h as Pending Overrun Review — awaiting Admin approval.',
    });
    expect(formatHoursLoggedToast('BILLABLE', 2)).toEqual({
      tone: 'success',
      message: 'Logged 2h billable.',
    });
    expect(formatHoursLoggedToast('NON_BILLABLE', 1.5)).toEqual({
      tone: 'success',
      message: 'Logged 1.5h non-billable.',
    });
  });

  it('shows amber over-cap warning banner and disables submit when BILLABLE hours exceed remainingCapHours without 5+ char note', () => {
    const html = renderToStaticMarkup(
      React.createElement(LogHoursForm, {
        milestoneId: 'm-1',
        remainingCapHours: 2,
        initialCategory: 'BILLABLE',
        initialHours: '3',
        initialNote: 'abc',
        onSubmitHours: vi.fn(),
      }),
    );

    expect(html).toContain('This entry exceeds the remaining pilot budget (2h left)');
    expect(html).toContain('Pending Overrun Review');
    expect(html).toContain('Variance Note (required, min. 5 characters)');
    expect(html).toMatch(/disabled=""[^>]*>Log Hours/);
  });

  it('enables submit when BILLABLE over-cap entry has a valid 5+ char variance note', () => {
    const html = renderToStaticMarkup(
      React.createElement(LogHoursForm, {
        milestoneId: 'm-1',
        remainingCapHours: 2,
        initialCategory: 'BILLABLE',
        initialHours: '3',
        initialNote: 'Client approved additional OAuth scope',
        onSubmitHours: vi.fn(),
      }),
    );

    expect(html).toContain('Pending Overrun Review');
    expect(html).not.toMatch(/disabled=""[^>]*>Log Hours/);
  });

  it('does NOT show over-cap banner or disable submit for NON_BILLABLE hours exceeding remainingCapHours', () => {
    const html = renderToStaticMarkup(
      React.createElement(LogHoursForm, {
        milestoneId: 'm-1',
        remainingCapHours: 0,
        initialCategory: 'NON_BILLABLE',
        initialHours: '4',
        initialNote: '',
        onSubmitHours: vi.fn(),
      }),
    );

    expect(html).not.toContain('Pending Overrun Review');
    expect(html).toContain('Work Note (optional)');
    expect(html).not.toMatch(/disabled=""[^>]*>Log Hours/);
  });
});
