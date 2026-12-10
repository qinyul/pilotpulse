export interface PilotCreatedEventData {
  pilotId: string;
  organizationId: string;
  createdByUserId: string;
  title: string;
  status: 'DRAFT';
  durationWeeks: number;
  budgetHoursCap: number;
  budgetUsdCap: number;
  requiredSkills: string[];
  targetStartDate: string;
}

export interface PilotCreatedEvent {
  event: 'pilot.created';
  version: 1;
  occurredAt: string;
  data: PilotCreatedEventData;
}

export interface PilotEventPublisher {
  publishPilotCreated(data: PilotCreatedEventData): Promise<void>;
  close?(): Promise<void>;
}
