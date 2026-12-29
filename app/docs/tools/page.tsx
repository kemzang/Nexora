import type { Metadata } from 'next'
import { Callout } from '@/components/docs/callout'
import { C, DocArticle, H2, P, Pre, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Tools and MCP | Nexora Docs',
  description: 'The built-in tools of the Nexora agent, how to control each one, and how to add MCP servers.',
}

export default function ToolsPage() {
  return (
    <DocArticle
      crumbs={['Tools']}
      title="Tools and MCP"
      lead="In Plan and Agent mode, the model works with tools: it reads files, searches, edits and runs commands. Settings › Tools lets you decide, tool by tool, what it may do on its own."
      next={{ href: '/docs/hooks', label: 'Hooks and sub-agents' }}
    >
      <H2 id="modes">Which mode uses which tools</H2>
      <Table
        head={['Mode', 'Tools']}
        rows={[
          ['Chat', 'None. The model answers from the conversation only.'],
          ['Plan', 'Read-only tools (read, search, list), plus submitting a plan for your approval. It cannot change anything.'],
          ['Agent', 'All tools, according to the policies below.'],
        ]}
      />

      <H2 id="policies">Tool policies</H2>
      <P>Each built-in tool has a policy, set from the menu next to its name:</P>
      <Table
        head={['Policy', 'Effect']}
        rows={[
          ['Automatic', 'The agent uses the tool without asking.'],
          ['Ask First', 'You see what the agent wants to do and accept or refuse it.'],
          ['Excluded', 'The tool is never offered to the model.'],
        ]}
      />
      <Callout type="info">
        Whatever the policy, commands Nexora considers dangerous (deleting outside the project, force pushes, piping a
        download into a shell, and so on) always ask for confirmation, and the most destructive ones are blocked
        outright.
      </Callout>

      <H2 id="built-in">Built-in tools</H2>
      <Table
        head={['Tool', 'Does']}
        rows={[
          [<C key="1">read_file</C>, 'Reads a file, or a range of lines.'],
          [<C key="2">read_currently_open_file</C>, 'Reads the file open in your editor.'],
          [<C key="3">ls</C>, 'Lists a folder.'],
          [<C key="4">file_glob_search</C>, 'Finds files by name pattern.'],
          [<C key="5">grep_search</C>, 'Searches text in the project.'],
          [<C key="6">codebase</C>, 'Semantic search in the indexed project.'],
          [<C key="7">view_diff</C>, 'Shows the current uncommitted changes.'],
          [<C key="8">create_new_file</C>, 'Creates a file.'],
          [<C key="9">edit_existing_file</C>, 'Edits a file; the change appears in the chat with a diff and Undo.'],
          [<C key="10">single_find_and_replace</C>, 'Replaces one exact passage in a file.'],
          [<C key="11">multi_edit</C>, 'Several replacements in one file at once.'],
          [<C key="12">move_file</C>, 'Moves or renames a file, updating imports where the editor can.'],
          [<C key="13">delete_file</C>, 'Deletes a file or folder.'],
          [<C key="14">run_terminal_command</C>, 'Runs a command in your project and reads its output.'],
          [<C key="15">search_web</C>, 'Searches the web.'],
          [<C key="16">fetch_url_content</C>, 'Reads a web page.'],
          [<C key="17">write_checklist</C>, 'Keeps the task list shown above the input, ticking steps as they are done.'],
          [<C key="18">ask_followup_question</C>, 'Asks you a question when the request is ambiguous.'],
          [<C key="19">read_skill</C>, 'Loads one of your skills.'],
          [<C key="20">request_rule</C>, 'Loads one of your rules when it applies.'],
          [<C key="21">create_rule_block</C>, 'Saves a rule you asked it to remember.'],
          [<C key="23">run_subagent</C>, 'Hands a search to a read-only sub-agent that reports back.'],
          [<C key="22">submit_plan</C>, 'Plan mode only: submits the plan for your approval.'],
        ]}
      />

      <H2 id="plan-to-agent">From plan to execution</H2>
      <P>
        In Plan mode the agent studies the code and submits a numbered plan. Approve it with Approve &amp; build, or
        simply reply &quot;go&quot;, &quot;yes&quot; or &quot;ok&quot;: Nexora switches to Agent mode and starts. The
        steps appear as a task list above the input; each one is ticked when done, and the agent moves to the next. To
        change the plan instead, reply with what you want changed.
      </P>

      <H2 id="mcp">MCP servers</H2>
      <P>
        MCP servers give the agent extra tools: a database, an issue tracker, a browser. In Settings ›
        Tools › MCP servers, click Add: Nexora creates a file in <C>.nexora/mcpServers/</C> in your project. To try it
        with the official demo server, which needs no key, replace the content with:
      </P>
      <Pre
        code={`name: Demo
version: 0.0.1
schema: v1
mcpServers:
  - name: Demo
    command: npx
    args: ["-y", "@modelcontextprotocol/server-everything"]`}
      />
      <P>
        Save, then ask in Agent mode: &quot;use the get-sum tool to add 1234 and 5678&quot;. The answer is 6912.
      </P>
      <Callout type="tip">
        You can also paste the JSON written for Claude or Cursor, the one that starts with <C>mcpServers</C>, in place of
        the whole file. Keep the quotes around a package name that starts with <C>@</C>.
      </Callout>
      <Ul
        items={[
          'Once the file is saved, the server starts and its tools appear in Settings › Tools, each with its own policy.',
          'Give each server its own name: when two have the same one, only the first is used.',
          'A file with a mistake shows an error that says what is missing.',
          'MCP tools are only available in Plan and Agent mode, like built-in tools.',
        ]}
      />

      <H2 id="mcp-remote">Remote servers and accounts</H2>
      <P>
        Many services host their own MCP server. Give its address instead of a command. This one, DeepWiki, answers
        questions about public GitHub repositories and needs no account:
      </P>
      <Pre
        code={`name: DeepWiki
version: 0.0.1
schema: v1
mcpServers:
  - name: DeepWiki
    type: http
    url: https://mcp.deepwiki.com/mcp`}
      />
      <P>Use the same file for these services, with their own name and address:</P>
      <Table
        head={['Service', 'Access', 'Address']}
        rows={[
          ['Context7', 'No account', <C key="1">https://mcp.context7.com/mcp</C>],
          ['Microsoft Learn', 'No account', <C key="2">https://learn.microsoft.com/api/mcp</C>],
          ['GitLab', 'Sign in', <C key="3">https://gitlab.com/api/v4/mcp</C>],
          ['Notion', 'Sign in', <C key="4">https://mcp.notion.com/mcp</C>],
          ['Linear', 'Sign in', <C key="5">https://mcp.linear.app/mcp</C>],
          ['Sentry', 'Sign in', <C key="6">https://mcp.sentry.dev/mcp</C>],
          ['GitHub', 'Access token', <C key="7">https://api.githubcopilot.com/mcp/</C>],
        ]}
      />
      <P>
        When a service needs your account, a Sign in button appears next to its name in Settings › Tools › MCP servers.
        Click it, approve access in your browser, then go back to your editor: the tools are there. If you closed the
        page, click Open sign-in page again. To disconnect the account, open the menu next to the server and choose
        Logout.
      </P>
      <Callout type="info">
        If there is no Sign in button, update Nexora. Some services also limit MCP to certain plans, or ask an
        administrator to turn it on first.
      </Callout>

      <H2 id="mcp-token">GitHub and other access tokens</H2>
      <P>
        GitHub works with an access token instead of a sign-in page.{' '}
        <a
          className="underline underline-offset-2"
          href="https://github.com/settings/personal-access-tokens"
          target="_blank"
          rel="noreferrer"
        >
          Create one on GitHub
        </a>{' '}
        and give it only the access you need. Save it outside your project, in the file <C>.nexora/.env</C> of your home
        folder:
      </P>
      <Pre code={`GITHUB_TOKEN=your-token`} />
      <P>Then use its name in the server file:</P>
      <Pre
        code={`name: GitHub
version: 0.0.1
schema: v1
mcpServers:
  - name: GitHub
    type: http
    url: https://api.githubcopilot.com/mcp/
    apiKey: \${{ secrets.GITHUB_TOKEN }}`}
      />
      <Callout type="warning">
        Do not write the token itself in <C>.nexora/mcpServers/</C>. That folder is part of your project, so the token
        could end up in your repository.
      </Callout>
    </DocArticle>
  )
}
