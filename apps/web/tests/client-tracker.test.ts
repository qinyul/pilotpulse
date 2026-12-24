import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  MilestoneDetail,
  PilotHoursLedgerSummary,
  PilotSlaSnapshot,
  SlaStatus,
} from '@pilotpulse/shared';

// Vitest in apps/web transforms TSX with classic React.createElement
(globalThis as unknown as { React: typeof React }).React = React;

import {
  CurationSlaBadge,
  getCurationSlaState,
} from '../src/features/client-tracker/components/CurationSlaBadge';
import { DeliverableActionCenter } from '../src/features/client-tracker/components/DeliverableActionCenter';
import { PilotBudgetTracker } from '../src/features/client-tracker/components/PilotBudgetTracker';

function makeSummary(overrides: Partial<PilotHoursLedgerSummary> = {}): PilotHoursLedgerSummary {
  return {
    pilotId: 'pilot-1',
    capHours: 20,
    totalBillableHours: 8,
    totalNonBillableHours: 0,
    totalOverCapPendingHours: 0,
    remainingBillableHours: 12,
    utilizationPercent: 40,
    warningLevel: 'OK',
    hasPendingOverCap: false,
    pendingOverCapMilestoneCount: 0,
    milestones: [],
    ...overrides,
  };
}

function deriveSlaStatus(remainingSeconds: number): SlaStatus {
  if (remainingSeconds <= 0) return 'BREACHED';
  if (remainingSeconds <= 12 * 3600) return 'APPROACHING_BREACH';
  return 'ON_TRACK';
}

function makeMilestone(overrides: Partial<MilestoneDetail> = {}): MilestoneDetail {
  return {
    id: 'm-1',
    orgId: 'org-1',
    pilotId: 'pilot-1',
    assignedTalentId: 'tp-1',
    title: 'Sprint 1 API Deliverable',
    description: 'Deliver endpoints',
    deliverableUrl: 'https://github.com/pilotpulse/repo/pull/99',
    dueDate: '2026-12-30',
    estimatedHours: 10,
    loggedHours: 8,
    nonBillableHours: 2,
    status: 'SUBMITTED',
    completedAt: null,
    createdAt: '2026-12-24T00:00:00.000Z',
    updatedAt: '2026-12-24T00:00:00.000Z',
    activityLogs: [],
    ...overrides,
  };
}

describe('PP-120: Client Live Pilot Tracker Components', () => {
  it('PilotBudgetTracker renders billable burn strictly, ignores nonBillableHours, and shows separate pending overrun badge while pilot is OK', () => {
    const html = renderToStaticMarkup(
      React.createElement(PilotBudgetTracker, {
        summary: makeSummary({
          totalNonBillableHours: 10,
          totalOverCapPendingHours: 3,
          hasPendingOverCap: true,
          pendingOverCapMilestoneCount: 1,
        }),
        milestones: [
          makeMilestone({
            id: 'm-1',
            status: 'APPROVED',
            estimatedHours: 10,
            loggedHours: 4,
            nonBillableHours: 0,
          }),
          makeMilestone({
            id: 'm-2',
            status: 'SUBMITTED',
            estimatedHours: 5,
            loggedHours: 4,
            nonBillableHours: 10,
          }),
        ],
        loading: false,
      }),
    );

    expect(html).toContain('1 / 2 Approved (50%)');
    expect(html).toContain('8h / 20h burned (40%)');
    expect(html).toContain('12h remaining');
    expect(html).toContain('Within Budget');
    expect(html).toContain('Pending Overrun Review');
    expect(html).toContain('1 milestone has pending overrun (3h) awaiting review.');
  });

  it('PilotBudgetTracker renders WARNING_80 and CAP_REACHED states accurately', () => {
    const warningHtml = renderToStaticMarkup(
      React.createElement(PilotBudgetTracker, {
        summary: makeSummary({
          totalBillableHours: 16,
          remainingBillableHours: 4,
          utilizationPercent: 80,
          warningLevel: 'WARNING_80',
        }),
        milestones: [],
        loading: false,
      }),
    );
    expect(warningHtml).toContain('80% Cap Warning');
    expect(warningHtml).not.toContain('Pending Overrun Review');

    const capHtml = renderToStaticMarkup(
      React.createElement(PilotBudgetTracker, {
        summary: makeSummary({
          totalBillableHours: 20,
          remainingBillableHours: 0,
          utilizationPercent: 100,
          warningLevel: 'CAP_REACHED',
        }),
        milestones: [],
        loading: false,
      }),
    );
    expect(capHtml).toContain('Cap Reached (100%)');
    expect(capHtml).not.toContain('Pending Overrun Review');
  });

  it('CurationSlaBadge renders healthy, warning, and breached SLA states', () => {
    expect(getCurationSlaState(20 * 3600)).toBe('HEALTHY');
    expect(getCurationSlaState(6 * 3600)).toBe('WARNING');
    expect(getCurationSlaState(0)).toBe('BREACHED');

    const makeSla = (remaining_seconds: number): PilotSlaSnapshot => ({
      pilot_id: 'pilot-1',
      pilot_status: 'CURATING',
      sla_status: deriveSlaStatus(remaining_seconds),
      curation_deadline_at: '2026-12-26T00:00:00.000Z',
      remaining_hours: Math.floor(remaining_seconds / 3600),
      remaining_minutes: 0,
      remaining_seconds,
      source: 'redis_cache',
      checked_at: '2026-12-24T00:00:00.000Z',
    });

    expect(
      renderToStaticMarkup(React.createElement(CurationSlaBadge, { sla: makeSla(24 * 3600) })),
    ).toContain('SLA On Track');
    expect(
      renderToStaticMarkup(React.createElement(CurationSlaBadge, { sla: makeSla(5 * 3600) })),
    ).toContain('SLA Approaching Breach');
    expect(
      renderToStaticMarkup(React.createElement(CurationSlaBadge, { sla: makeSla(0) })),
    ).toContain('SLA Breached');
  });

  it('DeliverableActionCenter renders SUBMITTED deliverables with Request Revision disabled until note >= 5 chars', () => {
    const html = renderToStaticMarkup(
      React.createElement(DeliverableActionCenter, {
        milestones: [
          makeMilestone({ id: 'm-1', status: 'SUBMITTED', title: 'Auth Deliverable' }),
          makeMilestone({ id: 'm-2', status: 'APPROVED', title: 'Already Approved' }),
        ],
        loading: false,
        reviewState: { milestoneId: null, submitting: false, error: null, feedback: null },
        onReview: vi.fn(),
      }),
    );

    expect(html).toContain('Deliverable Approval Action Center (1)');
    expect(html).toContain('Auth Deliverable');
    expect(html).not.toContain('Already Approved');
    expect(html).toContain('Open Deliverable');
    expect(html).toContain('Approve Deliverable');
    expect(html).toMatch(/disabled=""[^>]*>Request Revision/);
  });
});
