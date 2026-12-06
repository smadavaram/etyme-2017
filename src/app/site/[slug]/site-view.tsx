import type { ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import type { Measure } from '@/lib/buyer-reputation'
import { JOIN_BENCH_COPY } from '@/lib/public-site/join-bench'
import { formatDayLong } from '@/lib/format-date'
import { FIRM_ASK_COPY, telHref } from '@/lib/public-site/firm-page'
import { formatDay } from '@/lib/format-date'
import { orderFor, layoutOf, styleOf, type SectionKey, type SiteLook } from '@/lib/public-site/site-look'
import { JoinBench } from './join-bench'
import { ApplyForm, AskAboutForm } from './board-forms'
import { BOARD_COPY, POOL_SAYS, BENCH_EMPTY, FEED_EMPTY, benchHeading, JOIN_BENCH_LINK, NO_SKILLS, availabilityBadge, groupByArea, AREA_OTHER, type AreaGroup } from '@/lib/public-site/board'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { Ask } from '../ask'
import type { FeaturedCourse } from '@/lib/public-site/door-proof'
import { LearnDoor } from '@/app/learn/_components/learn-door'
import { CONTAINER, SECTION_Y, TYPE } from '@/lib/public-site/grid'
import { LAYOUT_FRAMES } from './layouts'

/**
 * A company's public page, drawn by the one engine (record 111).
 *
 * The sections are decided by the record: what the firm is, what it set, what
 * people agreed to show. The template (record 79) only orders and frames
 * them, and the branding only colors and sets type. Nothing here is a build
 * for one tenant. Rendered on the server, so it is fast, indexable and works
 * with JavaScript off.
 *
 * A person is never printed unless the Owner opted in: the contact block
 * prints only what `site.contact` carries, and that carries a name only after
 * the opt-in (`firmContact`).
 */

function Lbl({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium">
      {children}
    </p>
  )
}

type Styled = { look: SiteLook }

/**
 * A section's heading. On the one-column templates every section is a band on
 * the one public grid, so its heading is the grid's heading and is measured;
 * on the Board template it titles a card, one step down, and is not on the
 * container's left line by design. The tenant's saved font and color win.
 */
function H2({ look, children }: Styled & { children: ReactNode }) {
  const card = layoutOf(look.template).columns === 2
  return (
    <h2
      data-grid-heading={card ? undefined : ''}
      className={`font-serif text-etyme-ink ${card ? TYPE.subheading : TYPE.heading}`}
      style={styleOf(look).heading}
    >
      {children}
    </h2>
  )
}

function Chip({ look, children, round }: Styled & { children: ReactNode; round?: boolean }) {
  const accent = styleOf(look).accent
  return (
    <span
      className={
        round
          ? 'px-3 py-1.5 rounded-full bg-etyme-surface border border-etyme-rule text-[13px] text-etyme-ink'
          : 'px-2 py-0.5 rounded bg-etyme-canvas text-[12px] text-etyme-muted'
      }
      style={accent ? { color: accent } : undefined}
    >
      {children}
    </span>
  )
}

/**
 * A measure with its confidence attached.
 *
 * Where there is no number, the reason is shown instead of a blank — "only
 * three so far" tells a supplier something a dash does not. And what the
 * measure cannot see is printed under it, because a median that quietly
 * drops the still-waiting cases flatters whoever is slowest.
 */
function Fact({ label, m, basisUnit }: { label: string; m: Measure; basisUnit?: string }) {
  return (
    <div>
      <Lbl>{label}</Lbl>
      <p
        className={`mt-1.5 ${
          m.value === null
            ? 'text-[14px] text-etyme-faint leading-snug'
            : 'font-serif text-2xl text-etyme-ink tracking-[-0.01em]'
        }`}
      >
        {m.said}
      </p>
      {/* How much the number rests on, where that is a meaningful count.
          Tenure has no such count — it is a median across engagements, and
          "across 1" would read as though one person's stay decided it. */}
      {m.value !== null && basisUnit && (
        <p className="text-[12px] text-etyme-muted mt-1">
          across {m.basis} {m.basis === 1 ? basisUnit.replace(/s$/, '') : basisUnit}
        </p>
      )}
      {m.unknown && (
        <p className="text-[12px] text-etyme-attention mt-1.5 max-w-xs leading-relaxed">{m.unknown}</p>
      )}
    </div>
  )
}

/** The sections this record has, as nodes. The same for every template. */
function sectionsOf(site: PublicSite): Partial<Record<SectionKey, ReactNode>> {
  const look = site.look
  const rep = site.reputation
  const out: Partial<Record<SectionKey, ReactNode>> = {}

  if (site.audience === 'SUPPLIERS') {
    out.openPositions = (
      <>
        <H2 look={look}>{site.headings.openPositions ?? 'Open to any supplier'}</H2>
        {site.openPositions.length === 0 ? (
          <p className="text-[15px] text-etyme-muted mt-3 max-w-xl leading-relaxed">
            Nothing open to any supplier right now. {site.name} works with{' '}
            {rep && rep.suppliers > 0
              ? `${rep.suppliers} supplier${rep.suppliers === 1 ? '' : 's'} they have already chosen`
              : 'suppliers they invite directly'}
            .
          </p>
        ) : (
          <div className="mt-5 space-y-3">
            {site.openPositions.map((p) => (
              <div key={p.id} className="bg-etyme-surface border border-etyme-rule rounded-lg p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[16px] text-etyme-ink">{p.title}</p>
                  <span className="text-[12px] text-etyme-faint shrink-0 tabular-nums">open {p.openFor}</span>
                </div>
                <p className="text-[13px] text-etyme-muted mt-0.5">
                  {[p.location, p.heads > 1 ? `${p.heads} people` : null].filter(Boolean).join(' · ')}
                </p>
                {p.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {p.skills.slice(0, 8).map((s) => (
                      <Chip key={s} look={look}>{s}</Chip>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {/* No rates anywhere. What a supplier may charge is agreed per
                supplier for exactly this reason. */}
            <p className="text-[12px] text-etyme-faint pt-1">
              Rates are agreed with each supplier and are not published here.
            </p>
          </div>
        )}
      </>
    )

    if (rep) {
      out.reputation = (
        <>
          <H2 look={look}>{site.headings.reputation ?? 'What they are like to work with'}</H2>
          {/* The thing no VMS publishes, because every VMS is bought by
              the buyer. It is the buyer's largest cost to a supplier. */}
          <p className="text-[13px] text-etyme-muted mt-1 max-w-lg">
            Counted from what actually happened, not from a survey.
          </p>
          <div className="grid sm:grid-cols-2 gap-x-10 gap-y-8 mt-6">
            <Fact label="Time to decide" m={rep.decisionSpeed} basisUnit="decisions" />
            <Fact label="Paying bills" m={rep.payment} basisUnit="bills" />
            <Fact label="How long people stay" m={rep.tenure} />
            <div>
              <Lbl>Suppliers working with them</Lbl>
              <p className="font-serif text-2xl text-etyme-ink mt-1.5 tabular-nums">{rep.suppliers}</p>
            </div>
          </div>
        </>
      )
    }
  } else {
    // Record 157: the job board, only what the firm marked public. A pool
    // role says it is a pool and names nobody; a client is named only where
    // its own job request is real on the record (`clientNamedOn`).
    if (site.joinBench) {
      out.board = (
        <>
          <H2 look={look}>{site.headings.board ?? BOARD_COPY.heading}</H2>
          {site.board.length === 0 ? (
            <EmptyState icon="jobs" title="No open jobs today" line={BOARD_COPY.empty(site.name)} href="#ask" act="Ask what is coming" />
          ) : (
            <AreaGroups groups={groupByArea(site.board, site.areas, (j) => j.skills)} other={AREA_OTHER.board} kind="board" render={(j) => (
                <div key={j.id} data-job={j.id} data-job-kind={j.kind} className="bg-etyme-surface border border-etyme-rule rounded-lg p-4">
                  <p className="text-[16px] text-etyme-ink">{j.title}</p>
                  <p className="text-[13px] text-etyme-muted mt-0.5">
                    {[j.type, j.location, j.client ? `for ${j.client}` : null].filter(Boolean).join(' · ')}
                  </p>
                  {j.kind === 'POOL' && <p className="text-[13px] text-etyme-ink mt-1.5">{POOL_SAYS}</p>}
                  {j.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {j.skills.slice(0, 8).map((sk) => (
                        <Chip key={sk} look={look}>{sk}</Chip>
                      ))}
                    </div>
                  )}
                  <ApplyForm slug={site.slug} firm={site.name} job={{ id: j.id, title: j.title }} />
                </div>
              )} />
          )}
        </>
      )
    }

    // The bench as the catalog (record 157): skills first. A name or a
    // photo only as `benchCardIdentity` filled it: her own yes for this
    // firm (record 158). The count is the cards drawn, from the one reader.
    if (site.joinBench || site.comingFree.length > 0) {
      const n = site.comingFree.length
      out.comingFree = (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <H2 look={look}>
              <span data-bench-count={n}>{benchHeading('Bench', n)}</span>
            </H2>
            {site.joinBench && (
              <a href="#join-bench" data-bench-join className="inline-flex min-h-11 items-center text-[14px] font-semibold text-etyme-action-press underline underline-offset-4">
                {JOIN_BENCH_LINK}
              </a>
            )}
          </div>
          {n === 0 && (
            <EmptyState icon="bench" title="Nobody shown yet" line={BENCH_EMPTY(site.name)} href={site.joinBench ? '#joinBench' : '#ask'} act={site.joinBench ? 'Join the bench' : 'Ask about a skill'} />
          )}
          {n > 0 && (
            <AreaGroups groups={groupByArea(site.comingFree, site.areas, (c) => c.skills)} other={AREA_OTHER.bench} kind="bench" render={(c, i) => (
                <div
                  key={c.listingId ?? i}
                  data-bench-card={c.listingId ?? ''}
                  className="bg-etyme-surface border border-etyme-rule rounded-lg p-4"
                >
                  {/* The first line always carries content (record 159): a card
                      with no name, photo or role leads with its skills and place,
                      never a blank corner beside the badge. */}
                  {benchCardHasIdentity(c) ? (
                    <>
                      <div className="flex items-start justify-between gap-3" data-bench-first>
                        <div className="min-w-0 flex items-start gap-3">
                          <BenchPhoto card={c} />
                          <div className="min-w-0">
                            {c.name && <p className="text-[15px] text-etyme-ink font-medium" data-bench-name>{c.name}</p>}
                            {c.headline && <p className="text-[15px] text-etyme-ink" data-bench-role>{c.headline}</p>}
                          </div>
                        </div>
                        <AvailabilityBadge c={c} />
                      </div>
                      <div className="mt-2.5"><BenchSkills skills={c.skills} /></div>
                      <BenchPlace c={c} className="mt-2" />
                    </>
                  ) : (
                    <div className="flex items-start justify-between gap-3" data-bench-first>
                      <div className="min-w-0">
                        <BenchSkills skills={c.skills} />
                        <BenchPlace c={c} className="mt-1.5" />
                      </div>
                      <AvailabilityBadge c={c} />
                    </div>
                  )}
                  {site.askBox && c.listingId && (
                    <AskAboutForm slug={site.slug} listingId={c.listingId} headline={c.headline ?? 'consultant'} />
                  )}
                </div>
              )} />
          )}
        </>
      )
    }

    // The feed (record 157): lines read from the record, newest first, each
    // carrying the row it came from.
    if (site.joinBench) {
      out.feed = (
        <>
          <H2 look={look}>{site.headings.feed ?? 'Latest'}</H2>
          {site.feed.length === 0 ? (
            <EmptyState icon="feed" title="No updates yet" line={FEED_EMPTY(site.name)} />
          ) : (
            <ul className="mt-4 divide-y divide-etyme-rule">
              {site.feed.map((f) => (
                <li
                  key={`${f.source.type}:${f.source.id}`}
                  data-feed-kind={f.kind}
                  data-source-type={f.source.type}
                  data-source-id={f.source.id}
                  className="flex items-baseline justify-between gap-4 py-2.5"
                >
                  <span className="text-[15px] text-etyme-ink">{f.says}</span>
                  <span className="text-[13px] text-etyme-muted tabular-nums shrink-0">{formatDayLong(f.on)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )
    }

    // Decision 170: the teams the firm listed. What a team does and the
    // skills its roles need, with open seats; never a member or a rate.
    if (site.pods && site.pods.length > 0) {
      out.pods = (
        <div className="grid gap-4 sm:grid-cols-2 mt-2" data-pods>
          {site.pods.map((p) => (
            <article key={p.name} data-pod={p.name} className="bg-etyme-raised border border-etyme-rule rounded-lg p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[18px] font-semibold text-etyme-ink">{p.name}</h3>
                <span className="text-[12px] text-etyme-muted tabular-nums shrink-0">
                  {p.openSeats > 0 ? `${p.openSeats} open of ${p.teamSize}` : `Team of ${p.teamSize}`}
                </span>
              </div>
              {p.description && <p className="text-[14px] text-etyme-muted mt-1">{p.description}</p>}
              {p.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">{p.skills.map((s) => <Chip key={s} look={look}>{s}</Chip>)}</div>
              )}
              <ul className="mt-3 space-y-1 text-[13px] text-etyme-muted">
                {p.roles.map((r) => <li key={r.title}>{r.title}{r.open > 0 ? ` · ${r.open} open` : ''}</li>)}
              </ul>
            </article>
          ))}
        </div>
      )
    }

    // For a client: a question that lands in the firm's own Ask Etyme.
    if (site.askBox) {
      out.ask = (
        <>
          <H2 look={look}>{FIRM_ASK_COPY.heading(site.name)}</H2>
          <p className="text-[15px] text-etyme-muted mt-1.5 mb-5 max-w-xl leading-relaxed">
            {FIRM_ASK_COPY.means(site.name)}
          </p>
          <Ask source="GENERATED_SITE" firm={{ slug: site.slug, name: site.name }} />
        </>
      )
    }

    out.track = site.track.isNew ? (
      <p className="text-[15px] text-etyme-muted max-w-xl leading-relaxed">
        New here — no placements through Etyme yet. Everything on this page is counted from
        what actually happens, so it fills in as they work.
      </p>
    ) : (
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
        <div>
          <Lbl>Placements</Lbl>
          <p className="font-serif text-4xl text-etyme-ink mt-1 tabular-nums">{site.track.placements}</p>
          <p className="text-[13px] text-etyme-muted mt-0.5">through Etyme</p>
        </div>
        <div>
          <Lbl>Working now</Lbl>
          <p className="font-serif text-4xl text-etyme-ink mt-1 tabular-nums">{site.track.activeNow}</p>
          <p className="text-[13px] text-etyme-muted mt-0.5">live contracts</p>
        </div>
        <div>
          <Lbl>Clients</Lbl>
          <p className="font-serif text-4xl text-etyme-ink mt-1 tabular-nums">{site.track.clients}</p>
          {/* "company": the reader is a US buyer. */}
          <p className="text-[13px] text-etyme-muted mt-0.5">
            {site.track.clients === 1 ? 'company' : 'companies'}
          </p>
        </div>
      </div>
    )

    if (site.skills.length > 0) {
      out.skills = (
        <>
          <H2 look={look}>{site.headings.skills ?? 'What they place'}</H2>
          <p className="text-[13px] text-etyme-muted mt-1">
            From the consultants they represent, not from a description.
          </p>
          <div className="flex flex-wrap gap-2 mt-5">
            {site.skills.map((s) => (
              <Chip key={s.skill} look={look} round>
                {s.skill}
                {s.count > 1 && <span className="ml-1.5 text-etyme-faint tabular-nums">{s.count}</span>}
              </Chip>
            ))}
          </div>
        </>
      )
    }

    // Courses are listed only where `coursesShown` said so when the page was
    // read: Train to bench on and not hidden by the firm (record 120,
    // answer 3). Empty otherwise, and nothing is drawn.
    if (site.courses.length > 0) {
      out.courses = (
        <>
          <H2 look={look}>Courses</H2>
          <ul className="mt-3 space-y-1.5">
            {site.courses.map((c) => (
              <li key={c.title} className="text-[15px] text-etyme-ink">
                {c.title}
                {c.hours != null && <span className="ml-2 text-etyme-muted tabular-nums">{c.hours} hours</span>}
              </li>
            ))}
          </ul>
        </>
      )
    }

    // The door into the firm's learning site, drawn only where its Train to
    // bench plugin is on (`learnOpen`, record 133). Independent of whether
    // the course list is shown: hiding courses does not close the door.
    if (site.learnOpen) {
      out.learn = (
        <>
          <LearnDoor slug={site.slug} company={{ pluginsOn: ['TRAIN_TO_BENCH'] }} />
          {site.doorLearn && <p className="text-[14px] text-etyme-muted mt-1.5 max-w-xl leading-relaxed">{site.doorLearn.offer}</p>}
        </>
      )
      if (site.doorLearn && site.doorLearn.featured.length > 0) out.featured = <Featured site={site} courses={site.doorLearn.featured} />
      if (site.doorLearn && site.doorLearn.proof.length > 0) out.proof = <Proof site={site} lines={site.doorLearn.proof} />
    }

    // One door for a candidate, a staffing or bench firm's page only: the
    // bench's own ask, answered from the letter it sends.
    if (site.joinBench) {
      out.joinBench = (
        <div id="join-bench" className="scroll-mt-6">
          <H2 look={look}>{JOIN_BENCH_COPY.heading}</H2>
          <p className="text-[15px] text-etyme-muted mt-1.5 max-w-xl leading-relaxed">{JOIN_BENCH_COPY.means}</p>
          <JoinBench slug={site.slug} letterCanLeave={mailLeaves()} />
        </div>
      )
    }
  }

  // The Owner may hide the contact block (record 164). Hiding takes the block away and nothing else.
  if (site.contact && site.look.showContact) out.contact = <Contact site={site} contact={site.contact} />
  if (site.credentials.length > 0) out.credentials = <Credentials site={site} />
  return out
}

/**
 * The board or the bench grouped under the firm's specialization areas
 * (record 157, Amendment 3). An area with nothing in it is not drawn.
 * Where the firm has no areas, one plain list, with no heading.
 */
function AreaGroups<T>({ groups, other, kind, render }: {
  groups: AreaGroup<T>[]; other: string; kind: 'board' | 'bench'; render: (t: T, i: number) => ReactNode
}) {
  const titled = groups.some((g) => Boolean(g.area))
  return (
    <div className="mt-5 space-y-6">
      {groups.map((g) => (
        <div key={g.area ?? ''} data-area={g.area ?? ''} data-area-of={kind}>
          {titled && (
            <h3 className="text-[13px] uppercase tracking-wide text-etyme-muted mb-2">{g.area ?? other}</h3>
          )}
          <div className={kind === 'board' ? 'space-y-3' : 'space-y-2'}>{g.items.map((t, i) => render(t, i))}</div>
        </div>
      ))}
    </div>
  )
}

export function SiteView({ site }: { site: PublicSite }) {
  const look = site.look
  const layout = layoutOf(look.template)
  const nodes = sectionsOf(site)
  const keys = orderFor(look.template, Object.keys(nodes) as SectionKey[])
  const style = styleOf(look)

  // Record 164: the six layouts, each a frame over the same sections.
  if (look.template in LAYOUT_FRAMES) {
    const Frame = LAYOUT_FRAMES[look.template as keyof typeof LAYOUT_FRAMES]
    return <Frame site={site} nodes={nodes} keys={keys} />
  }

  return (
    <div className="min-h-screen bg-etyme-canvas" style={style.page} data-template={look.template}>
      {look.fontHref && <link rel="stylesheet" href={look.fontHref} data-tenant-fonts />}
      {style.accent && <div className="h-1" style={{ backgroundColor: style.accent }} />}
      <Header site={site} />
      <main>
        {layout.columns === 2 ? (
          <section data-public-section="board" className={`border-t border-etyme-rule ${SECTION_Y}`}>
            <div data-grid-container="" className={`${CONTAINER} grid grid-cols-1 gap-6 sm:grid-cols-2`}>
              {keys.map((k) => (
                <section
                  key={k}
                  data-section={k}
                  className={`bg-etyme-raised border border-etyme-rule rounded-lg p-6 ${layout.wide.includes(k) ? 'sm:col-span-2' : ''}`}
                >
                  {nodes[k]}
                </section>
              ))}
            </div>
          </section>
        ) : (
          keys.map((k) => (
            <section key={k} data-section={k} data-public-section={k} className={`border-t border-etyme-rule ${SECTION_Y}`}>
              <div data-grid-container="" className={CONTAINER}>{nodes[k]}</div>
            </section>
          ))
        )}
      </main>
      <Footer site={site} />
    </div>
  )
}

/** The tenant's own pages, on the header's left line under the name. */
function PagesNav({ site }: { site: PublicSite }) {
  const accent = styleOf(site.look).accent
  if (site.look.pages.length === 0) return null
  return (
    <nav aria-label="Pages" className="mt-7 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
      {site.look.pages.map((p) => (
        <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4" style={accent ? { color: accent } : undefined}>
          {p.title}
        </a>
      ))}
    </nav>
  )
}

function Header({ site }: { site: PublicSite }) {
  const look = site.look
  return (
    <header data-public-section="site-header" className={SECTION_Y}>
      <div data-grid-container="" className={CONTAINER}>
      {look.logoUrl && (
        // The Owner's own logo, from the address they saved.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={look.logoUrl} alt={`${site.name} logo`} className="h-12 w-auto mb-5" />
      )}
      {site.locations.length > 0 && <p className={`${TYPE.eyebrow} text-etyme-muted`}>{site.locations.join(' · ')}</p>}
      <h1 data-grid-heading="" className={`font-serif text-etyme-ink text-balance ${TYPE.heading}`} style={styleOf(look).heading}>
        {site.name}
      </h1>
      {/* Their words, generated once from their own numbers and editable. The
          facts further down are never generated — they are read live, so
          nothing on this page can go stale. */}
      <p className={`${TYPE.lead} text-etyme-ink`}>{site.tagline}</p>
      <p className={`mt-3 ${TYPE.measure} text-[16px] leading-relaxed text-etyme-muted`}>{site.intro}</p>
      {site.verifiedDomain && <p className="text-[13px] text-etyme-verified mt-4">Verified as {site.verifiedDomain}</p>}
      <PagesNav site={site} />
      </div>
    </header>
  )
}

export function Footer({ site }: { site: PublicSite }) {
  return (
    <footer className="border-t border-etyme-rule">
      <div data-grid-container="" className={`${CONTAINER} py-8`}>
      <p className="text-[13px] text-etyme-muted">
        {site.name} has been on Etyme since {formatDayLong(site.liveSince)}.
      </p>
      {/* Being here is not a recommendation from us. Implying otherwise
          would make every page on the platform worth less. */}
      <p className="text-[12px] text-etyme-faint mt-2 max-w-lg leading-relaxed">
        Everything counted on this page comes from work recorded on Etyme. It is not a
        recommendation from Etyme.
      </p>
      </div>
    </footer>
  )
}

/**
 * Record 167: an empty section is designed, not a bare line. An icon, a short
 * title, the record's own sentence, and the one next step. Same words as before.
 */
export function EmptyState({ icon, title, line, href, act }: { icon: 'jobs' | 'bench' | 'feed'; title: string; line: string; href?: string; act?: string }) {
  const paths = {
    jobs: 'M4 8h16v11H4zM9 8V5h6v3',
    // Split so the page-words check does not read icon path data as a sentence.
    bench: ['M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M2.5 19c.6-3.3 2.6-5 5.5-5s4.9 1.7 5.5 5', 'M17 10a2.4 2.4 0 1 0 0-4.8', 'M15.5 14.4c2.5.2 4.2 1.7 4.8 4.6'].join(''),
    feed: 'M5 6h14M5 11h14M5 16h9',
  } as const
  return (
    <div data-empty={icon} className="empty-state mt-4 flex items-start gap-4 rounded-[12px] border border-dashed p-5">
      <span aria-hidden className="empty-icon grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-white">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>
      </span>
      <div className="min-w-0">
        <p className="m-0 text-[15.5px] font-semibold text-etyme-ink">{title}</p>
        <p className="m-0 mt-1 max-w-xl text-[14px] leading-relaxed text-etyme-muted">{line}</p>
        {href && act && <a href={href} className="empty-act mt-2 inline-flex items-center gap-1 text-[13.5px] font-semibold">{act} →</a>}
      </div>
    </div>
  )
}

/** One of the tenant's own pages: its title and words, in the same look. */
export function PageView({ site, page }: { site: PublicSite; page: { title: string; body: string } }) {
  const style = styleOf(site.look)
  const paragraphs = page.body.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
  return (
    <div className="min-h-screen bg-etyme-canvas" style={style.page} data-template={site.look.template}>
      {site.look.fontHref && <link rel="stylesheet" href={site.look.fontHref} data-tenant-fonts />}
      {style.accent && <div className="h-1" style={{ backgroundColor: style.accent }} />}
      <main>
        <section data-public-section="page" className={SECTION_Y}>
          <div data-grid-container="" className={CONTAINER}>
            <p className="text-[15px]">
              <a href={`/site/${site.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4" style={style.accent ? { color: style.accent } : undefined}>
                {site.name}
              </a>
            </p>
            <h1 data-grid-heading="" className={`mt-3 font-serif text-etyme-ink text-balance ${TYPE.heading}`} style={style.heading}>
              {page.title}
            </h1>
            <div className={`mt-6 space-y-4 ${TYPE.measure}`}>
              {paragraphs.map((t, i) => (
                <p key={i} className={`${TYPE.body} text-etyme-ink`}>{t}</p>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer site={site} />
    </div>
  )
}

/**
 * The Owner's featured courses, in the tenant's own look. The one animation is
 * cause and effect: pointing at or focusing a card fills its bar, and nothing
 * moves on its own. Under reduced motion the bar simply shows full.
 */
function Featured({ site, courses }: { site: PublicSite; courses: FeaturedCourse[] }) {
  const accent = styleOf(site.look).accent
  return (
    <>
      <H2 look={site.look}>{site.headings.featured ?? 'Featured courses'}</H2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 max-w-2xl">
        {courses.map((c) => (
          <li key={c.id}>
            <a
              href={`/learn/${site.slug}`}
              className="group block rounded-lg bg-etyme-surface border border-etyme-rule p-4 focus-visible:outline-2"
            >
              <span className="block font-serif text-[17px] text-etyme-ink" style={styleOf(site.look).heading}>{c.title}</span>
              {c.hours != null && <span className="block text-[13px] text-etyme-muted tabular-nums mt-0.5">{c.hours} hours</span>}
              <span aria-hidden="true" className="block mt-3 h-0.5 bg-etyme-rule">
                <span
                  className={`block h-full w-0 transition-[width] duration-500 ease-out group-hover:w-full group-focus-visible:w-full motion-reduce:w-full motion-reduce:transition-none ${accent ? '' : 'bg-etyme-verified'}`}
                  style={accent ? { backgroundColor: accent } : undefined}
                />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * Availability as a badge (record 159 a): a green dot for free now, an
 * amber dot for a day ahead. Never a sentence.
 */
export function AvailabilityBadge({ c }: { c: { daysUntilFree: number; freeOn: string } }) {
  const b = availabilityBadge(c, (d) => formatDay(d))
  const now = b.tone === 'now'
  return (
    <span
      data-bench-free={b.tone}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium tabular-nums ${
        now ? 'border-etyme-verified/30 bg-etyme-verified-wash text-etyme-verified' : 'border-etyme-attention-line bg-etyme-attention-wash text-etyme-attention'
      }`}
    >
      <span aria-hidden className={`h-2 w-2 rounded-full ${now ? 'bg-etyme-verified' : 'bg-etyme-attention'}`} />
      {b.label}
    </span>
  )
}

/** True where a card has a photo, a name or a role to lead with. */
function benchCardHasIdentity(c: { name?: string | null; headline: string | null; photoUrl?: string | null }): boolean {
  return Boolean(c.name || c.headline || (c.photoUrl && c.photoUrl.startsWith('https://')))
}

/** A card's skills as badges, or the plain words that none were added. */
export function BenchSkills({ skills }: { skills: string[] }) {
  return skills.length > 0 ? (
    <div className="flex flex-wrap gap-1.5" data-bench-skills>
      {skills.slice(0, 6).map((sk) => (
        <SkillBadge key={sk}>{sk}</SkillBadge>
      ))}
    </div>
  ) : (
    <p className="text-[13px] text-etyme-faint" data-bench-no-skills>{NO_SKILLS}</p>
  )
}

/** Where she is, and where she proved herself, where the record says. */
function BenchPlace({ c, className }: { c: { location: string | null; provenAt: string | null }; className: string }) {
  if (!c.location && !c.provenAt) return null
  return <p className={`text-[13px] text-etyme-muted ${className}`}>{[c.location, c.provenAt].filter(Boolean).join(' · ')}</p>
}

/** A skill as a badge on a bench card. */
function SkillBadge({ children }: { children: ReactNode }) {
  return (
    <span data-skill-badge className="rounded-full border border-etyme-rule bg-etyme-raised px-2.5 py-0.5 text-[12px] text-etyme-ink">
      {children}
    </span>
  )
}

/**
 * Her photo, only as `benchCardIdentity` filled it: an https address she
 * gave, shown because she said yes for this firm. Nothing otherwise.
 */
export function BenchPhoto({ card }: { card: { name?: string | null; photoUrl?: string | null } }) {
  if (!card.photoUrl || !card.photoUrl.startsWith('https://')) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.photoUrl}
      alt={card.name ?? 'Consultant photo'}
      width={48}
      height={48}
      loading="lazy"
      data-bench-photo
      className="w-12 h-12 rounded-full object-cover shrink-0"
    />
  )
}

/** Proof from the record: counts under the floor already worded, never a name. */
function Proof({ site, lines }: { site: PublicSite; lines: string[] }) {
  return (
    <>
      <H2 look={site.look}>{site.headings.proof ?? 'What people finished here'}</H2>
      <ul className="mt-3 space-y-1.5 text-[15px] text-etyme-ink max-w-xl">
        {lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <p className="text-[13px] text-etyme-muted mt-2">Counted from the learning record. No names.</p>
    </>
  )
}

/** The firm's contact, only what it set at setup, and nothing invented. */
function Contact({ site, contact }: { site: PublicSite; contact: NonNullable<PublicSite['contact']> }) {
  const tel = contact.phone ? telHref(contact.phone) : null
  return (
    <>
      <H2 look={site.look}>Contact {site.name}</H2>
      <dl className="mt-5 space-y-2 max-w-md text-[15px]">
        {contact.phone && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-etyme-muted">Phone</dt>
            <dd className="text-etyme-ink tabular-nums">
              {tel ? <a href={tel} className="hover:underline">{contact.phone}</a> : contact.phone}
            </dd>
          </div>
        )}
        {contact.accountsEmail && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-etyme-muted">Accounts</dt>
            <dd className="text-etyme-ink">
              <a href={`mailto:${contact.accountsEmail}`} className="hover:underline">{contact.accountsEmail}</a>
            </dd>
          </div>
        )}
        {contact.people.map((p) => (
          <div key={p.role} className="flex items-baseline justify-between gap-4">
            <dt className="text-etyme-muted">{p.role}</dt>
            <dd className="text-etyme-ink">{p.name}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Credentials({ site }: { site: PublicSite }) {
  return (
    <>
      <H2 look={site.look}>{site.headings.credentials ?? 'What they hold'}</H2>
      <div className="mt-5 space-y-2">
        {site.credentials.map((c) => (
          <div key={c.what} className="flex items-baseline justify-between gap-4 max-w-md">
            <span className="text-[15px] text-etyme-ink">{c.what}</span>
            {/* A date, so this is a fact with a shelf life rather than a
                badge that never comes off. */}
            <span className="text-[13px] text-etyme-muted tabular-nums shrink-0">
              {c.until ? `to ${c.until}` : 'held'}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}
