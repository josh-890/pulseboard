import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getCurrentTenantId } from "@/lib/tenant-context";
import {
  getFullRefreshState,
  inNightWindow,
  maybeStartNightRun,
  NIGHT_RUN_KEY,
  startFullRefresh,
} from "@/lib/services/import/staging-full-refresh";

// The background full refresh (2026-12-28): never two at once per tenant; the weekly night run
// only between 02:00 and 05:00 Europe/Berlin and only once per ~week (claimed in Setting, DEV db).

const deferred = () => {
  let resolve!: (v: { statuses: number; matches: number }) => void;
  const promise = new Promise<{ statuses: number; matches: number }>((r) => { resolve = r; });
  return { promise, resolve };
};
const settle = () => new Promise((r) => setTimeout(r, 10));
let savedNight: { value: string } | null = null;

afterEach(async () => {
  if (savedNight) await prisma.setting.update({ where: { key: NIGHT_RUN_KEY }, data: { value: savedNight.value } });
  else await prisma.setting.deleteMany({ where: { key: NIGHT_RUN_KEY } });
  savedNight = null;
});

describe("the background full refresh", () => {
  it("runs once at a time and keeps how the last one ended", async () => {
    const t = `test-${Math.random()}`;
    const d = deferred();
    expect(startFullRefresh(t, "manual", () => d.promise).started).toBe(true);
    expect(startFullRefresh(t, "manual", () => d.promise).started).toBe(false);
    expect(getFullRefreshState(t).running?.reason).toBe("manual");
    d.resolve({ statuses: 3, matches: 1 });
    await settle();
    const s = getFullRefreshState(t);
    expect(s.running).toBeNull();
    expect([s.last?.statuses, s.last?.matches, s.last?.finishedAt != null]).toEqual([3, 1, true]);
    expect(startFullRefresh(t, "manual", async () => ({ statuses: 0, matches: 0 })).started).toBe(true);
  });

  it("night window = 02:00–05:00 Berlin (winter UTC+1, summer UTC+2)", () => {
    expect(inNightWindow(new Date("2026-12-28T00:59:00Z"))).toBe(false); // 01:59
    expect(inNightWindow(new Date("2026-12-28T01:00:00Z"))).toBe(true); // 02:00
    expect(inNightWindow(new Date("2026-12-28T03:59:00Z"))).toBe(true); // 04:59
    expect(inNightWindow(new Date("2026-12-28T04:00:00Z"))).toBe(false); // 05:00
    expect(inNightWindow(new Date("2026-07-01T00:30:00Z"))).toBe(true); // 02:30 CEST
  });

  it("the night run starts once a week, only at night", async () => {
    savedNight = await prisma.setting.findUnique({ where: { key: NIGHT_RUN_KEY }, select: { value: true } });
    await prisma.setting.deleteMany({ where: { key: NIGHT_RUN_KEY } });
    const tenant = getCurrentTenantId();
    const work = async () => ({ statuses: 0, matches: 0 });
    expect(await maybeStartNightRun(tenant, new Date("2026-12-28T12:00:00Z"), work)).toBe(false); // day
    expect(await maybeStartNightRun(tenant, new Date("2026-12-28T02:00:00Z"), work)).toBe(true);
    await settle();
    expect(await maybeStartNightRun(tenant, new Date("2026-12-28T03:00:00Z"), work)).toBe(false); // claimed this week
  });
});
