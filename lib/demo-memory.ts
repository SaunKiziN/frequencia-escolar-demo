import { createDemoEngine } from "@/lib/demo-engine";
import type { DemoState } from "@/lib/demo-operations";
import { createDemoSeed, demoReferenceDate } from "@/lib/demo-seed";
import type { CivilDate } from "@/lib/types";

type DemoMemoryOptions = { today?: CivilDate; seed?: DemoState };

export function createDemoMemory({
  today = demoReferenceDate,
  seed = createDemoSeed(),
}: DemoMemoryOptions = {}) {
  return createDemoEngine(structuredClone(seed), today);
}
