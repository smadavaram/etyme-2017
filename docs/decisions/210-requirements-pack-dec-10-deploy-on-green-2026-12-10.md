# 210. The Dec 10 requirements pack, deployed on green (Sharath, approved via Pax, 2026-12-10)

Sharath, after reviewing the pack (~06:05 MT): "Once these are done and green - deploy." Pax, Architect, relayed it at 15:07 with the pack text.

- The full pack is `docs/plans/etyme-requirements-pack-2026-12-10.md`. It supersedes the separate direction messages of Dec 10; where they differ, the pack governs.
- It supersedes earlier pricing where they differ: decision 175's $19 seat and the $499 Partner-Agency tier are gone; three tiers $49 / $99 / $199 (3 / 10 / 25 seats); white-label and resell off.
- It supersedes the 60-day clock of decision 209 item 1: the clock starts at the later of the contract's created date and its actual start date.
- Etyme's 1% / 2% fee applies only when Etyme is the MSP, as Etyme's own configuration; every MSP configures its own rules.
- ChatGPT is out of the model routing; DeepSeek (volume) and Claude (judgment) are the two engines; one model pinned per workflow.
- The homepage drops "Ready, not yet in use" and "Not live yet" tiles and "Enterprise" from the title.
- **Deploy:** on the full validation pipeline green (walk twice, unit and integration whole suites, named scenarios with failure paths), deploy. The owner's word is given for these items; this overrides "no deploy before Dec 20" for this deploy only. The held database changes ship with it.
- Not decided: implementation pricing shape (hook only, no number).
