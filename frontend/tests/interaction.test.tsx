import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Select } from "../src/design/select";
import { lens, venn } from "../src/design/venn";
import { links, packetsBy, usualSpeed } from "../src/views/replay";

afterEach(cleanup);

const options = [{ value: "a", label: "Alpha" }, { value: "b", label: "Bravo" }, { value: "c", label: "Charlie" }];

describe("Select", () => {
  const combobox = () => screen.getByRole("combobox", { name: "Letter" });

  it("is chosen from the keyboard and reports the new value once", () => {
    const changed = vi.fn();
    render(<Select label="Letter" value="a" options={options} onChange={changed} />);
    fireEvent.keyDown(combobox(), { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Alpha" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(combobox(), { key: "ArrowDown" });
    fireEvent.keyDown(combobox(), { key: "Enter" });
    expect(changed).toHaveBeenCalledExactlyOnceWith("b");
    expect(combobox().getAttribute("aria-expanded")).toBe("false");
  });

  it("jumps by typing and leaves the value alone on Escape", () => {
    const changed = vi.fn();
    render(<Select label="Letter" value="a" options={options} onChange={changed} />);
    fireEvent.click(combobox());
    fireEvent.keyDown(combobox(), { key: "c" });
    expect(combobox().getAttribute("aria-activedescendant")).toMatch(/-2$/);
    fireEvent.keyDown(combobox(), { key: "Escape" });
    expect(changed).not.toHaveBeenCalled();
    expect(combobox().getAttribute("aria-expanded")).toBe("false");
  });

  it("carries its value into a form", () => {
    const { container } = render(<form><Select name="interface" label="Letter" options={options} /></form>);
    fireEvent.click(combobox());
    fireEvent.click(screen.getByRole("option", { name: "Charlie" }));
    expect(new FormData(container.querySelector("form") as HTMLFormElement).get("interface")).toBe("c");
  });
});

describe("Venn geometry", () => {
  const overlap = (shape: ReturnType<typeof venn>) => lens(shape.left.r, shape.right.r, shape.right.x - shape.left.x);

  it("gives the shared region an area in proportion to the shared count", () => {
    const shape = venn(30, 50, 20);
    expect(overlap(shape) / (Math.PI * shape.left.r ** 2)).toBeCloseTo(20 / 50, 3);
    expect((shape.right.r / shape.left.r) ** 2).toBeCloseTo(70 / 50, 5);
  });

  it("keeps the circles apart when nothing is shared and nests a full subset", () => {
    expect(overlap(venn(10, 10, 0))).toBe(0);
    const nested = venn(0, 30, 10);
    expect(overlap(nested)).toBeCloseTo(Math.PI * nested.left.r ** 2, 2);
  });
});

describe("Replay of a capture", () => {
  const flow = { client: "10.0.0.2", server: "10.0.0.1", protocol: "TCP", port: 80, packets: 4, bytes: 400, syn: 1, accepted: 1, refused: 0, first: "1970-01-01T00:01:50+00:00", last: "1970-01-01T00:02:00+00:00" };

  it("merges both directions of a pair and measures time from the start of the capture", () => {
    const [link] = links([flow, { ...flow, client: "10.0.0.1", server: "10.0.0.2", port: 22, packets: 1, bytes: 50, first: "1970-01-01T00:01:45+00:00" }], 100);
    expect(link).toMatchObject({ a: "10.0.0.1", b: "10.0.0.2", packets: 5, bytes: 450, first: 5, last: 20 });
  });

  it("counts only the packets recorded up to the chosen moment", () => {
    expect(packetsBy([3, 0, 5], 2, 0)).toBe(3);
    expect(packetsBy([3, 0, 5], 2, 4.5)).toBe(8);
    expect(usualSpeed(1200)).toBe(60);
  });
});
