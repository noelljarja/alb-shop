import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Admin login (single account from env) and stats viewers (users table) use separate cookies. */
export const ADMIN_COOKIE = "admin_session";
export const STATS_COOKIE = "stats_session";
const MAX_AGE = 7 * 24 * 3600;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  return new TextEncoder().encode(s);
}

/** bcrypt hashes contain "$"; .env files may need them escaped as "\$". */
function adminHash() {
  return (process.env.ADMIN_PASSWORD_HASH ?? "").split("\\$").join("$").trim();
}

export async function checkCredentials(user: string, password: string): Promise<boolean> {
  const hash = adminHash();
  if (!hash || !process.env.ADMIN_USER) return false;
  const userOk = user === process.env.ADMIN_USER;
  const passOk = await bcrypt.compare(password, hash);
  return userOk && passOk;
}

async function setSessionCookie(name: string, sub: string) {
  const token = await new SignJWT({ sub }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(name, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

async function readSessionCookie(name: string): Promise<string | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

// ---------- admin ----------

export async function createSession(user: string) {
  await setSessionCookie(ADMIN_COOKIE, user);
}

export async function destroySession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function getAdmin(): Promise<string | null> {
  return readSessionCookie(ADMIN_COOKIE);
}

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<string> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

// ---------- stats viewers ----------

export const hashPassword = (password: string) => bcrypt.hash(password, 10);
let dummyHash: string | undefined;

/** Returns the user id when the email and password match an active user. */
export async function checkUserCredentials(email: string, password: string): Promise<number | null> {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email.trim().toLowerCase()));
  // Compare against a dummy hash for unknown emails so timing does not reveal which emails exist.
  dummyHash ??= bcrypt.hashSync("not-a-real-password", 10);
  const ok = await bcrypt.compare(password, u?.passwordHash ?? dummyHash);
  if (!u || !ok || !u.active) return null;
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, u.id));
  return u.id;
}

export async function createStatsSession(userId: number) {
  await setSessionCookie(STATS_COOKIE, String(userId));
}

export async function destroyStatsSession() {
  (await cookies()).delete(STATS_COOKIE);
}

export interface StatsViewer {
  name: string;
  isAdmin: boolean;
}

/** The admin, or an active stats user; null otherwise. Checks the database so deactivation works at once. */
export async function getStatsViewer(): Promise<StatsViewer | null> {
  const admin = await getAdmin();
  if (admin) return { name: admin, isAdmin: true };
  const sub = await readSessionCookie(STATS_COOKIE);
  const id = Number(sub);
  if (!sub || !Number.isInteger(id)) return null;
  const [u] = await db.select({ name: schema.users.name, active: schema.users.active }).from(schema.users).where(eq(schema.users.id, id));
  return u?.active ? { name: u.name, isAdmin: false } : null;
}

/** Use at the top of every /stats page. */
export async function requireStatsViewer(): Promise<StatsViewer> {
  const viewer = await getStatsViewer();
  if (!viewer) redirect("/stats/login");
  return viewer;
}
