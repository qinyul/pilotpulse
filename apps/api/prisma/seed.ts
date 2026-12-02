import { PrismaClient, PilotStatus, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SEED_ORG_ID = '11111111-1111-4111-8111-111111111111';
const SEED_PILOT_1_ID = '22222222-2222-4222-8222-222222222221';
const SEED_PILOT_2_ID = '22222222-2222-4222-8222-222222222222';

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash('PilotPulse123!', 10);

  const org = await prisma.organization.upsert({
    where: { id: SEED_ORG_ID },
    update: {},
    create: {
      id: SEED_ORG_ID,
      name: 'Acme Ventures',
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@pilotpulse.dev' },
    update: {},
    create: {
      email: 'admin@pilotpulse.dev',
      passwordHash,
      fullName: 'Ada Admin',
      role: UserRole.ADMIN,
    },
  });

  const client = await prisma.user.upsert({
    where: { email: 'client@acme.dev' },
    update: {},
    create: {
      email: 'client@acme.dev',
      passwordHash,
      fullName: 'Clara Client',
      role: UserRole.CLIENT,
      organizationId: org.id,
    },
  });

  const talentOne = await prisma.user.upsert({
    where: { email: 'talent1@pilotpulse.dev' },
    update: {},
    create: {
      email: 'talent1@pilotpulse.dev',
      passwordHash,
      fullName: 'Devon Fullstack',
      role: UserRole.TALENT,
    },
  });

  await prisma.talentProfile.upsert({
    where: { userId: talentOne.id },
    update: {},
    create: {
      userId: talentOne.id,
      skills: ['TypeScript', 'Next.js', 'Node.js', 'PostgreSQL', 'Docker'],
      hourlyRate: 125.0,
      isAvailable: true,
    },
  });

  const talentTwo = await prisma.user.upsert({
    where: { email: 'talent2@pilotpulse.dev' },
    update: {},
    create: {
      email: 'talent2@pilotpulse.dev',
      passwordHash,
      fullName: 'Priya Python',
      role: UserRole.TALENT,
    },
  });

  await prisma.talentProfile.upsert({
    where: { userId: talentTwo.id },
    update: {},
    create: {
      userId: talentTwo.id,
      skills: ['Python', 'Django', 'PostgreSQL', 'Data Pipelines', 'Docker'],
      hourlyRate: 135.0,
      isAvailable: true,
    },
  });

  const in36Hours = new Date(Date.now() + 36 * 60 * 60 * 1000);
  const in6Hours = new Date(Date.now() + 6 * 60 * 60 * 1000);

  await prisma.pilotRequest.upsert({
    where: { id: SEED_PILOT_1_ID },
    update: {},
    create: {
      id: SEED_PILOT_1_ID,
      organizationId: org.id,
      createdById: client.id,
      title: 'Checkout Latency Optimization Pilot',
      description:
        '2-week engineering pilot to profile PostgreSQL queries and optimize Next.js checkout flows.',
      requiredSkills: ['TypeScript', 'Next.js', 'PostgreSQL'],
      budgetHours: 40,
      status: PilotStatus.CURATING,
      curationDeadlineAt: in36Hours,
    },
  });

  await prisma.pilotRequest.upsert({
    where: { id: SEED_PILOT_2_ID },
    update: {},
    create: {
      id: SEED_PILOT_2_ID,
      organizationId: org.id,
      createdById: client.id,
      title: 'Automated SLA Reporting Pipeline',
      description:
        'Build a Python/Django internal reporting service with automated SLA breach alerts.',
      requiredSkills: ['Python', 'Django', 'PostgreSQL', 'Docker'],
      budgetHours: 60,
      status: PilotStatus.CURATING,
      curationDeadlineAt: in6Hours,
    },
  });

  await prisma.auditLog.create({
    data: {
      entityType: 'Organization',
      entityId: org.id,
      action: 'SEED_INITIALIZED',
      actorId: admin.id,
      metadata: {
        seededPilots: [SEED_PILOT_1_ID, SEED_PILOT_2_ID],
      },
    },
  });

  console.log('[seed] PilotPulse seed data ready.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
