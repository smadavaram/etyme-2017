# 142. One affiliate registry, one attribution per tenant, across every channel — 2026-11-29

Pax (architect), on the owner's direction, on the conflict between the
lifetime-deal marketplace channel (record 135's design, "the
marketplace" below) and direct affiliates:

1. **One registry.** Marketplace affiliates and direct affiliates live in
   the same registry on the same terms: 40% for the first 12 paid months,
   20% for life. No separate marketplace pool, no separate terms.
2. **One attribution per tenant,** stamped once in the ledger at
   activation; the first valid referral wins. It never moves, never
   splits, and is never paid twice, whichever channel a later claim comes
   from.
3. **A later claim from any other channel** is recorded as a claim and
   pays nothing.
4. **No self-referral across channels.** Buying the basic product on the
   marketplace does not let a buyer refer their own firm; the self-firm
   check at payment covers both channels.
5. **A firm that activates with no referral stays unattributed;** a link
   clicked after activation attributes nothing.
6. **Disputes settle from the ledger alone:** the stamp is the proof.

The built engine is checked against every line; gaps are reported, not
assumed.
