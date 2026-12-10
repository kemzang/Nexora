import Link from 'next/link'

/**
 * Les briques communes des pages de documentation.
 *
 * Chaque page existante redefinissait son bloc de code, ses etapes et son
 * fil d'Ariane. Les pages ecrites pour remplacer les liens « Learn more »
 * de l'extension (qui menaient vers un domaine qui n'est pas le notre)
 * partagent celles-ci, pour qu'une retouche de style s'applique partout.
 *
 * Les titres H2 portent un `id` fixe : l'extension pointe sur ces ancres
 * (/docs/models#embed, /docs/context#codebase-indexing...). Un id calcule
 * depuis le texte changerait au premier mot retouche et casserait le lien.
 */

export function DocArticle({
  crumbs,
  title,
  lead,
  next,
  children,
}: {
  crumbs: string[]
  title: string
  lead: React.ReactNode
  next?: { href: string; label: string }
  children: React.ReactNode
}) {
  return (
    <article className="prose-custom max-w-2xl">
      <div className="mb-8 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/docs" className="transition-colors hover:text-foreground">
          Docs
        </Link>
        {crumbs.map((c, i) => (
          <span key={c} className="flex items-center gap-1.5">
            <span>/</span>
            <span className={i === crumbs.length - 1 ? 'text-foreground' : ''}>{c}</span>
          </span>
        ))}
      </div>
      <h1 className="mb-4 text-[2.5rem] font-bold leading-[1.15] tracking-tight">{title}</h1>
      <p className="mb-10 text-lg leading-[1.7] text-muted-foreground">{lead}</p>
      {children}
      {next && (
        <>
          <div className="my-10 h-px bg-border/50" />
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Next page</span>
            <Link href={next.href} className="text-foreground/70 transition-colors hover:text-foreground">
              {next.label} →
            </Link>
          </div>
        </>
      )}
    </article>
  )
}

export function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <>
      <div className="my-10 h-px bg-border/50" />
      <h2 id={id} className="mb-5 mt-2 scroll-mt-24 text-2xl font-bold">
        {children}
      </h2>
    </>
  )
}

export function H3({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="mb-2 mt-8 scroll-mt-24 text-base font-semibold">
      {children}
    </h3>
  )
}

export function P({ children }: { children: React.ReactNode }) {
  return <p className="mb-4 text-base leading-[1.75] text-muted-foreground">{children}</p>
}

export function Ul({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="mb-6 space-y-2 text-sm text-muted-foreground">
      {items.map((it, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="mt-0.5 text-foreground/70">•</span>
          <span className="leading-relaxed">{it}</span>
        </li>
      ))}
    </ul>
  )
}

export function C({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-xs text-foreground/80">
      {children}
    </code>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border/60 bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs text-foreground">
      {children}
    </kbd>
  )
}

export function Pre({ code }: { code: string }) {
  return (
    <pre className="my-4 overflow-x-auto rounded-xl border border-border/60 bg-white/[0.04] p-4 font-mono text-sm text-foreground/90">
      <code>{code}</code>
    </pre>
  )
}

export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="mb-6 overflow-x-auto rounded-xl border border-border/60 text-sm">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-white/[0.03] text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border/40 align-top">
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-3 ${j === 0 ? 'text-foreground/90' : 'text-muted-foreground'}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
