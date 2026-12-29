import type { Metadata } from 'next'
import Link from 'next/link'
import { Callout } from '@/components/docs/callout'
import { C, DocArticle, H2, P, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Settings | Nexora Docs',
  description: 'Every page of the Nexora settings: rules, memories, skills, workflows, diagnostics, preview, deploy, features and the config file.',
}

/*
 * Ancre appelee par l'extension : config-file. Ne pas la renommer.
 */
export default function SettingsPage() {
  return (
    <DocArticle
      crumbs={['Settings']}
      title="Settings"
      lead="Open the settings with the gear at the top of the Nexora panel. This page explains what each section does and where it keeps its data."
      next={{ href: '/docs/troubleshooting', label: 'Troubleshooting' }}
    >
      <H2 id="overview">The sections</H2>
      <Table
        head={['Section', 'What it is for']}
        rows={[
          ['Models', <>The model for each role, and your own models. See <Link className="underline underline-offset-2" href="/docs/models">Models</Link>.</>],
          ['Configs', 'Switch between configurations when you have more than one.'],
          ['Rules', 'Instructions the model follows in every conversation (below).'],
          ['Tools', <>Tool policies, MCP servers and hooks. See <Link className="underline underline-offset-2" href="/docs/tools">Tools and MCP</Link> and <Link className="underline underline-offset-2" href="/docs/hooks">Hooks</Link>.</>],
          ['Indexing', <>Progress of codebase indexing. See <Link className="underline underline-offset-2" href="/docs/context#codebase-indexing">Codebase indexing</Link>.</>],
          ['Memories', 'Facts Nexora should always keep in mind for this project (below).'],
          ['Docs', <>Documentation sites indexed for <C>@docs</C>. See <Link className="underline underline-offset-2" href="/docs/context#docs-sites">Documentation sites</Link>.</>],
          ['Skills', <>Step-by-step know-how the agent loads when relevant. See <Link className="underline underline-offset-2" href="/docs/guides/skills">Skills</Link>.</>],
          ['Workflows', 'Named sequences of commands you run in one click (below).'],
          ['Diagnostics', 'Reports to send to support, and a type check (below).'],
          ['Preview, Deploy', 'Start, open and deploy the project from the panel (below).'],
          ['Usage', 'Tokens used this month and your plan.'],
          ['Features', 'Turn the VS Code integrations on or off.'],
          ['Settings', 'Display, telemetry and autocomplete preferences.'],
        ]}
      />

      <H2 id="rules">Rules</H2>
      <P>
        A rule is a Markdown file of instructions: coding conventions, the stack, what to avoid. Rules in{' '}
        <C>.nexora/rules/</C> apply to the project, rules in <C>~/.nexora/rules/</C> to every project. A rule can apply
        always, only to some files (with a <C>globs</C> pattern), or only when the agent asks for it.
      </P>

      <H2 id="memories">Memories</H2>
      <P>
        Short facts to remember (&quot;we use pnpm&quot;, &quot;dates are stored in UTC&quot;). Nexora writes them to a
        rule file in <C>.nexora/rules/</C>, so the model reads them in every conversation of this project. Deleting the
        last memory deletes the file.
      </P>

      <H2 id="workflows">Workflows</H2>
      <P>
        A workflow is a named list of commands, for example install, test, build. Run starts them in a terminal named
        Nexora workflow, one after the other, and stops at the first failure. Workflows are saved in{' '}
        <C>.nexora/workflows.json</C>, so you can commit them and share them with your team.
      </P>

      <H2 id="diagnostics">Diagnostics</H2>
      <Ul
        items={[
          <><strong className="text-foreground/90">Download Full Diagnostics</strong> builds a report of your configuration, session and environment to send to support.</>,
          <><strong className="text-foreground/90">View Current Config</strong> and <strong className="text-foreground/90">View Session Data</strong> open the same information as JSON.</>,
          <><strong className="text-foreground/90">Check Type Errors</strong> runs <C>tsc --noEmit</C> at the root of a TypeScript project. For other languages, use the Problems panel of your editor.</>,
        ]}
      />
      <Callout type="info">
        These files open in your own editor and are not sent anywhere. API keys and tokens are replaced by{' '}
        <C>[hidden …abcd]</C>, so you can share a report without exposing your account.
      </Callout>

      <H2 id="preview-deploy">Preview and Deploy</H2>
      <P>
        Both read your project. Preview finds the dev script in <C>package.json</C> (or Django, Rails) and the port of
        your framework; Start dev server runs it in a terminal and Open in browser opens the page. Deploy lists the
        deploy targets it finds: <C>deploy</C> scripts in <C>package.json</C>, <C>vercel.json</C>,{' '}
        <C>netlify.toml</C>, <C>firebase.json</C>, <C>fly.toml</C> or a Cloudflare <C>wrangler</C> config. If there is
        none, enter your own command.
      </P>
      <P>
        Commands run in a terminal you can see, where you read the real result. A deploy asks for a second click before
        it starts. Your choices are remembered for each folder.
      </P>

      <H2 id="features">Features</H2>
      <Table
        head={['Feature', 'Effect']}
        rows={[
          ['AI help on errors', 'Adds Explain with Nexora when you hover an error or warning.'],
          ['Terminal error detection', 'Offers a button to debug with Nexora when a command fails in the terminal.'],
        ]}
      />
      <P>Reload VS Code after changing them (Developer: Reload Window). They are not available in JetBrains yet.</P>

      <H2 id="telemetry">Telemetry and error reports</H2>
      <P>
        Nexora sends anonymous usage statistics and error reports, which help us find what breaks. We do not attach
        your code or your conversations. Both are on by default, and one setting turns both off:
      </P>
      <Ul
        items={[
          'In the editor: Settings › Settings › Allow Anonymous Telemetry. Nexora in VS Code also follows the telemetry setting of VS Code itself.',
          <>In the CLI: the same setting applies, or set <C>NEXORA_TELEMETRY_ENABLED=0</C> in your environment.</>,
        ]}
      />
      <P>
        The <Link className="underline underline-offset-2" href="/privacy">privacy policy</Link> lists what is sent and
        to whom.
      </P>

      <H2 id="config-file">The config file</H2>
      <P>
        Everything the settings pages change is stored in <C>~/.nexora/config.yaml</C>, which you can also edit by hand.
        Project-level blocks (rules, prompts, MCP servers) live in the <C>.nexora/</C> folder of your project.
      </P>
      <Ul
        items={[
          <>Your own models and their keys are kept apart, in <C>~/.nexora/user-models.json</C>.</>,
          <>An older <C>config.json</C> is converted to <C>config.yaml</C> automatically; delete or rename <C>config.yaml</C> to go back.</>,
          <>The Nexora models are added automatically when you are signed in; you do not need to list them.</>,
        ]}
      />
    </DocArticle>
  )
}
