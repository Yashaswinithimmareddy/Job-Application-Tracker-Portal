import { PrismaClient, Stage } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('DemoPass123!', 10);
  const user = await prisma.user.upsert({
    where: { email: 'yashaswini@jobtracker.local' },
    update: {},
    create: {
      email: 'yashaswini@jobtracker.local',
      name: 'Yashaswini Reddy',
      password,
    },
  });

  const companies = [
    { name: 'Stripe', location: 'San Francisco, CA', stage: Stage.APPLIED, roleTitle: 'Backend Software Engineer' },
    { name: 'Vercel', location: 'Remote', stage: Stage.TECH, roleTitle: 'Full Stack Engineer' },
    { name: 'Datadog', location: 'New York, NY', stage: Stage.OA, roleTitle: 'Distributed Systems Engineer' },
    { name: 'Figma', location: 'San Francisco, CA', stage: Stage.OFFER, roleTitle: 'Infrastructure Engineer' },
  ];

  for (const item of companies) {
    const company = await prisma.company.upsert({
      where: { name: item.name },
      update: {},
      create: { name: item.name, location: item.location },
    });

    await prisma.application.create({
      data: {
        userId: user.id,
        companyId: company.id,
        roleTitle: item.roleTitle,
        location: item.location,
        stage: item.stage,
        source: 'Seed',
      },
    });
  }

  console.log('Seeded database for user:', user.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
