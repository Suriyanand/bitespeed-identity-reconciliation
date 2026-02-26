import { Pool } from "pg";
import dotenv from "dotenv";
dotenv.config();

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

export async function initDB(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "Contact" (
      id            SERIAL PRIMARY KEY,
      "phoneNumber" VARCHAR(20),
      email         VARCHAR(255),
      "linkedId"    INTEGER REFERENCES "Contact"(id) ON DELETE SET NULL,
      "linkPrecedence" VARCHAR(10) NOT NULL CHECK ("linkPrecedence" IN ('primary', 'secondary')),
      "createdAt"   TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      "updatedAt"   TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      "deletedAt"   TIMESTAMP WITH TIME ZONE
    );

    CREATE INDEX IF NOT EXISTS idx_contact_email ON "Contact"(email) WHERE "deletedAt" IS NULL;
    CREATE INDEX IF NOT EXISTS idx_contact_phone ON "Contact"("phoneNumber") WHERE "deletedAt" IS NULL;
    CREATE INDEX IF NOT EXISTS idx_contact_linked ON "Contact"("linkedId") WHERE "deletedAt" IS NULL;
  `);
  console.log("✅ Database initialized");
}
