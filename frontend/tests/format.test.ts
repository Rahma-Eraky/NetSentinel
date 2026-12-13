import { describe, expect, it } from "vitest";
import { seconds } from "../src/format";

describe("seconds", () => {
  it("never shows sixty seconds inside a minute", () => {
    expect(seconds(299.7)).toBe("5 min 0 s");
    expect(seconds(89.6)).toBe("1 min 30 s");
    expect(seconds(58.2)).toBe("58 s");
  });
});
