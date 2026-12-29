import type { Metadata } from 'next'
import { Callout } from '@/components/docs/callout'
import { C, DocArticle, H2, P, Pre, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Hooks and sub-agents | Nexora Docs',
  description:
    'Run your own commands at set moments of the agent’s work, and let the agent hand research to parallel sub-agents.',
}

export default function HooksPage() {
  return (
    <DocArticle
      crumbs={['Hooks and sub-agents']}
      title="Hooks and sub-agents"
      lead="A hook is a command of yours that Nexora runs at a set moment: before a tool, after an edit, when the agent is about to finish. The model can forget an instruction; a hook runs every time."
      next={{ href: '/docs/settings', label: 'Settings' }}
    >
      <Callout type="info">
        Hooks and sub-agents work the same way in VS Code, JetBrains and the CLI. If you do not see a Hooks section in
        Settings › Tools, update Nexora.
      </Callout>

      <H2 id="examples">What hooks are for</H2>
      <Ul
        items={[
          <><strong className="text-foreground/90">Protect</strong>: refuse to read <C>.env</C>, or refuse a force push.</>,
          <><strong className="text-foreground/90">Format</strong>: run your formatter after each edit.</>,
          <><strong className="text-foreground/90">Check</strong>: send the agent back to work if the tests fail when it wants to finish.</>,
          <><strong className="text-foreground/90">Notify</strong>: get a desktop notification when the agent waits for your approval.</>,
          <><strong className="text-foreground/90">Inform</strong>: give the agent the current branch or ticket when a session starts.</>,
        ]}
      />

      <H2 id="first-hook">Your first hook</H2>
      <P>
        There are no hooks by default. In Settings › Tools › Hooks, click Open file: Nexora opens{' '}
        <C>~/.nexora/settings.json</C>. This example formats the project after each edit:
      </P>
      <Pre
        code={`{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|MultiEdit|Write",
        "hooks": [
          { "type": "command", "command": "npx prettier --write ." }
        ]
      }
    ]
  }
}`}
      />
      <P>
        Save the file and go back to the Hooks section: your hook is listed there. A file that is not valid JSON is
        reported on the same page, and a misspelled event is marked &quot;Never runs in Nexora&quot;.
      </P>

      <H2 id="files">Where hooks live</H2>
      <Table
        head={['File', 'Applies to']}
        rows={[
          [<C key="1">~/.nexora/settings.json</C>, 'All your projects.'],
          [<C key="2">.nexora/settings.json</C>, 'This project. You can commit it to share it with your team.'],
          [<C key="3">.nexora/settings.local.json</C>, 'This project, on this machine only.'],
        ]}
      />
      <Callout type="warning">
        Hooks that come with a project stay off until you allow them, because a cloned repository could otherwise run
        any command on your machine. Read them, then click Allow in Settings › Tools › Hooks, or run{' '}
        <C>nexora hooks approve</C> in the CLI. If the project changes its hooks, Nexora asks again.
      </Callout>

      <H2 id="how">How a hook answers</H2>
      <P>
        The command receives the event as JSON on its standard input, including the name of the tool and its arguments.
        Its exit code decides what happens next:
      </P>
      <Table
        head={['Exit code', 'Effect']}
        rows={[
          ['0', 'Nexora continues.'],
          ['2', 'Refusal. The text written to standard error is given to the model, so it knows why.'],
          ['Any other', 'The hook failed. Nexora continues.'],
        ]}
      />
      <P>
        A command has 60 seconds to answer. Add <C>&quot;timeout&quot;: 120</C> next to <C>command</C> to change it.
      </P>

      <H2 id="events">Events</H2>
      <Table
        head={['Event', 'When', 'A refusal (exit code 2)']}
        rows={[
          [<C key="1">SessionStart</C>, 'First request of a session.', 'Has no effect. The output is added to the context.'],
          [<C key="2">UserPromptSubmit</C>, 'You send a request.', 'Stops the request.'],
          [<C key="3">PreToolUse</C>, 'Before a tool.', 'Stops the tool.'],
          [<C key="4">PostToolUse</C>, 'After a tool.', 'Is passed on to the model.'],
          [<C key="5">PostToolUseFailure</C>, 'After a tool that failed.', 'Is passed on to the model.'],
          [<C key="6">Notification</C>, 'The agent waits for your approval.', 'Has no effect.'],
          [<C key="7">SubagentStart, SubagentStop</C>, 'Around a sub-agent.', 'Has no effect.'],
          [<C key="8">PreCompact</C>, 'Before the conversation is summarized.', 'Has no effect.'],
          [<C key="9">Stop</C>, 'The agent is about to finish.', 'Sends it back to work, three times at most.'],
          [<C key="10">SessionEnd</C>, 'Another session starts, or the program closes.', 'Has no effect.'],
        ]}
      />
      <P>In JetBrains, closing the IDE does not trigger SessionEnd.</P>

      <H2 id="matcher">Choosing the tools</H2>
      <P>
        <C>matcher</C> is a regular expression tested against the name of the tool. Leave it out to match every tool.
        Common names are <C>Read</C>, <C>Search</C>, <C>Edit</C>, <C>MultiEdit</C>, <C>Write</C> and <C>Bash</C>; the
        names listed in Tools and MCP work too.
      </P>
      <Callout type="tip">
        To protect a file, cover every way to read it: <C>Read|Search|Bash</C>. A hook on <C>Read</C> alone does not see
        a search or a terminal command.
      </Callout>

      <H2 id="disable">Turning hooks off</H2>
      <P>
        Add <C>&quot;disableAllHooks&quot;: true</C> at the top level of the file, next to <C>&quot;hooks&quot;</C>.
      </P>

      <H2 id="sub-agents">Sub-agents</H2>
      <P>
        For a broad question, the agent can hand the research to sub-agents. Each one searches and reads on its own,
        then returns a report. You have nothing to set up: ask for something wide, for example &quot;find how
        authentication works and how payments work&quot;.
      </P>
      <Ul
        items={[
          'Up to four work at the same time.',
          'They only read: they cannot edit files, run commands or leave your project.',
          'Stop ends them along with the agent.',
          'What they read counts towards your credits, like the rest of the agent’s work.',
        ]}
      />

      <H2 id="parallel">Work done in parallel</H2>
      <P>
        When the agent asks for several files or searches at once, Nexora runs them together. Edits and commands wait
        their turn, so that two changes never collide and tests always run on the finished files.
      </P>
    </DocArticle>
  )
}
