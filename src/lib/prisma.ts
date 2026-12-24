// One shared PrismaClient for the whole server.
// Reusing a single instance avoids opening too many database connections.
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
