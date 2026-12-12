import { randomBytes } from "node:crypto";
import type { JsonStore } from "./store.js";

/** "workspace": recalled anywhere. "conversation:<id>": recalled only where it was taken. */
export type NoteScope = "workspace" | `conversation:${string}`;

export interface Note {
  id: string;
  text: string;
  topic?: string;
  scope: NoteScope;
  /** Slack user ID of the person the note comes from. */
  author: string;
  /** Permalink of the message it was learned from. */
  source?: string;
  createdAt: string;
}

const STOPWORDS = new Set(
  "a an and are as at be by de des du en est et for from in is it la le les of on or que qui the to un une with".split(" "),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/** Notes the agent keeps between conversations: traceable (author, source) and reversible. */
export class Memory {
  constructor(
    private readonly store: JsonStore<Note[]>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  save(input: Omit<Note, "id" | "createdAt">): Note {
    const note: Note = {
      ...input,
      id: `n_${randomBytes(4).toString("hex")}`,
      createdAt: this.now().toISOString(),
    };
    this.store.update((notes) => [...notes, note]);
    return note;
  }

  /** The author of a note, or an admin, may remove it. */
  forget(id: string, by: { id: string; isAdmin: boolean }): "forgotten" | "not_found" | "not_allowed" {
    const notes = this.store.read();
    const note = notes.find((n) => n.id === id);
    if (!note) return "not_found";
    if (note.author !== by.id && !by.isAdmin) return "not_allowed";
    this.store.write(notes.filter((n) => n.id !== id));
    return "forgotten";
  }

  /** Notes visible from a conversation: workspace notes plus that conversation's own. */
  private visible(channelId: string): Note[] {
    return this.store
      .read()
      .filter((n) => n.scope === "workspace" || n.scope === `conversation:${channelId}`);
  }

  /** Keyword overlap, most relevant first, newest first on ties. */
  search(query: string, channelId: string, limit = 8): Note[] {
    const wanted = new Set(tokenize(query));
    if (wanted.size === 0) return [];
    return this.visible(channelId)
      .map((note) => {
        const words = new Set(tokenize(`${note.topic ?? ""} ${note.text}`));
        let score = 0;
        for (const w of wanted) if (words.has(w)) score += 1;
        return { note, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.note.createdAt.localeCompare(a.note.createdAt))
      .slice(0, limit)
      .map((x) => x.note);
  }
}
