import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $disconnect: vi.fn(),
  },
}));

import { createApp } from '../src/app';

describe('GET /health', () => {
  it('returns 200 and service health metadata', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'pilotpulse-api',
      database: 'ok',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });
});
