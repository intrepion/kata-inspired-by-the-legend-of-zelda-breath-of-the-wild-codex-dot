import { expect, test } from "vitest";
import { Game, SHARDS } from "../src/game";
import { decodeSave, encodeSave } from "../src/save";
import { BEACONS, BERRIES, DIALS, ENEMIES, LOOKOUT, LOOKOUT_TOP, height } from "../src/world";

const idle = { x: 0, z: 0, sprint: false };
function put(game: Game, point: { x: number; z: number }, y = height(point.x, point.z)) {
  Object.assign(game.state, { x: point.x, z: point.z, y, vy: 0 });
}

test("wayfinder prompts distinguish the raised shard, ripe berries, dials and restored beacons", () => {
  const game = new Game();
  put(game, SHARDS[11]);
  expect(game.nearby()).not.toContain("Gather aster shard");
  put(game, SHARDS[11], LOOKOUT_TOP + 1);
  expect(game.nearby()).toBe("E · Gather aster shard");
  game.interact();
  expect(game.nearby()).not.toContain("Gather aster shard");
  put(game, BERRIES[0]);
  expect(game.nearby()).toBe("E · Gather sunberry");
  expect(game.interact()).toContain("Sunberry gathered");
  expect(game.state.berries).toBe(3);
  game.interact();
  expect(game.state.berries).toBe(3);
  put(game, DIALS[0]);
  expect(game.nearby()).toContain("Turn dial 1");
  game.state.beacons[1] = true;
  expect(game.nearby()).not.toContain("Turn dial");
  put(game, BEACONS[2]);
  expect(game.nearby()).toContain("Awaken Sentinel Court");
  game.state.beacons[0] = true;
  game.state.defeated = [0, 1, 2];
  expect(game.interact()).toContain("All currents restored");
  expect(game.nearby()).toContain("Rest at Sentinel Court");
});

test("a sentinel closes in, attacks once during recovery immunity and returns when drawn away", () => {
  const game = new Game();
  const enemy = game.enemies[0];
  put(game, {x: ENEMIES[0].x, z: ENEMIES[0].z + 10});
  const start = enemy.z;
  game.update(.5, idle);
  expect(enemy.z).toBeGreaterThan(start);
  put(game, {x: enemy.x, z: enemy.z + 1});
  game.update(.1, idle);
  expect(enemy.phase).toBe("warning");
  game.update(.98, idle);
  expect(game.state.health).toBe(4);
  game.damage(1);
  expect(game.state.health).toBe(4);
  put(game, {x: 0, z: 72});
  game.update(1.6, idle);
  expect(enemy.phase).toBe("idle");
  enemy.x += 25;
  game.update(.1, idle);
  expect([enemy.x,enemy.z]).toEqual([ENEMIES[0].x,ENEMIES[0].z]);
  game.invulnerable = 0; game.state.health = 1;
  game.damage(1);
  expect([game.state.x,game.state.z,game.state.health]).toEqual([5,77,5]);
});

test("the lookout lets a climber descend to the ground and prevents repeated attacks during cooldown", () => {
  const game = new Game();
  put(game, { x: LOOKOUT.x, z: LOOKOUT.z + LOOKOUT.radius + 1.1 });
  game.update(.2, {x: 0,z: -1,sprint: false});
  expect(game.climbing?.kind).toBe("lookout");
  game.update(.3, {x: 0,z: 1,sprint: false});
  expect(game.climbing).toBeNull();
  expect(game.message).toContain("Feet on the ground");
  put(game, ENEMIES[0]);
  expect(game.attack()).toBe(true);
  expect(game.attack()).toBe(false);
  expect(game.enemies[0].health).toBe(2);
});

test("save restoration handles first launch, lookout center and invalid dial completions", () => {
  expect(decodeSave(null)).toBeNull();
  const game = new Game();
  put(game, LOOKOUT, LOOKOUT_TOP);
  const restored = decodeSave(encodeSave(game.state))!;
  expect(restored.x).toBe(LOOKOUT.x);
  expect(restored.z).toBeCloseTo(LOOKOUT.z + LOOKOUT.radius + .85);
  game.state.beacons[1] = true;
  expect(decodeSave(encodeSave(game.state))).toBeNull();
  game.state.dials = [0, 1, 2];
  expect(decodeSave(encodeSave(game.state))?.beacons[1]).toBe(true);
});
