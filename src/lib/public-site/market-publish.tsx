import { PUBLISH } from './market-words'
import s from './market-shelf.module.css'

/**
 * How a company on Etyme publishes a training on /learnai, and what it
 * earns (record 152): money, once paid enrollment is live, or a name. One
 * filled button, which opens the sign-up; publishing itself happens on the
 * company's own Training page, where the course record already lives.
 */
export function MarketPublish() {
  return (
    <div className={`${s.shelf} ${s.publish}`}>
      <h2 className={s.pubH2}>{PUBLISH.heading}</h2>
      <p className={s.pubLede}>{PUBLISH.lede}</p>
      <div className={s.ways}>
        <div className={s.way}>
          <h3 className={s.wayH3}>{PUBLISH.moneyHeading}</h3>
          <ul className={s.wayList}>{PUBLISH.money.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className={s.way}>
          <h3 className={s.wayH3}>{PUBLISH.nameHeading}</h3>
          <ul className={s.wayList}>{PUBLISH.name.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>
      <h3 className={s.wayH3}>{PUBLISH.stepsHeading}</h3>
      <ol className={s.steps}>{PUBLISH.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <a className={s.pubButton} href={PUBLISH.href}>{PUBLISH.button}</a>
    </div>
  )
}
