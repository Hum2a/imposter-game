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

export function activityLaunchUrl(applicationId: string): string {
  return `https://discord.com/activities/${applicationId}`
}

/** Build the JSON Discord expects. Unknown commands get a small ephemeral hint. */
export function interactionResponse(
  body: InteractionBody,
  applicationId: string
): InteractionResponse | null {
  if (body.type === 1) return { type: 1 }
  if (body.type !== 2) return null
  const name = body.data?.name
  const launch = activityLaunchUrl(applicationId)
  if (name !== IMPOSTER_COMMAND_NAME) {
    return {
      type: 4,
      data: {
        flags: 64,
        content: 'That command is not part of Imposter.',
      },
    }
  }
  return {
    type: 4,
    data: {
      content:
        'Imposter plays inside a voice channel. Join voice, then open the Activity from the rocket menu — or use the button.',
      components: [
        {
          type: 1,
          components: [
            {
              type: 2,
              style: 5,
              label: 'Open Imposter',
              url: launch,
            },
          ],
        },
      ],
    },
  }
}
