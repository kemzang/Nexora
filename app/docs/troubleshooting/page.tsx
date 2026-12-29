import type { Metadata } from 'next'
import Link from 'next/link'
import { C, DocArticle, H2, P, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Troubleshooting | Nexora Docs',
  description: 'What the Nexora error messages mean and what to do about each one.',
}

export default function TroubleshootingPage() {
  return (
    <DocArticle
      crumbs={['Troubleshooting']}
      title="Troubleshooting"
      lead="Every error Nexora shows in the chat says what happened. This page says what to do next."
    >
      <H2 id="messages">Messages in the chat</H2>
      <Table
        head={['Message', 'What to do']}
        rows={[
          [
            'You have used all your credits for this month.',
            <>Upgrade your plan from the card in the chat or in your <Link className="underline underline-offset-2" href="/dashboard?section=abonnement">dashboard</Link>, or wait for the next cycle. Your own models keep working, since they do not use the Nexora quota.</>,
          ],
          [
            'This model provider is unavailable right now.',
            'Nexora already tried other models of your plan. Pick another model in the selector, or retry later.',
          ],
          ['This model’s provider is temporarily overloaded.', 'Retry in a minute, or pick another model.'],
          ['Too many requests.', 'Wait a few seconds: the limit is per minute.'],
          ['Session expired or access denied.', 'Sign in again from the account menu of the Nexora panel.'],
          ['This conversation is too long to send.', 'Start a new session, or type /compact to summarize this one. The old session stays in your history.'],
          ['This message is too large to send.', <>A message is limited to 100,000 characters. Attach the file with <C>@file</C>, or paste an excerpt.</>],
          ['The agent paused after N steps.', 'A safeguard against loops on very long tasks. Send "continue" to resume where it stopped.'],
          ['Could not reach the Nexora server.', 'Check your connection, proxy or VPN, then retry.'],
        ]}
      />

      <H2 id="stopped">The agent stopped without a summary</H2>
      <P>
        A banner says whether the turn was stopped (Continue resumes it) or finished without a closing message. If it
        happens repeatedly, download a report from Settings › Diagnostics and send it to{' '}
        <Link className="underline underline-offset-2" href="/support">support</Link>; keys are hidden in it.
      </P>

      <H2 id="autocomplete">Autocomplete does not suggest anything</H2>
      <Ul
        items={[
          'Check that a model is selected for Autocomplete in Settings › Models.',
          'Autocomplete pauses when your monthly quota is used up, and resumes when it renews or you change plan.',
          'Some file types can be excluded in Settings › Settings › Disable autocomplete in files.',
        ]}
      />

      <H2 id="mcp">An MCP server does not appear</H2>
      <Ul
        items={[
          'Use Plan or Agent mode: MCP servers are off in Chat.',
          'Replace the placeholder <your-mcp-server> and save the file. Nothing starts before that.',
          'Check that the command works in your terminal. Servers started with npx need Node.js.',
          'Give each server a different name.',
        ]}
      />

      <H2 id="mcp-account">An MCP server asks for an account or refuses the key</H2>
      <Ul
        items={[
          '“Needs you to sign in”: click Sign in next to the server in Settings › Tools › MCP servers. If the page was closed or expired, click again.',
          '“Needs an access token”: the service, such as GitHub, has no sign-in page for apps. Create a token on its site and add it as described in Tools and MCP.',
          '“Refused the key or token”: the token has expired, was revoked or lacks the right access. Create a new one.',
          '“Has unresolved secrets”: the name used in the server file is missing from the .env file in the .nexora folder of your home folder. Check the spelling, then reload the server.',
        ]}
      />

      <H2 id="hooks">A hook does not run</H2>
      <Ul
        items={[
          'Open Settings › Tools › Hooks: it shows the active hooks, those waiting for your approval and the files that are not valid JSON.',
          'Check the spelling of the event, including the capital letters: PreToolUse, not preToolUse.',
        ]}
      />

      <H2 id="logs">Logs</H2>
      <P>
        In VS Code, open View › Output and choose Nexora in the list: each request is logged there with its timing.
        Attach the relevant lines when you contact support, after checking them for anything private.
      </P>
    </DocArticle>
  )
}
