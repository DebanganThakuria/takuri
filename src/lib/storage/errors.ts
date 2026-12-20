// Why a save failed, in words for the writer, and what fixes it.

/** The fix offered next to a failed save. */
type SaveFix = 'reconnect' | 'retry'

/** A failed save: the reason to show and the fix to offer. */
export interface SaveProblem {
  reason: string
  fix: SaveFix
}

/** An error raised by Takuri's own storage code, with the fix to offer. */
export class StorageError extends Error {
  readonly fix: SaveFix
  constructor(message: string, fix: SaveFix) {
    super(message)
    this.name = 'StorageError'
    this.fix = fix
  }
}

/** Explains a failed save. Permission problems need a reconnect; anything else is retried. */
export function describeSaveError(err: unknown): SaveProblem {
  if (err instanceof StorageError) return { reason: err.message, fix: err.fix }
  const name = (err as Error)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return { reason: 'Takuri no longer has permission to use your folder.', fix: 'reconnect' }
  if (name === 'NotFoundError') return { reason: 'The story folder was moved or deleted.', fix: 'retry' }
  if (name === 'QuotaExceededError') return { reason: 'The disk is full.', fix: 'retry' }
  if (name === 'NoModificationAllowedError') return { reason: 'Another program is holding a file open.', fix: 'retry' }
  return { reason: `Could not write to your folder (${(err as Error)?.message ?? 'unknown error'}).`, fix: 'retry' }
}
