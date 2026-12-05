import { expect, test } from "vitest";
import { initialState, type State } from "../src/game";
import { decodeSave, encodeSave } from "../src/save";

test.each<Partial<State>>([
  { x: -109 }, { x: 109 }, { z: -109 }, { z: 109 }, { health: 0 },
  { health: 3.5 }, { stamina: 101 }, { shards: 13 }, { berries: 9 },
  { collected: [12] }, { collected: [0, 0] }, { pickedBerries: [6] },
  { defeated: [0, 0] }, { beacons: [true] }, { dials: [1.5, 0, 2] },
  { checkpoint: -2 }, { checkpoint: 3 }, { checkpoint: 0 },
  { shards: 1 }, { berries: 3 }, { completed: true },
])("rejects invalid or inconsistent saved progress (%o)", (override) => {
  expect(decodeSave(encodeSave({ ...initialState(), ...override }))).toBeNull();
});
