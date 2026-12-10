import Redis from 'ioredis';
import { env } from '../../config/env';
import { logger } from '../logger';
import type {
  PilotCreatedEvent,
  PilotCreatedEventData,
  PilotEventPublisher,
} from '../../types/events';

export const PILOT_CREATED_EVENT_NAME = 'pilot.created' as const;

export function buildPilotCreatedEvent(data: PilotCreatedEventData): PilotCreatedEvent {
  return {
    event: PILOT_CREATED_EVENT_NAME,
    version: 1,
    occurredAt: new Date().toISOString(),
    data,
  };
}

export class RedisPilotEventPublisher implements PilotEventPublisher {
  private client: Redis | null = null;

  constructor(
    private readonly redisUrl: string | undefined = env.REDIS_URL,
    private readonly streamName: string = env.PILOT_EVENTS_STREAM,
  ) {}

  private getClient(): Redis | null {
    if (!this.redisUrl) {
      return null;
    }

    if (!this.client) {
      this.client = new Redis(this.redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });
      this.client.on('error', (err) => {
        logger.error({ err }, 'Redis event publisher connection error');
      });
    }

    return this.client;
  }

  /**
   * Publishes `pilot.created` to Redis Streams (`XADD`) and Pub/Sub (`PUBLISH`).
   * Broker failures are logged non-fatally after DB commit so atomic DB persistence
   * is never rolled back by a transient broker outage.
   */
  async publishPilotCreated(data: PilotCreatedEventData): Promise<void> {
    const event = buildPilotCreatedEvent(data);
    const serialized = JSON.stringify(event);
    const client = this.getClient();

    if (!client) {
      logger.debug({ event: event.event, pilotId: data.pilotId }, 'REDIS_URL unset; skipping broker publish');
      return;
    }

    try {
      await client.xadd(
        this.streamName,
        '*',
        'event',
        event.event,
        'version',
        String(event.version),
        'payload',
        serialized,
      );
      await client.publish(event.event, serialized);
    } catch (err) {
      logger.error(
        { err, event: event.event, pilotId: data.pilotId },
        'Failed to publish pilot.created event to Redis (non-fatal after DB commit)',
      );
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }
}

const defaultPublisher = new RedisPilotEventPublisher();
let activePublisher: PilotEventPublisher = defaultPublisher;

export function getPilotEventPublisher(): PilotEventPublisher {
  return activePublisher;
}

export function setPilotEventPublisher(publisher: PilotEventPublisher): void {
  activePublisher = publisher;
}

export function resetPilotEventPublisher(): void {
  activePublisher = defaultPublisher;
}
