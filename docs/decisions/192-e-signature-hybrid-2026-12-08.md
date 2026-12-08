# 192. E-signature is a hybrid, chosen by each company (Sharath, 2026-12-08)

Sharath: "No, it has to be hybrid. Some people might say, 'Oh, I'll use
eTime's manual way of signing with some encryption code or some. You can
use open source or things like that.' And some people would, especially
clients, would say, 'I'll use the e-signature solution that the whole
company uses.'"

Replaces this record's first text (a fixed split by document type).

- **Each company chooses how its documents are signed**: Etyme's own
  signing, or the e-signature app the company already uses. A company
  sets a default and may choose per document type. Contracts included.
- **Etyme's own signing** is tamper-evident: the signed file is
  fingerprinted and sealed with a digital signature using proven open
  source, and the record holds consent to sign electronically, intent,
  the signed-in identity, the time, a copy the person keeps, and a
  ledger row. Etyme does not invent its own cryptography.
- **The company's own app** is a connector in Settings › Integrations;
  the signed result and its status come back to the record.
- Where two companies sign one document and chose differently, the
  issuing company's choice applies unless the agreement between them
  names one.
- Government forms with their own e-signing rules (the I-9 and similar)
  wait for regulatory to confirm the rule before either path signs them.
- When: after Dec 20. Out of the frozen release.
