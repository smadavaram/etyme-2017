import type { StartHere as StartHereView, TimelineEra } from '@/lib/training/courses/start-here'

/**
 * "Start here", drawn above lesson 1 of every track (Sharath, 2026-12-07):
 * how Maple Mart runs, one job an agent does start to finish, where agents came
 * from, and the three projects. The words come from `start-here.ts`; the
 * projects from the track itself. Prototype: prototypes/lesson-1-start-here-2026-12-07.html.
 */
const ICON = {
  truck: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17V8h11v9M14 11h4l3 3v3h-7" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="7" cy="18" r="2" fill="#fff" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="18" r="2" fill="#fff" stroke="currentColor" strokeWidth="2" /></svg>,
  shop: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l2-5h14l2 5M4 9v11h16V9M3 9h18M10 20v-6h4v6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>,
  person: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>,
}
const Goods = () => <svg viewBox="0 0 104 18" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9h92M88 3l8 6-8 6" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>
const Money = () => <svg viewBox="0 0 104 18" preserveAspectRatio="none" aria-hidden="true"><path d="M102 9H10M16 3l-8 6 8 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray="6 4" /></svg>

function Lanes({ goods, money }: { goods: string; money: string }) {
  return (
    <div className="learn-here-lanes">
      <div className="learn-here-lane is-goods"><Goods />{goods}</div>
      <div className="learn-here-lane is-money"><Money />{money}</div>
    </div>
  )
}

export function StartHere({ view, projects, timeline }: { view: StartHereView; projects: { level: string; title: string }[]; timeline: TimelineEra[] }) {
  const { suppliers, lanes, shop, customers, job } = view
  const w = view.labels ?? { title: 'Meet Maple Mart', caption: 'How Maple Mart runs', goods: 'goods', endLesson: 6, road: 'Three levels, three projects', supplyIcon: 'truck' as const }
  return (
    <section className="learn-here" data-start-here="" aria-labelledby="start-here">
      <p className="learn-here-eyebrow">Start here</p>
      <h2 id="start-here" className="learn-here-title">{w.title}</h2>
      <p className="learn-here-lead">{view.lead}</p>

      <figure className="learn-here-pic" data-shop-picture="">
        <figcaption>{w.caption}</figcaption>
        <div className="learn-here-run">
          <div className="learn-here-node">
            <h3>{ICON[w.supplyIcon]}{suppliers.title}</h3>
            <ul>{suppliers.items.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
          <Lanes goods={lanes.goodsIn} money={lanes.moneyOut} />
          <div className="learn-here-node is-shop">
            <h3>{ICON.shop}{shop.title}</h3>
            <div className="learn-here-bits">
              {shop.bits.map((b) => (
                <div key={b.name} className={`learn-here-bit${b.paper ? ' is-paper' : ''}`} data-bit={b.name}>
                  {b.lesson1 && <span className="learn-here-pin">Lesson 1</span>}
                  <b>{b.name}</b>{b.note}
                </div>
              ))}
            </div>
          </div>
          <Lanes goods={lanes.goodsOut} money={lanes.moneyIn} />
          <div className="learn-here-node">
            <h3>{ICON.person}{customers.title}</h3>
            <ul>{customers.items.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        </div>
        <p className="learn-here-key" aria-hidden="true"><span className="is-goods"><Goods />{w.goods}</span><span className="is-money"><Money />money</span></p>
        <p className="sr-only">{`${suppliers.items.join(' and ')}: ${lanes.goodsIn}; ${lanes.moneyOut}. ${customers.title}: ${lanes.goodsOut}; ${lanes.moneyIn}.`}</p>
      </figure>

      <figure className="learn-here-job" data-job-picture="">
        <figcaption>{job.title}</figcaption>
        <ol className="learn-here-steps">
          {job.steps.map((s, n) => <li key={s} className={n === job.yesStep ? 'is-yes' : undefined}>{s}</li>)}
        </ol>
        <div className="learn-here-who">
          <p className="is-now"><b>Lesson 1</b>{job.now}</p>
          <p className="is-end"><b>{`Lesson ${w.endLesson}`}</b>{job.end}</p>
        </div>
      </figure>

      <figure className="learn-here-time" data-timeline="">
        <figcaption>How we got here: from chatbots to agents</figcaption>
        <ol className="learn-here-eras">
          {timeline.map((e) => (
            <li key={e.era} className={e.ahead ? 'is-ahead' : undefined}>
              <h3>{e.era}</h3>
              <ul>
                {e.items.map((i) => (
                  <li key={i.year} className={i.here ? 'is-here' : undefined} data-word={i.word}>
                    <b className="tabular-nums">{i.year}</b>
                    <span>{i.says}{i.word && !view.labels && <em className="learn-here-word">{i.word === 'chatbot' ? 'Lesson 1 word' : 'Lesson 6 word'}</em>}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </figure>

      <h3 className="learn-here-h3">{w.road}</h3>
      <ol className="learn-here-road">
        {projects.map((p, n) => <li key={p.level} className={n === 0 ? 'is-here' : undefined}><b>{n === 0 ? `${p.level}: you start here` : p.level}</b>{p.title}</li>)}
      </ol>
      <div className="learn-here-divider" aria-hidden="true">Lesson 1</div>
    </section>
  )
}
