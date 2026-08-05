// Clerk issuer domain.
//
// Read from the Convex deployment env rather than hardcoded, so the repo does
// not name a live instance. Set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard
// (Settings -> Environment Variables) for every deployment that needs auth.
//
// NOTE: Convex preview deployments start WITHOUT the prod env vars, so previews
// fall through to the placeholder below and auth will not work there until the
// variable is set on the preview deployment too. That tradeoff is deliberate —
// previously this was hardcoded to sidestep it.
const CLERK_ISSUER_DOMAIN =
  process.env.CLERK_JWT_ISSUER_DOMAIN ??
  "https://YOUR-INSTANCE.clerk.accounts.dev";

const authConfig = {
  providers: [
    {
      domain: CLERK_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
