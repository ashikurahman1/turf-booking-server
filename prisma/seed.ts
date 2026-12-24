// Seed the database with one account per role and a few turfs.
// These are the test logins we hand in with the submission.  Run: npm run seed
import bcrypt from "bcryptjs";
import { PrismaClient, type Role, type User } from "@prisma/client";

const prisma = new PrismaClient();

const accounts: { name: string; email: string; password: string; role: Role }[] = [
  { name: "Admin", email: "admin@turf.test", password: "Admin1234", role: "ADMIN" },
  { name: "Turf Owner", email: "owner@turf.test", password: "Owner1234", role: "OWNER" },
  { name: "Player", email: "user@turf.test", password: "User1234", role: "USER" },
];

async function main() {
  const users: Partial<Record<Role, User>> = {};
  for (const a of accounts) {
    const password = await bcrypt.hash(a.password, 10);
    users[a.role] = await prisma.user.upsert({
      where: { email: a.email },
      update: { role: a.role },
      create: { name: a.name, email: a.email, password, role: a.role },
    });
    console.log(`user ready: ${a.email} / ${a.password} (${a.role})`);
  }

  const categoryNames = ["Football", "Cricket", "Badminton", "Basketball"];
  const categories: Record<string, { id: string }> = {};
  for (const name of categoryNames) {
    categories[name] = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  console.log(`categories ready: ${categoryNames.join(", ")}`);

  const owner = users.OWNER!;
  const turfs = [
    { name: "Green Field Turf", location: "Mirpur, Dhaka", pricePerHour: 1200, description: "Full-size football turf with floodlights.", category: "Football" },
    { name: "City Sports Arena", location: "Gulshan, Dhaka", pricePerHour: 1800, description: "Indoor 5-a-side court, air-conditioned.", category: "Football" },
    { name: "Riverside Ground", location: "Chattogram", pricePerHour: 900, description: "Open-air turf beside the river, great for evening games.", category: "Cricket" },
    { name: "Champions Court", location: "Sylhet", pricePerHour: 1500, description: "Premium turf with changing rooms and parking.", category: "Badminton" },
  ];
  for (const t of turfs) {
    const exists = await prisma.turf.findFirst({ where: { name: t.name } });
    if (!exists) {
      const { category, ...rest } = t;
      await prisma.turf.create({
        data: { ...rest, ownerId: owner.id, categoryId: categories[category].id },
      });
      console.log(`turf created: ${t.name}`);
    }
  }
  console.log("Seed done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
