import type { Metadata } from 'next'
import Link from 'next/link'
import { Callout } from '@/components/docs/callout'

export const metadata: Metadata = {
  title: 'Autocomplete — Quick start | Nexora Docs',
  description: 'Set up Nexora autocomplete in your editor',
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 mb-8">
      <div className="w-8 h-8 rounded-xl bg-muted border border-border flex items-center justify-center shrink-0 mt-0.5">
        <span className="text-foreground/70 text-sm font-bold">{n}</span>
      </div>
      <div className="flex-1">
        <h3 className="font-semibold text-base mb-2">{title}</h3>
        <div className="text-muted-foreground text-sm leading-relaxed">{children}</div>
      </div>
    </div>
  )
}

export default function AutocompleteQuickStartPage() {
  return (
    <article className="">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-8">
        <Link href="/docs" className="hover:text-foreground transition-colors">Docs</Link>
        <span>/</span>
        <span>Autocomplete</span>
        <span>/</span>
        <span className="text-foreground">Quick start</span>
      </div>

      <h1 className="text-[2.5rem] font-bold tracking-tight mb-4 leading-[1.15]">Autocomplete — Quick start</h1>
      <p className="text-muted-foreground text-lg mb-10 leading-[1.7]">
        Nexora autocomplete uses DeepSeek Flash in FIM (Fill-In-the-Middle) mode to suggest contextual code in real time. It runs automatically as you type, on every plan.
      </p>

      <Callout type="info">
        On the Free plan, autocomplete works until your monthly credits are used up. From the <strong>Starter plan</strong> up, it is unlimited.
      </Callout>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">Turning it on</h2>

      <Step n={1} title="Sign in">
        <p>
          Autocomplete is on as soon as you are signed in. The Nexora item in the VS Code status bar shows a check mark when it is ready, and tells you when you need to sign in or have run out of credits.
        </p>
      </Step>

      <Step n={2} title="Turn it on or off">
        <p>
          Click the Nexora item in the status bar and choose whether autocomplete is enabled. The same choice is in the VS Code settings, under <code className="px-1 py-0.5 bg-white/[0.06] rounded text-xs font-mono text-foreground/70">nexora.enableTabAutocomplete</code>.
        </p>
      </Step>

      <Step n={3} title="Leave some files out">
        <p>
          In the Nexora settings, open Settings › Autocomplete and list the file patterns to skip in <strong className="text-foreground">Disable autocomplete in files</strong>. Files that may hold secrets, such as <code className="px-1 py-0.5 bg-white/[0.06] rounded text-xs font-mono text-foreground/70">.env</code>, are always skipped.
        </p>
      </Step>

      <Step n={4} title="Work with the suggestions">
        <p>Start typing — a greyed-out suggestion appears after the cursor. To accept it:</p>
        <div className="mt-3 space-y-2">
          {[
            ['Accept the whole suggestion', 'Tab'],
            ['Accept word by word', 'Ctrl+→'],
            ['Dismiss the suggestion', 'Esc'],
            ['Force a suggestion', 'Alt+\\'],
          ].map(([action, key]) => (
            <div key={action} className="flex items-center gap-3">
              <kbd className="px-2 py-0.5 bg-white/[0.08] border border-border/60 rounded text-xs font-mono text-foreground min-w-fit">{key}</kbd>
              <span className="text-muted-foreground">{action}</span>
            </div>
          ))}
        </div>
      </Step>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">How it works</h2>

      <div className="space-y-4 mb-8">
        <div className="p-4 rounded-xl bg-white/[0.03] border border-border/50">
          <h3 className="text-sm font-semibold mb-1">FIM mode (Fill-In-the-Middle)</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The extension sends the text <em>before</em> and <em>after</em> your cursor to DeepSeek, or to Codestral when DeepSeek is slow or unavailable. The model fills in the missing middle, which gives far more accurate completions than simply predicting what comes next.
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white/[0.03] border border-border/50">
          <h3 className="text-sm font-semibold mb-1">File context</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Nexora reads the imports, types and functions already defined in the current file so its suggestions fit your codebase.
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white/[0.03] border border-border/50">
          <h3 className="text-sm font-semibold mb-1">Credits</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Suggestions do not use up your credits. On the Free plan they stop once your monthly credits are spent in chat; from Starter up they are unlimited.
          </p>
        </div>
      </div>

      <div className="h-px bg-border/50 my-10" />

      <div className="flex items-center justify-between text-sm">
        <Link href="/docs/chat/quick-start" className="text-foreground/70 hover:text-foreground transition-colors">
          ← Chat
        </Link>
        <Link href="/docs/agent/quick-start" className="text-foreground/70 hover:text-foreground transition-colors">
          Agent mode →
        </Link>
      </div>
    </article>
  )
}
