export interface SearchMatch {
  number: number;
  url: string;
  fingerprint: string;
}

export interface SearchResult {
  fingerprint: string;
  matches: SearchMatch[];
}

export declare function searchByFingerprint(
  fp: string,
  options?: {
    repo?: string;
    runner?: (args: string[]) => Promise<string>;
    allowed?: Set<string>;
    aliases?: Record<string, string[]>;
  },
): Promise<SearchResult>;

export interface JournalBody {
  fingerprint: string;
  result: string;
  issueNumbers?: number[];
}

export interface JournalEntry extends JournalBody {
  seq: number;
  prevHash: string;
  mac: string;
}

export declare function journalEntry(
  seq: number,
  prevHash: string,
  key: string,
  body: JournalBody,
): JournalEntry;

export declare function appendJournalEntrySync(
  path: string,
  key: string,
  body: JournalBody,
): JournalEntry;

export declare function verifyJournalChain(
  entries: JournalEntry[],
  key: string,
): { ok: boolean; error?: string };

export declare const FINGERPRINT_RE: RegExp;
export declare function assertFingerprint(
  fp: unknown,
  allowed?: Set<string>,
): string;
