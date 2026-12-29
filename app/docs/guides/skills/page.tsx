import type { Metadata } from 'next'
import Link from 'next/link'
import { Callout } from '@/components/docs/callout'
import { BookOpen, FolderTree, Gauge, Users } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Skills — Guide | Nexora Docs',
  description:
    'Give Nexora reusable instructions it loads only when they are relevant, instead of paying for them on every message',
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="bg-white/[0.04] border border-border/60 rounded-xl p-4 overflow-x-auto text-sm font-mono text-foreground/90 my-4">
      <code>{code}</code>
    </pre>
  )
}

function FileTree({ items }: { items: string[] }) {
  return (
    <div className="bg-white/[0.04] border border-border/60 rounded-xl p-4 my-4 font-mono text-xs text-foreground/80 space-y-1">
      {items.map((item, i) => (
        <div key={i}>{item}</div>
      ))}
    </div>
  )
}

export default function SkillsPage() {
  return (
    <article className="">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-8">
        <Link href="/docs" className="hover:text-foreground transition-colors">
          Docs
        </Link>
        <span>/</span>
        <span>Guides</span>
        <span>/</span>
        <span className="text-foreground">Skills</span>
      </div>

      <h1 className="text-[2.5rem] font-bold tracking-tight mb-4 leading-[1.15]">Guide: Skills</h1>
      <p className="text-muted-foreground text-lg mb-10 leading-[1.7]">
        A skill is a set of instructions Nexora keeps on the shelf and picks up
        only when the task calls for it — a review checklist, your API
        conventions, the steps of a release. Unlike a rule, it does not travel
        with every message you send.
      </p>

      <Callout type="info">
        Available on every plan. Skills live in your repository, so they are
        versioned and reviewed like the rest of your code.
      </Callout>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">Why not just use a rule?</h2>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        A rule is added to <em>every</em> request. Ten rules of fifty lines are
        five hundred lines attached to “fix this typo” as much as to a
        refactor — paid for in credits each time, and competing for the
        model&apos;s attention with your actual question.
      </p>
      <p className="text-base text-muted-foreground mb-9 leading-[1.75]">
        A skill costs one line — its name and description — until the model
        decides it is relevant and opens it. Use a rule for something that is
        always true (“this project uses tabs”), a skill for something that
        applies to a kind of task (“how we review a migration”).
      </p>

      <div className="space-y-3 mb-8">
        {[
          {
            Icon: Gauge,
            title: 'Cheaper',
            desc: 'Only the name and description are in context until the skill is opened.',
          },
          {
            Icon: BookOpen,
            title: 'Followed more closely',
            desc: 'Instructions arrive when they matter, instead of being diluted among everything else.',
          },
          {
            Icon: FolderTree,
            title: 'Versioned with your code',
            desc: 'A skill is a Markdown file in your repository. It is reviewed in a pull request like anything else.',
          },
          {
            Icon: Users,
            title: 'Shared by the team',
            desc: 'Commit it once and every teammate has it, with no setting to copy.',
          },
        ].map(({ Icon, title, desc }) => (
          <div
            key={title}
            className="flex items-start gap-3 rounded-xl border border-border/60 bg-white/[0.02] p-4"
          >
            <Icon className="w-4 h-4 text-foreground/60 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">Where to put them</h2>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        One folder per skill, each holding a <code>SKILL.md</code>. Nexora reads
        them from your project and from your home folder.
      </p>

      <FileTree
        items={[
          'your-project/',
          '  .nexora/',
          '    skills/',
          '      security-review/',
          '        SKILL.md',
          '        checklist.md',
          '      release/',
          '        SKILL.md',
          '',
          '~/.nexora/skills/        ← your personal skills, every project',
        ]}
      />

      <Callout type="info">
        Coming from Claude Code? A <code>.claude/skills</code> folder is read
        too, so your existing skills work without moving anything.
      </Callout>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">Writing one</h2>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        The front matter needs two fields. The <code>description</code> is the
        only part the model sees before deciding to open the skill, so say{' '}
        <em>when</em> to use it, not just what it contains.
      </p>

      <CodeBlock
        code={`---
name: security-review
description: Use when reviewing code that touches authentication,
  user input, file paths or SQL. Our checklist and the three
  mistakes we keep making.
---

# Security review

1. Every user input is validated at the boundary, not deeper in.
2. SQL goes through the query builder — never string concatenation.
3. File paths are resolved and checked against the project root.

See checklist.md for the full list.`}
      />

      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        Other files sitting next to <code>SKILL.md</code> are listed for the
        model, which can read them if it needs the detail. Keep{' '}
        <code>SKILL.md</code> short and move the long material beside it.
      </p>

      <div className="h-px bg-border/50 my-10" />

      <h2 id="plugins" className="text-2xl font-bold mb-5 mt-2 scroll-mt-24">
        Adding skills from a plugin
      </h2>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        Many public GitHub repositories share skills as Claude Code plugins, and
        Nexora can import them. In Settings › Skills, open Plugins, paste a
        repository such as <code>anthropics/skills</code> and click Read. Then
        choose Add skills next to a plugin, for this project or for all your
        projects.
      </p>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        Only skills are imported. A plugin&apos;s commands, agents and hooks are
        specific to Claude Code and are left out. If a plugin contains an MCP
        server, add that server yourself: see{' '}
        <Link href="/docs/tools#mcp" className="underline underline-offset-2">
          MCP servers
        </Link>
        .
      </p>

      <Callout type="warning">
        The agent follows the instructions in a skill. Only import from
        repositories you trust.
      </Callout>

      <div className="h-px bg-border/50 my-10" />

      <h2 className="text-2xl font-bold mb-5 mt-2">Checking it works</h2>
      <p className="text-base text-muted-foreground mb-5 leading-[1.75]">
        Ask something a skill covers. In agent mode, you will see a{' '}
        <code>Read Skill</code> step before the answer. If it never appears,
        the description is probably too vague about <em>when</em> the skill
        applies.
      </p>

      <Callout type="warning">
        A skill is opened by the model, which means the model has to decide to
        open it. The lighter models are less reliable at this than Claude
        Sonnet or Opus. For instructions that must never be missed, use a rule.
      </Callout>
    </article>
  )
}
