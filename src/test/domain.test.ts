import { describe, expect, it } from "vitest";
import { countPerDay, friendlyError, isDarkTheme, isPlanLimit, parseTheme, parseBearerKey, sha256Hex, successRate, toCsv, usagePercent } from "@/lib/domain";

const KEY = `wa_live_${"a1".repeat(32)}`;

describe("API key handling", () => {
  it("accepts only a well-formed bearer key", () => {
    expect(parseBearerKey(`Bearer ${KEY}`)).toBe(KEY);
    expect(parseBearerKey(KEY)).toBeNull();
    expect(parseBearerKey("Bearer wa_live_short")).toBeNull();
    expect(parseBearerKey(`Bearer ${KEY}zz`)).toBeNull();
    expect(parseBearerKey(null)).toBeNull();
  });

  it("hashes keys the same way the database does (SHA-256 hex)", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("success rate", () => {
  it("counts only finished tasks", () => {
    const rows = ["Completed", "Completed", "Completed", "Failed", "Running", "Scheduled"].map((status) => ({ status }));
    expect(successRate(rows)).toBe(75);
  });
  it("is unknown until a task has finished", () => {
    expect(successRate([{ status: "Running" }])).toBeNull();
  });
});

describe("plan usage", () => {
  it("shows the share of the limit in use and never exceeds 100%", () => {
    expect(usagePercent(1, 3)).toBe(33);
    expect(usagePercent(5, 3)).toBe(100);
    expect(usagePercent(2, 0)).toBe(0);
  });
  it("shows plan-limit errors without the internal prefix", () => {
    const e = { message: "PLAN_LIMIT: The Free plan allows up to 3 agents. Upgrade your plan to add more." };
    expect(isPlanLimit(e)).toBe(true);
    expect(friendlyError(e)).toBe("The Free plan allows up to 3 agents. Upgrade your plan to add more.");
  });
});

describe("daily counts", () => {
  it("puts each row in its day, oldest first, and drops rows outside the window", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const rows = ["2026-12-12T01:00:00Z", "2026-12-12T09:00:00Z", "2026-12-10T23:59:00Z", "2026-12-01T00:00:00Z"].map((created_at) => ({ created_at }));
    expect(countPerDay(rows, 3, now)).toEqual([1, 0, 2]);
  });
});

describe("CSV export", () => {
  it("quotes cells that contain commas, quotes or line breaks", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], [1, null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n1,');
  });
});

describe("appearance", () => {
  it("keeps light, dark and system, and falls back to dark", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme(null)).toBe("dark");
    expect(parseTheme("pink")).toBe("dark");
  });
  it("system follows the device, light and dark do not", () => {
    expect(isDarkTheme("system", true)).toBe(true);
    expect(isDarkTheme("system", false)).toBe(false);
    expect(isDarkTheme("light", true)).toBe(false);
    expect(isDarkTheme("dark", false)).toBe(true);
  });
});
