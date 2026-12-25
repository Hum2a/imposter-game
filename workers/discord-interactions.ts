/**
 * Slash-command payload for the Activity launcher.
 * Discord delivers this to POST /api/interactions after a signature check.
 */

export const IMPOSTER_COMMAND_NAME = 'imposter'

export type InteractionResponse = {
  type: number
  data?: Record<string, unknown>
}

type InteractionBody = {
  type?: number
  data?: { name?: string }
}

/** Discord opens the Activity for whoever ran the command, joining a game already on in that channel. */
const LAUNCH_ACTIVITY = 12

/** Build the JSON Discord expects. Unknown commands get a small ephemeral hint. */
export function interactionResponse(body: InteractionBody): InteractionResponse | null {
  if (body.type === 1) return { type: 1 }
  if (body.type !== 2) return null
  const name = body.data?.name
  if (name !== IMPOSTER_COMMAND_NAME) {
    return {
      type: 4,
      data: {
        flags: 64,
        content: 'That command is not part of Imposter.',
      },
    }
  }
  return { type: LAUNCH_ACTIVITY }
}
