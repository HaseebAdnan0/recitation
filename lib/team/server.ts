// Teams: who shares an owner's Team plan. SERVER ONLY.

import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { isDuplicateKey } from "@/lib/db/errors";
import { dbExecute, dbQuery, withTransaction } from "@/lib/db/client";
import { lockUser } from "@/lib/db/lock-user";
import { planAllows, PLANS, type PlanId } from "@/lib/plans/plans";
import { isActive, ownPlan, TEAM_PLANS } from "@/lib/plans/server";
import { ensureProjectTables, unshareProjectsOf } from "@/lib/projects/server";
import { ensureTeamTables } from "@/lib/team/tables";
import type { TeamOverview } from "@/lib/team/types";

/** Seats to give out, the owner's own one aside. */
const maxSeats = (plan: PlanId) => PLANS[plan].seats - 1;
const isTeamPlan = (plan: PlanId) => planAllows(plan, "teamSeats");

const OWNER_EMAILS_PER_DAY = 20;
const RECIPIENT_EMAILS_PER_DAY = 3;

interface Account {
  id: number;
  email: string;
}

const OWNER_HAS_TEAM_PLAN = `EXISTS (
  SELECT 1 FROM subscriptions s WHERE s.user_id = m.owner_id AND s.plan IN (${TEAM_PLANS}) AND ${isActive("s")}
)`;

export async function teamOverview(user: Account): Promise<TeamOverview> {
  await ensureTeamTables();
  const [plan, seats, others] = await Promise.all([
    ownPlan(user.id),
    dbQuery<{ id: number; email: string; member_id: number | null }>(
      "SELECT id, email, member_id FROM team_members WHERE owner_id = ? ORDER BY id",
      [user.id],
    ),
    dbQuery<{ id: number; member_id: number | null; owner_email: string; active: number }>(
      `SELECT m.id, m.member_id, u.email AS owner_email, ${OWNER_HAS_TEAM_PLAN} AS active
         FROM (SELECT id, owner_id, member_id FROM team_members WHERE member_id = ?
               UNION ALL
               SELECT id, owner_id, member_id FROM team_members WHERE email = ? AND member_id IS NULL) m
         JOIN users u ON u.id = m.owner_id`,
      [user.id, user.email],
    ),
  ]);
  const joined = others.find(({ member_id }) => member_id !== null);
  const ownsTeam = isTeamPlan(plan) || seats.length > 0;
  return {
    owned: ownsTeam
      ? {
          active: isTeamPlan(plan),
          maxSeats: maxSeats(plan),
          seats: seats.map(({ id, email, member_id }) => ({ id, email, joined: member_id !== null })),
        }
      : null,
    membership: joined ? { ownerEmail: joined.owner_email, active: Boolean(joined.active) } : null,
    invitations: others
      .filter(({ member_id, active }) => member_id === null && active)
      .map(({ id, owner_email }) => ({ id, ownerEmail: owner_email })),
  };
}

/** Whether everyone already on the owner's team would fit a plan. */
export async function teamFits(ownerId: number, plan: PlanId): Promise<boolean> {
  await ensureTeamTables();
  const [row] = await dbQuery<{ seats: number }>("SELECT COUNT(*) AS seats FROM team_members WHERE owner_id = ?", [ownerId]);
  return !isTeamPlan(plan) || Number(row.seats) <= maxSeats(plan);
}

export type InviteOutcome = "no-plan" | "own-email" | "full" | "already-joined" | "invited" | "invited-no-email";

/**
 * Hold a seat for someone. "invited" means an invitation email may go out now;
 * "invited-no-email" means today's limit on those is used up.
 */
export async function inviteToTeam(owner: Account, email: string): Promise<InviteOutcome> {
  if (email === owner.email) return "own-email";
  const plan = await ownPlan(owner.id);
  if (!isTeamPlan(plan)) return "no-plan";
  await ensureTeamTables();
  // Outside the transaction: the range this locks would deadlock with other owners inviting.
  await dbExecute("DELETE FROM team_invite_emails WHERE owner_id = ? AND sent_at < NOW() - INTERVAL 1 DAY", [owner.id]);
  return withTransaction(async (conn) => {
    await lockUser(conn, owner.id);
    const [seats] = await conn.execute<RowDataPacket[]>("SELECT email, member_id FROM team_members WHERE owner_id = ?", [
      owner.id,
    ]);
    const existing = seats.find((seat) => seat.email === email);
    if (existing && existing.member_id !== null) return "already-joined";
    if (!existing) {
      if (seats.length >= maxSeats(plan)) return "full";
      await conn.execute("INSERT INTO team_members (owner_id, email) VALUES (?, ?)", [owner.id, email]);
    }
    return (await countInviteEmail(conn, owner.id, email)) ? "invited" : "invited-no-email";
  });
}

/** Count one more invitation email, unless that passes a daily limit. */
async function countInviteEmail(conn: PoolConnection, ownerId: number, email: string): Promise<boolean> {
  const [[sent]] = await conn.execute<RowDataPacket[]>(
    `SELECT (SELECT COUNT(*) FROM team_invite_emails WHERE owner_id = ? AND sent_at > NOW() - INTERVAL 1 DAY) AS by_owner,
            (SELECT COUNT(*) FROM team_invite_emails WHERE email = ? AND sent_at > NOW() - INTERVAL 1 DAY) AS to_recipient`,
    [ownerId, email],
  );
  if (Number(sent.by_owner) >= OWNER_EMAILS_PER_DAY || Number(sent.to_recipient) >= RECIPIENT_EMAILS_PER_DAY) return false;
  await conn.execute("INSERT INTO team_invite_emails (owner_id, email) VALUES (?, ?)", [ownerId, email]);
  return true;
}

/** Take a seat back, whether or not the person joined. False when this owner has no such seat. */
export async function removeSeat(ownerId: number, seatId: number): Promise<boolean> {
  return vacateSeat("id = ? AND owner_id = ?", [seatId, ownerId]);
}

/** False when the user is in nobody's team. */
export async function leaveTeam(userId: number): Promise<boolean> {
  return vacateSeat("member_id = ?", [userId]);
}

async function vacateSeat(condition: string, params: number[]): Promise<boolean> {
  await ensureTeamTables();
  await ensureProjectTables();
  return withTransaction(async (conn) => {
    const [[seat]] = await conn.execute<RowDataPacket[]>(
      `SELECT id, owner_id, member_id FROM team_members WHERE ${condition} FOR UPDATE`,
      params,
    );
    if (!seat) return false;
    await conn.execute("DELETE FROM team_members WHERE id = ?", [seat.id]);
    if (seat.member_id !== null) await unshareProjectsOf(conn, seat.member_id, seat.owner_id);
    return true;
  });
}

export type AcceptOutcome = "joined" | "not-found" | "owns-team" | "in-team";

/** Join the team of an invitation sent to this user's email. */
export async function acceptInvitation(user: Account, seatId: number): Promise<AcceptOutcome> {
  if (isTeamPlan(await ownPlan(user.id))) return "owns-team";
  await ensureTeamTables();
  try {
    const { affectedRows } = await dbExecute(
      `UPDATE team_members m SET m.member_id = ?
        WHERE m.id = ? AND m.email = ? AND m.member_id IS NULL AND ${OWNER_HAS_TEAM_PLAN}`,
      [user.id, seatId, user.email],
    );
    return affectedRows === 1 ? "joined" : "not-found";
  } catch (err) {
    if (isDuplicateKey(err)) return "in-team";
    throw err;
  }
}

/** Turn down an invitation sent to this user's email. */
export async function declineInvitation(user: Account, seatId: number): Promise<boolean> {
  await ensureTeamTables();
  const { affectedRows } = await dbExecute("DELETE FROM team_members WHERE id = ? AND email = ? AND member_id IS NULL", [
    seatId,
    user.email,
  ]);
  return affectedRows === 1;
}
