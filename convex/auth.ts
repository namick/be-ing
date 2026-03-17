import { QueryCtx, MutationCtx } from "./_generated/server";

export async function getAuthUserId(ctx: QueryCtx | MutationCtx): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return identity.subject;
}

export async function requireAuth(ctx: QueryCtx | MutationCtx): Promise<string> {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("Not authenticated");
  return userId;
}

/**
 * Require admin role. Checks the `role` field from Clerk's publicMetadata,
 * which is included in the JWT via session token customization.
 *
 * Setup: In Clerk Dashboard > Sessions > Edit session token, add:
 *   { "metadata": "{{user.public_metadata}}" }
 * Then set publicMetadata.role = "admin" on admin users.
 */
export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");

  // Custom claims from the JWT are available on the identity object
  const metadata = (identity as Record<string, unknown>).metadata as
    | { role?: string }
    | undefined;

  if (metadata?.role !== "admin") {
    throw new Error("Forbidden: admin access required");
  }

  return identity.subject;
}
