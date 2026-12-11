# 212. Search terms and NAICS codes on candidates and companies (Sharath, 2026-12-11)

Sharath asked: "Do you have search terms field where candidate can load or we use ai to identify NAICS codes", then: "Also companies to have it as well."

- **Search terms.** A candidate's profile carries her own search terms (tools, domains, past job titles); the firm may add its own, kept apart from hers. A company record carries search terms too. Matching and search read them.
- **NAICS codes** (the US industry classification) on candidates (industries she has worked in), companies (what the firm does) and jobs (the industry experience asked for).
- **AI suggests, a person confirms.** The model reads her work history, or a company's record, and suggests codes; each is confirmed on a card before it is written (the standing rule for a model's reading). Her own paper is read only on her yes; Lane C reaches no model.
- A job's NAICS code matches candidates who hold it; the public-sector and supplier-diversity plugin reads a firm's codes.
- **When:** after tonight's deploy (decisions 210 and 211), as the first build of the next cut; the release scope stays frozen otherwise.

## Correction (Sharath, 2026-12-11): NAICS by the nature of the work
"NAICS codes by nature of work - I personally working healthcare, but I am specialized in [SAP] and ERP site."
- A NAICS code names the **nature of the work** a person or firm does, not the industry of the client served. An ERP consultant on a hospital project carries the code for computer systems design and consulting work, not a hospital code.
- **Industries served** is a separate field (healthcare, banking and so on): where she did the work, apart from what the work is.
- Specializations (a named ERP product, a module) stay in skills and search terms, never in the code.
- The same split holds for companies and jobs: the code is the work done; industries served sits beside it.
