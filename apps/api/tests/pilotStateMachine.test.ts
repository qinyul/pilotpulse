import { describe, expect, it } from 'vitest';
import { PilotStatus, UserRole } from '@prisma/client';
import {
  CURATION_SLA_HOURS,
  assertValidPilotTransition,
  computeCurationDeadline,
} from '../src/domain/pilotStateMachine';
import { AppError } from '../src/middleware/errorHandler';

describe('PP-116: Pilot Lifecycle Finite State Machine (pilotStateMachine)', () => {
  describe('legal transitions', () => {
    it.each<[PilotStatus, PilotStatus, UserRole]>([
      [PilotStatus.DRAFT, PilotStatus.CURATING, UserRole.CLIENT],
      [PilotStatus.DRAFT, PilotStatus.CURATING, UserRole.ADMIN],
      [PilotStatus.DRAFT, PilotStatus.CANCELLED, UserRole.CLIENT],
      [PilotStatus.DRAFT, PilotStatus.CANCELLED, UserRole.ADMIN],
      [PilotStatus.CURATING, PilotStatus.ACTIVE_PILOT, UserRole.ADMIN],
      [PilotStatus.CURATING, PilotStatus.CANCELLED, UserRole.CLIENT],
      [PilotStatus.CURATING, PilotStatus.CANCELLED, UserRole.ADMIN],
      [PilotStatus.ACTIVE_PILOT, PilotStatus.COMPLETED, UserRole.CLIENT],
      [PilotStatus.ACTIVE_PILOT, PilotStatus.COMPLETED, UserRole.ADMIN],
      [PilotStatus.ACTIVE_PILOT, PilotStatus.CANCELLED, UserRole.ADMIN],
    ])('allows %s -> %s for %s', (from, to, role) => {
      expect(() => assertValidPilotTransition(from, to, role)).not.toThrow();
    });
  });

  describe('illegal transitions (400 INVALID_STATUS_TRANSITION)', () => {
    it.each<[PilotStatus, PilotStatus]>([
      [PilotStatus.DRAFT, PilotStatus.ACTIVE_PILOT],
      [PilotStatus.DRAFT, PilotStatus.COMPLETED],
      [PilotStatus.CURATING, PilotStatus.COMPLETED],
      [PilotStatus.CURATING, PilotStatus.DRAFT],
      [PilotStatus.COMPLETED, PilotStatus.ACTIVE_PILOT],
      [PilotStatus.COMPLETED, PilotStatus.CANCELLED],
      [PilotStatus.CANCELLED, PilotStatus.CURATING],
      [PilotStatus.CANCELLED, PilotStatus.DRAFT],
      [PilotStatus.CURATING, PilotStatus.CURATING],
    ])('rejects %s -> %s with 400 INVALID_STATUS_TRANSITION', (from, to) => {
      try {
        assertValidPilotTransition(from, to, UserRole.ADMIN);
        expect.unreachable('Expected AppError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        const appErr = err as AppError;
        expect(appErr.statusCode).toBe(400);
        expect(appErr.code).toBe('INVALID_STATUS_TRANSITION');
        expect(appErr.message).toContain(from);
        expect(appErr.message).toContain(to);
      }
    });
  });

  describe('role enforcement (403 FORBIDDEN_TRANSITION)', () => {
    it('blocks CLIENT from CURATING -> ACTIVE_PILOT', () => {
      expect(() =>
        assertValidPilotTransition(PilotStatus.CURATING, PilotStatus.ACTIVE_PILOT, UserRole.CLIENT),
      ).toThrowError(expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN_TRANSITION' }));
    });

    it('blocks CLIENT from ACTIVE_PILOT -> CANCELLED', () => {
      expect(() =>
        assertValidPilotTransition(
          PilotStatus.ACTIVE_PILOT,
          PilotStatus.CANCELLED,
          UserRole.CLIENT,
        ),
      ).toThrowError(expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN_TRANSITION' }));
    });

    it('blocks TALENT from all valid lifecycle transitions', () => {
      expect(() =>
        assertValidPilotTransition(PilotStatus.DRAFT, PilotStatus.CURATING, UserRole.TALENT),
      ).toThrowError(expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN_TRANSITION' }));
    });
  });

  describe('computeCurationDeadline', () => {
    it('returns exactly now + 48 hours in UTC', () => {
      const now = new Date('2026-12-16T10:00:00.000Z');
      const deadline = computeCurationDeadline(now);
      expect(deadline.getTime() - now.getTime()).toBe(CURATION_SLA_HOURS * 60 * 60 * 1000);
      expect(deadline.toISOString()).toBe('2026-12-18T10:00:00.000Z');
    });
  });
});
