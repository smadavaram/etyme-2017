# 206. One door to send papers to an outside professional (Sharath, 2026-12-09)

Sharath: "We would still need to dispatch documents to a third party
background check, also check with lawyers sometimes, accountant or
chartered accountant for the accounting documents."

## The rule

One send door, three kinds of recipient: a screening provider, a lawyer,
an accountant. Built once, on the outbound pack (`lib/outbound-pack`).

- **The package is drawn from the record**, never uploaded fresh. An
  expired paper is never sent (the outbound pack's own rule).
- **Her consent comes first** where the package holds a person's data
  (a background check needs her signed authorization on file).
- **Masked by default.** A tax ID, bank details or SSN goes only after
  the Owner's reveal, inside the window she grants (decision 99).
  Lane C data reaches no model on the way.
- **The recipient gets an expiring link by email**, never a seat. The
  link is never shown, copied or logged. No email can leave, no screen
  says it went (`mailLeaves`).
- **Every send, every open and every download is on the ledger.**
- **The answer comes back onto the record word for word**: the provider's
  verdict with its name, reference and date; the lawyer's or
  accountant's note as an attached document. Etyme renders no verdict
  and gives no legal or tax opinion of its own.
- **Who may send**: HR or the compliance officer for screening and
  legal; Finance or the Owner for accounting papers. The seat that sends
  is the seat that hears the answer.

## Scope

Dec 20 (decision 205): the screening send, since a start waits on it,
and the same door for a lawyer or accountant. A live connection to a
named screening provider's system comes after the release; until then
the package goes by the link and the verdict is typed in from the
provider's report.

## Amendment: immigration attorneys (Sharath, 2026-12-09: "for immigration.")

A fourth recipient on the same door: the firm's immigration attorney.
The package is drawn from the person's record (passport, visa, I-94,
EAD, degrees, the job's title, duties, site and wage) for a petition,
an extension, a transfer, a green card step or a reverification. Sent by
HR or the compliance officer only, the same seats that hold petitions
and public access files (decision 114); never a recruiter. Her yes comes
first. The attorney's filing, receipt notice and approval come back as
papers on her record, with their dates, and an approval's end date feeds
the work authorization reminders. Etyme gives no immigration advice.
