import { del, list, put } from "@vercel/blob";
import { randomBytes } from "node:crypto";
import type { Ledger, LedgerEntry } from "../../src/demo.js";

/**
 * The ledger of the trial room, kept in a private Vercel Blob store.
 *
 * One small blob per entry, and everything the cap needs is in its name:
 *   essai/<day>/<time>-<visitor>-<millionths of a dollar>-<random>
 * Reading a day is listing a folder. Nothing a visitor wrote is in there. The credentials come
 * from the environment the store is connected to (BLOB_READ_WRITE_TOKEN).
 */
const NAME = /^essai\/\d{4}-\d{2}-\d{2}\/(\d{13})-([a-f0-9]{16})-(\d{1,9})-[a-f0-9]{8}$/;
const MAX_PAGES = 10;

export function blobLedger(): Ledger {
  return {
    async list(day) {
      const entries: LedgerEntry[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await list({ prefix: `essai/${day}/`, limit: 1000, ...(cursor ? { cursor } : {}) });
        for (const blob of result.blobs) {
          const m = NAME.exec(blob.pathname);
          if (m) entries.push({ ref: blob.url, at: Number(m[1]), visitor: m[2]!, microUsd: Number(m[3]) });
        }
        if (!result.hasMore || !result.cursor) return entries;
        cursor = result.cursor;
      }
      throw new Error("The ledger of the day is longer than the room allows.");
    },
    async add(day, entry) {
      const name = `essai/${day}/${String(entry.at).padStart(13, "0")}-${entry.visitor}-${entry.microUsd}-${randomBytes(4).toString("hex")}`;
      const blob = await put(name, String(entry.microUsd), { access: "private", addRandomSuffix: false, contentType: "text/plain" });
      return blob.url;
    },
    async remove(ref) {
      await del(ref);
    },
  };
}
