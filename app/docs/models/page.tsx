import type { Metadata } from 'next'
import { Callout } from '@/components/docs/callout'
import { MODELS, getModelsForPlan, type PlanId } from '@/lib/models'
import { C, DocArticle, H2, H3, P, Table, Ul } from '@/components/docs/doc-ui'

export const metadata: Metadata = {
  title: 'Models | Nexora Docs',
  description: 'Model roles in Nexora, the models included in each plan, and how to add your own models with your own API keys.',
}

/*
 * Cible des liens « Learn more » et « Setup » de la page Models de
 * l'extension. Les ancres (chat, autocomplete, edit, apply, embed, rerank,
 * your-own-models, azure-openai, moonshot) sont appelees par l'extension :
 * ne pas les renommer sans changer le lien de l'autre cote.
 */
/** Lu dans le catalogue : ecrite a la main, cette liste etait devenue fausse. */
function noms(plan: PlanId, dejaDans?: PlanId): string {
  const deja = new Set(dejaDans ? getModelsForPlan(dejaDans) : [])
  return getModelsForPlan(plan).filter((id) => !deja.has(id)).map((id) => MODELS[id].name).join(', ')
}

export default function ModelsPage() {
  return (
    <DocArticle
      crumbs={['Models']}
      title="Models"
      lead="Nexora uses a different model for each job: chatting, completing code as you type, editing a selection. Each job is a role, and you choose the model for each role in Settings › Models."
      next={{ href: '/docs/context', label: 'Context: @ and /' }}
    >
      <H2 id="roles">Model roles</H2>
      <P>
        Every request Nexora makes goes to the model selected for its role. Changing the Chat model does not change
        the Autocomplete model, and so on.
      </P>
      <Table
        head={['Role', 'Used for']}
        rows={[
          ['Chat', 'Conversations in Chat, Plan and Agent mode.'],
          ['Autocomplete', 'Inline suggestions while you type. Needs a fast model that supports fill-in-the-middle.'],
          ['Edit', 'Rewriting a selection with Ctrl+I / Cmd+I.'],
          ['Apply', 'Merging a code block from the chat into your file.'],
          ['Embed', 'Indexing your codebase and documentation sites, for @codebase and @docs.'],
          ['Rerank', 'Sorting search results by relevance before they reach the chat model.'],
        ]}
      />

      <H3 id="chat">Chat</H3>
      <P>
        Pick it from the model selector under the input box, or in Settings › Models. The model you pick is always the
        one used, as long as your plan includes it. If its provider is down or out of capacity, Nexora retries with
        another model of your plan, so the answer still arrives.
      </P>
      <Table
        head={['Plan', 'Chat models']}
        rows={[
          ['Free', noms('free')],
          ['Starter', `+ ${noms('starter', 'free')}`],
          ['Pro, Business, Enterprise', `+ ${noms('pro', 'starter')}`],
        ]}
      />

      <H3 id="autocomplete">Autocomplete</H3>
      <P>
        The default is DeepSeek Flash with native fill-in-the-middle, included in every plan. Autocomplete requests are
        not counted against your monthly tokens. When your monthly quota is used up, autocomplete pauses and resumes on
        its own when the quota renews or your plan changes.
      </P>

      <H3 id="edit">Edit</H3>
      <P>
        Used by inline edit (<C>Ctrl+I</C> / <C>Cmd+I</C>). A smaller, faster model is usually enough; Claude Haiku 5.5
        is the default.
      </P>

      <H3 id="apply">Apply</H3>
      <P>
        When the chat answers with a code block, Apply merges it into your file. If the block is already complete, it is
        written directly; if it is abbreviated (with <C>{'// ... existing code ...'}</C> markers), the Apply model
        rebuilds the full file first.
      </P>

      <H3 id="embed">Embed</H3>
      <P>
        Turns your code and documentation into vectors so that <C>@codebase</C> and <C>@docs</C> can find the relevant
        passages. Nexora Embeddings is configured by default and included in every plan. Indexing runs on your machine;
        only the text being embedded is sent to the model.
      </P>

      <H3 id="rerank">Rerank</H3>
      <P>
        Re-sorts the passages found by search so the chat model sees the most relevant first. Nexora Reranker is
        configured by default; you do not need to change it.
      </P>

      <H2 id="your-own-models">Your own models</H2>
      <P>
        You can add models from other providers with your own API keys, in Settings › Models › Your models › Add model.
        They appear in every model selector next to the Nexora models.
      </P>
      <Ul
        items={[
          <>
            <strong className="text-foreground/90">Supported providers:</strong> OpenAI, Anthropic, Google Gemini,
            DeepSeek, Mistral, xAI, OpenRouter, Groq, Together, Fireworks, Moonshot, Z.ai, Azure OpenAI, AWS Bedrock,
            Ollama, LM Studio, and Custom for any OpenAI-compatible service.
          </>,
          <>
            <strong className="text-foreground/90">Each form asks only what that provider needs:</strong> an API key for
            most, an endpoint and deployment for Azure, a region for Bedrock, a local address for Ollama and LM Studio.
          </>,
          <>
            <strong className="text-foreground/90">Test connection</strong> sends a real one-line request and explains
            the failure in plain words: key refused, model not found, server unreachable.
          </>,
          <>
            <strong className="text-foreground/90">Roles:</strong> choose whether the model can be used for Chat, Edit,
            Apply and Autocomplete.
          </>,
        ]}
      />
      <Callout type="info">
        Your keys stay on your machine, in <C>~/.nexora/user-models.json</C>, readable only by your user account. They
        are never sent to Nexora, and requests to your own models go straight to the provider: they do not use your
        Nexora quota.
      </Callout>

      <H3 id="azure-openai">Azure OpenAI</H3>
      <Ul
        items={[
          <>
            <strong className="text-foreground/90">Endpoint:</strong> the resource URL from the Azure portal, for example{' '}
            <C>https://my-resource.openai.azure.com</C>.
          </>,
          <>
            <strong className="text-foreground/90">Deployment name:</strong> the name you gave the deployment, not the
            model name.
          </>,
          <>
            <strong className="text-foreground/90">API version:</strong> the version shown in the deployment&apos;s
            sample code, for example <C>2024-10-21</C>.
          </>,
          <>
            <strong className="text-foreground/90">API key:</strong> Keys and Endpoint in the resource&apos;s menu.
          </>,
        ]}
      />

      <H3 id="moonshot">Moonshot</H3>
      <P>
        Create a key in the Moonshot platform console, then choose Moonshot in the provider list and paste it. The
        model field suggests the current Kimi models.
      </P>

      <H3 id="local-models">Local models (Ollama, LM Studio)</H3>
      <P>
        Start the local server first (<C>ollama serve</C>, or Start Server in LM Studio), then add the model with its
        local address. No key is needed and nothing leaves your machine.
      </P>
    </DocArticle>
  )
}
