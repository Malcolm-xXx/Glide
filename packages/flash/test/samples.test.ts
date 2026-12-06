import { describe, it, expect } from "vitest";
import referenceHome from "../examples/reference-home.glide?raw";
import studioHome from "../examples/studio-home.glide?raw";
import studioSettings from "../examples/studio-settings.glide?raw";
import counter from "../examples/counter.glide?raw";
import { parse, outline, printOutline } from "../src/index";

const files: Record<string, string> = { "reference-home": referenceHome, "studio-home": studioHome, "studio-settings": studioSettings, counter };

describe("Real Glide screens parse without mistakes", () => {
  for (const [name, title] of [
    ["reference-home", "the build map's reference Home screen"],
    ["studio-home", "the Sandbox Home phone's code"],
    ["studio-settings", "the Sandbox Settings phone's code"],
    ["counter", "the Counter sample"],
  ] as const) {
    it(`${title} reads into the same tree every time`, () => {
      const r = parse(files[name]!);
      expect(r.errors).toEqual([]);
      expect(printOutline(outline(r.program!))).toMatchSnapshot();
    });
  }
});
