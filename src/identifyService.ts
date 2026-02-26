import { pool } from "./db";
import { Contact, IdentifyRequest, IdentifyResponse } from "./types";

// ─── Helpers ───────────────────────────────────────────────────────────────

async function findMatchingContacts(email: string | null | undefined, phoneNumber: string | null | undefined): Promise<Contact[]> {
  const conditions: string[] = [];
  const values: (string | null)[] = [];
  let idx = 1;

  if (email) {
    conditions.push(`email = $${idx++}`);
    values.push(email);
  }
  if (phoneNumber) {
    conditions.push(`"phoneNumber" = $${idx++}`);
    values.push(String(phoneNumber));
  }

  if (conditions.length === 0) return [];

  const query = `
    SELECT * FROM "Contact"
    WHERE (${conditions.join(" OR ")})
    AND "deletedAt" IS NULL
    ORDER BY "createdAt" ASC
  `;

  const result = await pool.query<Contact>(query, values);
  return result.rows;
}

async function getAllContactsInCluster(primaryId: number): Promise<Contact[]> {
  const result = await pool.query<Contact>(
    `SELECT * FROM "Contact"
     WHERE (id = $1 OR "linkedId" = $1)
     AND "deletedAt" IS NULL
     ORDER BY "createdAt" ASC`,
    [primaryId]
  );
  return result.rows;
}

async function createContact(
  email: string | null,
  phoneNumber: string | null,
  linkedId: number | null,
  linkPrecedence: "primary" | "secondary"
): Promise<Contact> {
  const result = await pool.query<Contact>(
    `INSERT INTO "Contact" (email, "phoneNumber", "linkedId", "linkPrecedence")
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [email || null, phoneNumber ? String(phoneNumber) : null, linkedId, linkPrecedence]
  );
  return result.rows[0];
}

async function demoteToPrimary(contactId: number, newLinkedId: number): Promise<void> {
  await pool.query(
    `UPDATE "Contact"
     SET "linkedId" = $1, "linkPrecedence" = 'secondary', "updatedAt" = NOW()
     WHERE id = $2`,
    [newLinkedId, contactId]
  );
  // Also re-link all contacts that were pointing to this now-secondary contact
  await pool.query(
    `UPDATE "Contact"
     SET "linkedId" = $1, "updatedAt" = NOW()
     WHERE "linkedId" = $2 AND "deletedAt" IS NULL`,
    [newLinkedId, contactId]
  );
}

function buildResponse(allContacts: Contact[]): IdentifyResponse {
  const primary = allContacts.find(c => c.linkPrecedence === "primary")!;
  const secondaries = allContacts.filter(c => c.linkPrecedence === "secondary");

  // Deduplicate — primary's values come first
  const emails: string[] = [];
  const phoneNumbers: string[] = [];

  if (primary.email) emails.push(primary.email);
  if (primary.phoneNumber) phoneNumbers.push(primary.phoneNumber);

  for (const c of secondaries) {
    if (c.email && !emails.includes(c.email)) emails.push(c.email);
    if (c.phoneNumber && !phoneNumbers.includes(c.phoneNumber)) phoneNumbers.push(c.phoneNumber);
  }

  return {
    contact: {
      primaryContatctId: primary.id,
      emails,
      phoneNumbers,
      secondaryContactIds: secondaries.map(c => c.id),
    },
  };
}

// ─── Main Logic ────────────────────────────────────────────────────────────

export async function identifyContact(req: IdentifyRequest): Promise<IdentifyResponse> {
  const { email, phoneNumber } = req;

  // Validate: at least one must be provided
  if (!email && !phoneNumber) {
    throw new Error("At least one of email or phoneNumber must be provided");
  }

  const phone = phoneNumber ? String(phoneNumber) : null;

  // Step 1: Find all contacts matching either email or phone
  const matchingContacts = await findMatchingContacts(email, phone);

  // ── CASE 1: No existing contacts → create new primary ──
  if (matchingContacts.length === 0) {
    const newContact = await createContact(email || null, phone, null, "primary");
    return buildResponse([newContact]);
  }

  // ── Resolve all primaries from the matching contacts ──
  // A match could be a secondary, so we need to find its root primary
  const primaryIds = new Set<number>();
  for (const c of matchingContacts) {
    primaryIds.add(c.linkPrecedence === "primary" ? c.id : c.linkedId!);
  }

  // Fetch all primary contacts
  const primaries: Contact[] = [];
  for (const pid of primaryIds) {
    const res = await pool.query<Contact>(
      `SELECT * FROM "Contact" WHERE id = $1 AND "deletedAt" IS NULL`,
      [pid]
    );
    if (res.rows[0]) primaries.push(res.rows[0]);
  }

  // Sort primaries by createdAt — oldest is the true primary
  primaries.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const truePrimary = primaries[0];

  // ── CASE 2: Multiple primaries found → merge newer ones into oldest ──
  if (primaries.length > 1) {
    for (let i = 1; i < primaries.length; i++) {
      await demoteToPrimary(primaries[i].id, truePrimary.id);
    }
  }

  // Step 2: Fetch all contacts now in the cluster
  let allContacts = await getAllContactsInCluster(truePrimary.id);

  // ── CASE 3: Incoming request has new info not already in cluster ──
  const existingEmails = allContacts.map(c => c.email).filter(Boolean);
  const existingPhones = allContacts.map(c => c.phoneNumber).filter(Boolean);

  const isNewEmail = email && !existingEmails.includes(email);
  const isNewPhone = phone && !existingPhones.includes(phone);

  if (isNewEmail || isNewPhone) {
    // Create a new secondary contact with the new info
    await createContact(email || null, phone, truePrimary.id, "secondary");
    // Re-fetch updated cluster
    allContacts = await getAllContactsInCluster(truePrimary.id);
  }

  return buildResponse(allContacts);
}
