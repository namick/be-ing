const authConfig = {
  providers: [
    {
      // Clerk issuer domains are public identifiers, and Convex preview
      // deployments start without deployment env vars.
      domain: "https://glorious-glider-39.clerk.accounts.dev",
      applicationID: "convex",
    },
  ],
};

export default authConfig;
