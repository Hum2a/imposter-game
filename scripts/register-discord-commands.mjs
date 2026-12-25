#!/usr/bin/env node
/**
 * Register the global or guild `/imposter` slash command.
 * Does not deploy anything. Reads env from the shell or a local `.env` if you export it first.
 *
 *   DISCORD_CLIENT_ID=... DISCORD_BOT_TOKEN=... node scripts/register-discord-commands.mjs
 *   DISCORD_GUILD_ID=...   # optional, shows up in that server immediately
 */
const applicationId = process.env.DISCORD_CLIENT_ID || process.env.VITE_DISCORD_CLIENT_ID
const token = process.env.DISCORD_BOT_TOKEN
const guildId = process.env.DISCORD_GUILD_ID?.trim()

if (!applicationId || !token) {
  console.error(
    'Set DISCORD_CLIENT_ID (or VITE_DISCORD_CLIENT_ID) and DISCORD_BOT_TOKEN. Never commit the bot token.'
  )
  process.exit(1)
}

const command = {
  name: 'imposter',
  description: 'Open Imposter and find out who is lying',
  description_localizations: {
    'es-ES': 'Abre Imposter y descubre quién miente',
    'es-419': 'Abre Imposter y descubre quién miente',
  },
  type: 1,
}

const path = guildId
  ? `/applications/${applicationId}/guilds/${guildId}/commands`
  : `/applications/${applicationId}/commands`

const res = await fetch(`https://discord.com/api/v10${path}`, {
  method: 'POST',
  headers: {
    Authorization: `Bot ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(command),
})

const text = await res.text()
if (!res.ok) {
  console.error(`Discord returned ${res.status}`)
  console.error(text)
  process.exit(1)
}

console.log(guildId ? `Registered /imposter in guild ${guildId}.` : 'Registered global /imposter.')
console.log(text)
