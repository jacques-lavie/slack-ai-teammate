import assert from "node:assert/strict";
import { test } from "node:test";
import { Approvals } from "../src/approvals.js";
import { fakeSlack, makeConfig } from "./helpers.js";

const messages = makeConfig().messages;
const request = { channel: "C0123ABCDEF", approvers: ["U0ALICE0000"], title: "Post in #general", preview: "Hello team" };

/** Post the request, then return the approval ID carried by its buttons. */
async function open(approvals: Approvals, calls: { method: string; args: Record<string, unknown> }[]) {
  const outcome = approvals.request(request);
  await new Promise((r) => setImmediate(r));
  const post = calls.find((c) => c.method === "chat.postMessage")!;
  const blocks = post.args.blocks as { elements?: { value: string }[] }[];
  return { outcome, id: blocks[1]!.elements![0]!.value, post };
}

test("the request shows what will be sent and who may answer", async () => {
  const { client, calls } = fakeSlack();
  const approvals = new Approvals(client, messages);
  const { post, id, outcome } = await open(approvals, calls);
  assert.match(post.args.text as string, /<@U0ALICE0000>/);
  assert.match(post.args.text as string, /\*Post in #general\*\n> Hello team/);
  await approvals.resolve(id, "decline", "U0ALICE0000");
  assert.equal(await outcome, "declined");
});

test("only a named approver can give the go-ahead", async () => {
  const { client, calls } = fakeSlack();
  const approvals = new Approvals(client, messages);
  const { outcome, id } = await open(approvals, calls);

  const stranger = await approvals.resolve(id, "approve", "U0BOB000000");
  assert.match(stranger.notice ?? "", /<@U0ALICE0000>/);

  assert.deepEqual(await approvals.resolve(id, "approve", "U0ALICE0000"), {});
  assert.equal(await outcome, "approved");
  const update = calls.find((c) => c.method === "chat.update")!;
  assert.match(update.args.text as string, /Approved by <@U0ALICE0000>/);
  assert.equal((update.args.blocks as unknown[]).length, 1, "buttons are removed");
});

test("a second click on an answered request does nothing", async () => {
  const { client, calls } = fakeSlack();
  const approvals = new Approvals(client, messages);
  const { outcome, id } = await open(approvals, calls);
  await approvals.resolve(id, "decline", "U0ALICE0000");
  assert.equal(await outcome, "declined");
  assert.ok((await approvals.resolve(id, "approve", "U0ALICE0000")).notice);
});

test("no answer means no action", async () => {
  const { client } = fakeSlack();
  const approvals = new Approvals(client, messages, 20);
  assert.equal(await approvals.request(request), "expired");
});

test("with nobody to ask, the answer is no", async () => {
  const { client, calls } = fakeSlack();
  assert.equal(await new Approvals(client, messages).request({ ...request, approvers: [] }), "declined");
  assert.equal(calls.length, 0);
});
