import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MilestoneDetail } from '@pilotpulse/shared';

// Vitest in apps/web transforms TSX with classic React.createElement
(globalThis as unknown as { React: typeof React }).React = React;
import { ClientMilestoneReview } from '../src/features/milestones/components/ClientMilestoneReview';
import { MilestoneActivityTimeline } from '../src/features/milestones/components/MilestoneActivityTimeline';
import { TalentMilestoneActions } from '../src/features/milestones/components/TalentMilestoneActions';

function makeMilestone(overrides: Partial<MilestoneDetail> = {}): MilestoneDetail {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    orgId: '33333333-3333-4333-8333-333333333333',
    pilotId: '22222222-2222-4222-8222-222222222222',
    assignedTalentId: '44444444-4444-4444-8444-444444444444',
    title: 'API Integration Milestone',
    description: 'Deliver REST endpoints and docs',
    deliverableUrl: 'https://github.com/pilotpulse/repo/pull/12',
    dueDate: '2026-12-30',
    estimatedHours: 16,
    loggedHours: 0,
    nonBillableHours: 0,
    status: 'SUBMITTED',
    completedAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    latestRevisionNote: null,
    latestRevisionAt: null,
    latestRevisionBy: null,
    activityLogs: [],
    ...overrides,
  };
}

describe('PP-117: Milestone UI Components', () => {
  it('renders ClientMilestoneReview with Request Revision disabled until a revision note is entered', () => {
    const html = renderToStaticMarkup(
      React.createElement(ClientMilestoneReview, {
        milestone: makeMilestone({ status: 'SUBMITTED' }),
        canReview: true,
        reviewing: false,
        error: null,
        onReview: vi.fn(),
      }),
    );

    expect(html).toContain('Approve Milestone');
    expect(html).toContain('Request Revision');
    expect(html).toMatch(/disabled=""[^>]*>Request Revision/);
  });

  it('renders Revision Requested banner for Talent when milestone is in REVISION status', () => {
    const html = renderToStaticMarkup(
      React.createElement(TalentMilestoneActions, {
        milestone: makeMilestone({
          status: 'REVISION',
          latestRevisionNote: 'Please add error boundary coverage',
          latestRevisionBy: 'Jane Client',
        }),
        canUpdate: true,
        starting: false,
        submitting: false,
        error: null,
        onStart: vi.fn(),
        onSubmit: vi.fn(),
      }),
    );

    expect(html).toContain('Revision Requested');
    expect(html).toContain('Please add error boundary coverage');
    expect(html).toContain('Submit Deliverable');
  });

  it('hides edit controls when milestone is APPROVED', () => {
    const talentHtml = renderToStaticMarkup(
      React.createElement(TalentMilestoneActions, {
        milestone: makeMilestone({ status: 'APPROVED' }),
        canUpdate: true,
        starting: false,
        submitting: false,
        error: null,
        onStart: vi.fn(),
        onSubmit: vi.fn(),
      }),
    );

    expect(talentHtml).toContain('read-only');
    expect(talentHtml).not.toContain('Submit Deliverable');
  });

  it('renders MilestoneActivityTimeline entries with actor, status transition, and deliverable link', () => {
    const html = renderToStaticMarkup(
      React.createElement(MilestoneActivityTimeline, {
        logs: [
          {
            id: 'log-1',
            orgId: 'org-1',
            pilotId: 'pilot-1',
            milestoneId: 'm-1',
            actorId: 'u-1',
            entryType: 'WORKFLOW',
            hoursLogged: 0,
            note: 'Initial PR ready for client review',
            deliverableUrl: 'https://github.com/pilotpulse/repo/pull/12',
            previousStatus: 'IN_PROGRESS',
            newStatus: 'SUBMITTED',
            createdAt: '2026-12-20T12:00:00.000Z',
            actor: { id: 'u-1', fullName: 'Alex Talent', role: 'TALENT' },
          },
        ],
      }),
    );

    expect(html).toContain('Alex Talent');
    expect(html).toContain('In Progress');
    expect(html).toContain('Submitted');
    expect(html).toContain('https://github.com/pilotpulse/repo/pull/12');
    expect(html).toContain('Initial PR ready for client review');
  });
});
