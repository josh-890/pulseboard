import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { claimStaleRefresh } from "@/lib/services/import/refresh-claim";

// DB-integration test (DEV database) for the throttled refresh claim (2026-12-28, now the weekly night run): only one
// caller wins a stale window, the timestamp is written at the start, a fresh one is never claimed.

const KEY = "test.refreshClaim.lastRefresh";
afterEach(async () => { await prisma.setting.deleteMany({ where: { key: KEY } }); });

describe("claimStaleRefresh", () => {
  it("claims a missing key once — the second caller gets false", async () => {
    expect(await claimStaleRefresh(KEY)).toBe(true);
    expect(await claimStaleRefresh(KEY)).toBe(false);
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    expect(Date.now() - new Date(row!.value).getTime()).toBeLessThan(60_000);
  });

  it("claims a stale window and only once among concurrent callers", async () => {
    await prisma.setting.create({ data: { key: KEY, value: new Date(Date.now() - 25 * 3600_000).toISOString() } });
    const results = await Promise.all(Array.from({ length: 5 }, () => claimStaleRefresh(KEY)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("leaves a fresh window alone", async () => {
    const fresh = new Date(Date.now() - 2 * 3600_000).toISOString();
    await prisma.setting.create({ data: { key: KEY, value: fresh } });
    expect(await claimStaleRefresh(KEY)).toBe(false);
    expect((await prisma.setting.findUnique({ where: { key: KEY } }))!.value).toBe(fresh);
  });
});
