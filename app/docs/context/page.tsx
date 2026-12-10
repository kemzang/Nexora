import type { Metadata } from 'next'
import { Callout } from '@/components/docs/callout'
import { C, DocArticle, H2, H3, P, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Context: @ and / | Nexora Docs',
  description: 'Give Nexora the right context with @ mentions, run commands with /, index your codebase and documentation sites.',
}

/*
 * Ancres appelees par l'extension : mentions, slash-commands,
 * codebase-indexing, docs-sites. Ne pas les renommer.
 */
export default function ContextPage() {
  return (
    <DocArticle
      crumbs={['Context']}
      title="Context: @ and /"
      lead="The model only knows what is in the conversation. Type @ to add files, folders, search results or documentation to your message, and / to run a ready-made command."
      next={{ href: '/docs/tools', label: 'Tools and MCP' }}
    >
      <H2 id="mentions">@ mentions</H2>
      <P>
        Type <C>@</C> in the input box, pick a source, then the item. The content is attached to your message and shown
        above it; click it to see exactly what the model receives.
      </P>
      <Table
        head={['Mention', 'Adds']}
        rows={[
          [<C key="f">@file</C>, 'A file of your project.'],
          [<C key="fo">@folder</C>, 'The most relevant passages of a folder.'],
          [<C key="c">@codebase</C>, 'The passages of your whole project that best match your question (needs indexing, below).'],
          [<C key="o">@open</C>, 'The files open in your editor.'],
          [<C key="t">@tree</C>, 'The structure of your project, file names only.'],
          [<C key="s">@search</C>, 'The results of a text search in your project.'],
          [<C key="w">@web</C>, 'Results of a web search on your question.'],
          [<C key="u">@url</C>, 'The text content of a web page.'],
          [<C key="d">@docs</C>, 'Passages of a documentation site you have indexed (below).'],
        ]}
      />
      <Callout type="tip">
        Selected code is added automatically when you open the chat or press Ctrl+L / Cmd+L with a selection.
      </Callout>

      <H3 id="long-paste">Long pastes</H3>
      <P>
        Pasting more than about 2,500 characters (or 40 lines) turns the text into a card above the input box, so the box
        stays readable. The whole text is still sent to the model. A single message is limited to 100,000 characters:
        for anything larger, attach the file with <C>@file</C> instead.
      </P>

      <H2 id="slash-commands">/ commands</H2>
      <P>
        Type <C>/</C> at the start of a message. Commands give the agent a precise instruction; it then uses its tools to
        read, search and run what it needs.
      </P>
      <Table
        head={['Command', 'Does']}
        rows={[
          [<C key="r">/review</C>, 'Reviews the current changes and reports real defects.'],
          [<C key="co">/commit</C>, 'Writes a commit message for the current changes.'],
          [<C key="te">/test</C>, 'Writes tests for the selection or file, then runs them.'],
          [<C key="fi">/fix</C>, 'Fixes the errors and warnings reported in the file.'],
          [<C key="ex">/explain</C>, 'Explains the selected code.'],
          [<C key="do">/docs</C>, 'Documents the selected code.'],
          [<C key="op">/optimize</C>, 'Finds and fixes what is slow.'],
          [<C key="cl">/clear</C>, 'Starts a new session.'],
          [<C key="cp">/compact</C>, 'Summarizes the conversation to free context.'],
          [<C key="us">/usage</C>, 'Shows your usage and remaining tokens.'],
          [<C key="rv">/revert</C>, 'Reverts the files changed by the agent.'],
        ]}
      />
      <H3 id="custom-commands">Your own commands</H3>
      <P>
        A prompt file becomes a command. Create <C>.nexora/prompts/my-command.prompt</C> in your project (or in{' '}
        <C>~/.nexora/prompts</C> for every project); its file name is the command name and its content is the
        instruction. Skills and MCP prompts also appear in the <C>/</C> menu.
      </P>

      <H2 id="codebase-indexing">Codebase indexing</H2>
      <P>
        For <C>@codebase</C> and the agent&apos;s codebase search, Nexora indexes your project: it splits files into
        passages and turns them into vectors with the Embed model. Indexing starts on its own when you open a folder and
        updates as files change. Follow it in Settings › Indexing.
      </P>
      <Ul
        items={[
          <>The index is stored on your machine, in <C>~/.nexora/index</C>.</>,
          <>Files ignored by <C>.gitignore</C> and <C>.continueignore</C> (same syntax) are not indexed.</>,
          <>
            If Settings › Indexing says an Embeddings model is missing, check that a model has the Embed role in
            Settings › Models › Additional model roles.
          </>,
        ]}
      />

      <H2 id="docs-sites">Documentation sites (@docs)</H2>
      <P>
        Settings › Docs lets you add the documentation of a framework, a library or your own API. Nexora reads the site
        from the start URL, indexes its pages on your machine, then <C>@docs</C> in the chat answers from it — useful for
        recent libraries the model was not trained on.
      </P>
      <Ul
        items={[
          'Give it a title (shown in the @docs menu) and the start URL of the docs, for example https://nextjs.org/docs.',
          'Indexing takes from a few seconds to a few minutes depending on the size of the site. Progress is shown in the list.',
          'Then type @docs, choose the site, and ask your question.',
        ]}
      />
    </DocArticle>
  )
}
