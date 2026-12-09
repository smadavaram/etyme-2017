# 204. A setup advisor recommends each company setting (Sharath, 2026-12-09)

Sharath: "Claude api calls to help with recommendations while the company
is setup."

Settled by the lead on the existing rules (setup is a conversation, each
change a card with a yes; rules first, the model second; the model
boundary; one routing layer):
- While an Owner or Admin sets up, each setting of decision 203 (and the
  rest of the checklist) is offered as a card: a recommended value, Yes or
  Not now, and "Why" underneath.
- Rules first: the recommendation is worked out from the company's own
  record where it can be (one-person firm, outside payroll provider, has an
  ERP connected, pay schedule, states worked in). Those cost nothing and
  work with the model off.
- The model second, through the one gateway, only where the company turned
  the model on: it reads what the person typed in their own words ("we pay
  on the 15th through our payroll provider"), proposes the values, and
  writes the "Why" in plain English. Masked before it leaves, logged,
  metered, never retained. Its reading is a suggestion on a card; nothing is
  saved without the person's yes.
- Never recommended or touched by the advisor: bank details, the domain
  claim, the company type, a role the role table does not hold.
- Model calls need the model keys the owner pastes on the host; until
  then the advisor runs on rules alone and says so in a sentence.
- Dec 20: the rules-first cards for the settings in 203, so the two
  tenants' operators get them in the Dec 14-19 training. The model's half
  follows once the keys are in.
