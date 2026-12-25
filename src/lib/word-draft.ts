/** What the host has typed for the next round, before it is sent. */
export type WordDraft = { crew: string; imposter: string; category: string; paste: string }

export const EMPTY_DRAFT: WordDraft = { crew: '', imposter: '', category: '', paste: '' }
