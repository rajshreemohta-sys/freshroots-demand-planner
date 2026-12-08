import { describe, expect, it } from "vitest";
import { editGuard } from "../src/lib/guard";

describe("edit guard", () => {
  it("warns above 2x and below 0.5x, allows the band in between", () => {
    expect(editGuard(100, 201)).toMatch(/more than 2×/);
    expect(editGuard(100, 200)).toBeNull();
    expect(editGuard(100, 50)).toBeNull();
    expect(editGuard(100, 49)).toMatch(/less than half/);
    expect(editGuard(100, 0)).toMatch(/less than half/);
  });
  it("does not guard when the recommendation is 0", () => {
    expect(editGuard(0, 500)).toBeNull();
  });
});
