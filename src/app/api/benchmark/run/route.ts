import { auth } from "@clerk/nextjs/server";
import { after } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { runBenchmark, type ProviderSpec } from "@/lib/benchmark/run-benchmark";

/**
 * Benchmark trigger (route handler).
 *
 * Admin-gated, mirroring src/proxy.ts (Clerk session metadata.role === "admin").
 * The group(s) are created up front so the response carries the group id(s)
 * immediately; the actual provider runs happen in the background via after(),
 * filling benchmarkRuns rows that the admin UI subscribes to and watches live.
 *
 * NOTE: This only works in local Node. The background Convex writes use the
 * unauthenticated local-Node convention (see convex/cli.ts), and the live
 * subscription auth assumed by the admin UI is a local-dev concern.
 */
export const runtime = "nodejs";

type Body = {
  promptId: string;
  inputKind: "chapter" | "book" | "fixture";
  chapterId?: string;
  bookId?: string;
  fixtureId?: string;
  providers: ProviderSpec[];
  suite?: string;
  createdBy?: string;
};

export async function POST(req: Request) {
  const { userId, sessionClaims } = await auth();
  if (!userId) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }
  if (sessionClaims?.metadata?.role !== "admin") {
    return Response.json({ error: "Admin only" }, { status: 403 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { providers } = body;
  if (!Array.isArray(providers) || providers.length === 0) {
    return Response.json(
      { error: "providers must be a non-empty array of { provider, model }" },
      { status: 400 },
    );
  }

  const createdBy = body.createdBy ?? userId;
  const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

  // ── Suite: one group per fixture, created up front ────────────────────────
  if (body.suite) {
    const fixtures = await client.query(api.benchmarks.listFixturesBySuite, {
      suite: body.suite,
    });
    if (fixtures.length === 0) {
      return Response.json(
        { error: `No fixtures in suite "${body.suite}"` },
        { status: 400 },
      );
    }

    const groups = await Promise.all(
      fixtures.map((f) =>
        client
          .mutation(api.benchmarks.createGroup, {
            label: `${f.promptId} — ${f.label}`,
            promptId: f.promptId,
            inputKind: "fixture" as const,
            fixtureId: f.slug,
            createdBy,
          })
          .then((groupId) => ({ fixture: f, groupId })),
      ),
    );

    after(async () => {
      for (const { fixture, groupId } of groups) {
        await runBenchmark({
          groupId,
          promptId: fixture.promptId,
          inputKind: "fixture",
          fixtureId: fixture.slug,
          providers,
          createdBy,
          label: `${fixture.promptId} — ${fixture.label}`,
          client,
        });
      }
    });

    return Response.json({ groupIds: groups.map((g) => g.groupId) });
  }

  // ── Single comparison: create the group, run providers in background ──────
  if (!body.promptId || !body.inputKind) {
    return Response.json(
      { error: "promptId and inputKind are required (or pass suite)" },
      { status: 400 },
    );
  }

  const fixtureLabel =
    body.inputKind === "fixture" && body.fixtureId
      ? `fixture ${body.fixtureId}`
      : body.inputKind;

  const groupId: Id<"benchmarkGroups"> = await client.mutation(
    api.benchmarks.createGroup,
    {
      label: `${body.promptId} — ${fixtureLabel}`,
      promptId: body.promptId,
      inputKind: body.inputKind,
      chapterId: body.chapterId
        ? (body.chapterId as Id<"chapters">)
        : undefined,
      bookId: body.bookId ? (body.bookId as Id<"books">) : undefined,
      fixtureId: body.fixtureId,
      createdBy,
    },
  );

  after(async () => {
    await runBenchmark({
      groupId,
      promptId: body.promptId,
      inputKind: body.inputKind,
      chapterId: body.chapterId,
      bookId: body.bookId,
      fixtureId: body.fixtureId,
      providers,
      createdBy,
      client,
    });
  });

  return Response.json({ groupId });
}
