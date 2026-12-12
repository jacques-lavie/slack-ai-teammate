import { randomBytes } from "node:crypto";
import type { WebClient } from "@slack/web-api";
import type { Config } from "./config.js";

/** unavailable: this platform has no way yet to ask a human for a go-ahead. */
export type ApprovalOutcome = "approved" | "declined" | "expired" | "unavailable";

export interface ApprovalRequest {
  /** Where the request is posted. */
  channel: string;
  threadTs?: string;
  /** Slack user IDs allowed to answer. */
  approvers: string[];
  /** One line: what the agent is about to do. */
  title: string;
  /** The exact content that will be sent. */
  preview: string;
}

interface Pending {
  request: ApprovalRequest;
  messageTs?: string;
  settle: (outcome: ApprovalOutcome) => void;
  timer: NodeJS.Timeout;
}

export const APPROVE_ACTION = "approval_approve";
export const DECLINE_ACTION = "approval_decline";

const mentions = (ids: string[]): string => ids.map((id) => `<@${id}>`).join(", ");
const quote = (text: string): string =>
  text
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");

/**
 * Human go-ahead for actions with consequences. The agent posts what it is about to do,
 * with two buttons, and waits. Nothing happens unless a named approver clicks "go ahead".
 */
export class Approvals {
  private readonly pending = new Map<string, Pending>();

  constructor(
    private readonly client: Pick<WebClient, "chat">,
    private readonly messages: Config["messages"],
    private readonly timeoutMs = 10 * 60_000,
  ) {}

  async request(request: ApprovalRequest): Promise<ApprovalOutcome> {
    if (request.approvers.length === 0) return "declined";
    const id = randomBytes(8).toString("hex");
    const header = this.messages.approvalPrompt.replace("{approver}", mentions(request.approvers));
    const body = `${header}\n*${request.title}*\n${quote(request.preview)}`;

    const outcome = new Promise<ApprovalOutcome>((resolve) => {
      const timer = setTimeout(() => void this.finish(id, "expired"), this.timeoutMs);
      timer.unref();
      this.pending.set(id, { request, settle: resolve, timer });
    });

    try {
      const posted = await this.client.chat.postMessage({
        channel: request.channel,
        thread_ts: request.threadTs,
        text: body,
        blocks: [
          { type: "section", text: { type: "mrkdwn", text: body } },
          {
            type: "actions",
            elements: [
              {
                type: "button",
                action_id: APPROVE_ACTION,
                style: "primary",
                text: { type: "plain_text", text: this.messages.approve },
                value: id,
              },
              {
                type: "button",
                action_id: DECLINE_ACTION,
                text: { type: "plain_text", text: this.messages.decline },
                value: id,
              },
            ],
          },
        ],
      });
      const entry = this.pending.get(id);
      if (entry) entry.messageTs = posted.ts;
    } catch (error) {
      await this.finish(id, "declined");
      throw error;
    }
    return outcome;
  }

  /**
   * Called when someone clicks a button. Returns a notice to show that person when the
   * click does not count (not an approver, or already answered).
   */
  async resolve(id: string, decision: "approve" | "decline", userId: string): Promise<{ notice?: string }> {
    const entry = this.pending.get(id);
    if (!entry) return { notice: this.messages.expired };
    if (!entry.request.approvers.includes(userId)) {
      return { notice: this.messages.notYours.replace("{approver}", mentions(entry.request.approvers)) };
    }
    await this.finish(id, decision === "approve" ? "approved" : "declined", userId);
    return {};
  }

  private async finish(id: string, outcome: ApprovalOutcome, userId?: string): Promise<void> {
    const entry = this.pending.get(id);
    if (!entry) return;
    this.pending.delete(id);
    clearTimeout(entry.timer);
    entry.settle(outcome);

    if (!entry.messageTs) return;
    const who = userId ? `<@${userId}>` : "";
    const status =
      outcome === "approved"
        ? this.messages.approved.replace("{user}", who)
        : outcome === "declined"
          ? this.messages.declined.replace("{user}", who)
          : this.messages.expired;
    const text = `*${entry.request.title}*\n${quote(entry.request.preview)}\n_${status}_`;
    try {
      // Replace the buttons with the outcome, so the thread keeps a trace of who decided.
      await this.client.chat.update({
        channel: entry.request.channel,
        ts: entry.messageTs,
        text,
        blocks: [{ type: "section", text: { type: "mrkdwn", text } }],
      });
    } catch {
      // The decision stands even if the message could not be updated.
    }
  }
}
