import { addLookup, NO_SHIFT, Shift } from "./core/shift";
import { K, readKey, writeKey } from "./store";

/** Counts a law lookup toward the current shift (no-op when off duty). */
export async function countLookup(): Promise<void> {
  const s = await readKey<Shift>(K.shift, NO_SHIFT);
  const next = addLookup(s);
  if (next !== s) await writeKey(K.shift, next);
}
