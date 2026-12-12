import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory, type Note } from "../src/memory.js";
import { MemoryStore } from "../src/store.js";

const fresh = () => new Memory(new MemoryStore<Note[]>(() => []));

test("notes are found by keyword, accents and case aside", () => {
  const memory = fresh();
  memory.save({ text: "Les factures sont validées par la comptabilité chaque vendredi.", scope: "workspace", author: "U1" });
  memory.save({ text: "The staging server restarts at night.", scope: "workspace", author: "U2" });
  const found = memory.search("qui valide les FACTURES ?", "C1");
  assert.equal(found.length, 1);
  assert.match(found[0]!.text, /factures/);
  assert.deepEqual(memory.search("nothing relevant here", "C1"), []);
});

test("a note taken in a private conversation is only recalled there", () => {
  const memory = fresh();
  memory.save({ text: "Budget ceiling is 40k.", scope: "conversation:D1", author: "U1" });
  assert.equal(memory.search("budget ceiling", "D1").length, 1);
  assert.equal(memory.search("budget ceiling", "C2").length, 0);
});

test("only the author or an admin can remove a note", () => {
  const memory = fresh();
  const note = memory.save({ text: "Deploys happen on Tuesdays.", scope: "workspace", author: "U1" });
  assert.equal(memory.forget(note.id, { id: "U2", isAdmin: false }), "not_allowed");
  assert.equal(memory.forget("n_missing", { id: "U1", isAdmin: false }), "not_found");
  assert.equal(memory.forget(note.id, { id: "U1", isAdmin: false }), "forgotten");
  assert.equal(memory.search("deploys tuesdays", "C1").length, 0);
});
