import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@pilotpulse/shared';
import { mapDatabaseError, mapPostgresCheckViolation } from '../src/lib/dbErrorMapper';
import { AppError } from '../src/middleware/errorHandler';
import { assertPilotHoursCapNotBelowLogged } from '../src/repositories/pilotRepository';

describe('Patch 2.2: Centralized Postgres 23514 Trigger Mapper', () => {
  it('maps trg_enforce_pilot_billable_hours_cap 23514 error to 409 PILOT_HOURS_CAP_EXCEEDED', () => {
    const err = {
      code: 'P2010',
      meta: {
        code: '23514',
        message: 'ERROR: Total billable logged hours (22.00) would exceed pilot hours_cap (20.00)',
      },
    };

    const mapped = mapPostgresCheckViolation(err, {
      pilotId: 'pilot-1',
      milestoneId: 'm-1',
      actorId: 'u-1',
    });

    expect(mapped).toEqual({
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_exceeded,
      message: 'Total billable logged hours would exceed the pilot contracted hours cap.',
    });
  });

  it('maps trg_prevent_pilot_hours_cap_underflow 23514 error to 409 PILOT_HOURS_CAP_BELOW_LOGGED', () => {
    const err = {
      code: '23514',
      message: 'Cannot lower pilot hours_cap (10.00) below already logged billable hours (14.50)',
    };

    const mapped = mapPostgresCheckViolation(err, { pilotId: 'pilot-1', actorId: 'admin-1' });

    expect(mapped).toEqual({
      statusCode: 409,
      code: ERROR_CODES.pilot_hours_cap_below_logged,
      message: 'Cannot lower pilot hours cap below already logged billable hours.',
    });
  });

  it('returns null for non-23514 errors and 400 CHECK_CONSTRAINT_VIOLATION for generic 23514', () => {
    expect(mapPostgresCheckViolation({ code: '42501', message: 'permission denied' })).toBeNull();
    expect(
      mapPostgresCheckViolation({ code: '23514', message: 'violates check constraint' }),
    ).toMatchObject({
      statusCode: 400,
      code: ERROR_CODES.check_constraint_violation,
    });
  });

  it('mapDatabaseError handles 42501, P2025, 23514, and ignores unrelated errors whose message contains 23514', () => {
    expect(mapDatabaseError({ code: '42501', message: 'permission denied' })).toEqual({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action',
    });

    expect(mapDatabaseError({ code: 'P2025', message: 'Record not found' })).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Resource not found or access denied',
    });

    // Non-P2010 error whose message happens to contain "23514" must NOT false-positive
    expect(
      mapDatabaseError(new Error('Failed to fetch order 23514 from upstream')),
    ).toBeNull();
  });
});

describe('Patch 2.2: assertPilotHoursCapNotBelowLogged guard', () => {
  it('throws 400 PILOT_HOURS_CAP_BELOW_LOGGED when requestedHoursCap < currentLoggedHours', async () => {
    const mockTx = {
      $queryRaw: vi.fn().mockResolvedValue([{ total_billable: '14.50' }]),
    };

    try {
      await assertPilotHoursCapNotBelowLogged(mockTx as never, 'pilot-1', 12);
      expect.unreachable('Expected AppError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const appErr = err as AppError;
      expect(appErr.statusCode).toBe(400);
      expect(appErr.code).toBe(ERROR_CODES.pilot_hours_cap_below_logged);
      expect(appErr.details).toEqual({
        pilotId: 'pilot-1',
        requestedHoursCap: 12,
        currentLoggedHours: 14.5,
      });
    }
  });

  it('allows requestedHoursCap >= currentLoggedHours', async () => {
    const mockTx = {
      $queryRaw: vi.fn().mockResolvedValue([{ total_billable: '14.50' }]),
    };

    await expect(
      assertPilotHoursCapNotBelowLogged(mockTx as never, 'pilot-1', 14.5),
    ).resolves.toBeUndefined();
    await expect(
      assertPilotHoursCapNotBelowLogged(mockTx as never, 'pilot-1', 20),
    ).resolves.toBeUndefined();
  });
});
