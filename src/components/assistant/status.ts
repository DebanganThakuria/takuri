import type { Connection } from '../../lib/assistant/connection'

/** The connection in a word or two, and what the writer can do about it. */
export function describeConnection({ status, paired, outdated }: Connection): { label: string; advice: string } {
  switch (status) {
    case 'off':
      return paired
        ? { label: 'Disconnected', advice: 'Press Connect when you want the assistant again.' }
        : { label: 'Not set up', advice: 'Set up your AI app, then pair it with Takuri.' }
    case 'connecting':
      return {
        label: 'Waiting for the assistant',
        advice: 'Start your AI app. Takuri connects on its own, usually within half a minute.',
      }
    case 'connected':
      return { label: 'Connected', advice: 'Ask your AI app about your story.' }
    case 'working':
      return { label: 'Working', advice: 'The assistant is reading or changing your story.' }
    case 'replaced':
      return { label: 'In use in another tab', advice: 'Press Use this tab to bring the assistant here.' }
    case 'wrong-code':
      return {
        label: 'Wrong pairing code',
        advice: 'Run takuri-mcp pair and enter the code again in Settings > Assistant.',
      }
    case 'version-mismatch':
      return outdated === 'takuri'
        ? { label: 'Takuri is out of date', advice: 'Update Takuri, or reload this tab if you already have.' }
        : { label: 'takuri-mcp is out of date', advice: 'Update takuri-mcp, then restart your AI app.' }
  }
}
