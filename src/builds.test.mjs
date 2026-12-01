// node src/builds.test.mjs — a newer build must never leave the old audio in the account.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import * as auth from "./auth.js";

const sqlite = new DatabaseSync(":memory:"), stored = new Map();
const wrap = (sql) => {
  let args = [];
  const st = { bind: (...a) => { args = a; return st; }, first: async () => sqlite.prepare(sql).get(...args) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...args) }), run: async () => { sqlite.prepare(sql).run(...args); return {}; }, exec: () => sqlite.prepare(sql).run(...args) };
  return st;
};
const env = { DB: { prepare: wrap, batch: async (list) => { for (const s of list) s.exec(); return []; } },
  AUDIO: { put: async (k, v) => { stored.set(k, v); return { size: v.length }; }, delete: async (ks) => { for (const k of [ks].flat()) stored.delete(k); } } };
await auth.authDb(env);
const user = { id: "own1own1own1own1own1own1" };
const lib = (build) => ({ albums: [{ id: "alb1alb1", trackIds: ["trk1trk1", "trk2trk2"], updatedAt: 1 }],
  tracks: [{ id: "trk1trk1", albumId: "alb1alb1", build, tags: {} }, { id: "trk2trk2", albumId: "alb1alb1", tags: {} }] });
const has = async () => (await auth.readLibrary(env, user)).tracks.map((t) => t.audio);

await auth.writeLibrary(env, user, lib());
for (const id of ["trk1trk1", "trk2trk2"]) await auth.putAudio(env, user, id, "build one", 9);
await auth.writeLibrary(env, user, lib());
assert.deepEqual(await has(), [true, true], "an unchanged library keeps its audio");
await auth.writeLibrary(env, user, lib(2));
assert.deepEqual(await has(), [false, true], "build 2 drops build 1's audio, and only that song's");
await auth.putAudio(env, user, "trk1trk1", "build two", 9);
await auth.writeLibrary(env, user, lib(2));
assert.deepEqual(await has(), [true, true]);
assert.equal(stored.get(`${user.id}/trk1trk1`), "build two");
console.log("builds ok");
