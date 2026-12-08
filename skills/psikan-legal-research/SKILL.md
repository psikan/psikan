---
name: psikan-legal-research
description: Find and verify Israeli case law for a litigant's position through the Psikan (פסיקן) connector - read the pleadings, turn each claim into the rules our side needs, search per rule, read every candidate ruling in its own text, verify every quote, and write a report of verified authorities with quotes, paragraph numbers, strength labels and risks. Use when asked to find rulings that support a position, answer a motion or pleading, or "find case law for" a legal argument (Hebrew requests like "תמצא פסקי דין שתומכים", "סקירה מקיפה של הפסיקה", "תשובה לבקשה לסילוק").
---

# Legal research with Psikan

Psikan (psikan.com) held 1,006,224 documents from Israeli courts as of 2026-11-15. The current total is at https://psikan.com/status. Its connector gives you these tools, all read-only except `share_search`:

- `search(text, claims, court_level, top_k, exclude_doc_ids, max_chars, verify, voice)`: rulings for a legal proposition, each with a grade 0-3, the holding, a reason, the panel (`judges`), how the proceeding ended (`outcome`: the operative part in the court's words, `decided`: the panel's formal line) and up to three verbatim quotes. `claims` runs up to five propositions in one call (one search each). `exclude_doc_ids` leaves out rulings you already have. An answer marked `trimmed` was cut to its usual size from the last rows up (fewer quotes there, no outcome wording): raise `max_chars`, or read that ruling, when you need the rest. `verify` (on by default) reads the first rows against the question: `match.tier` `on_point` means the court states a rule on the asked matter, `possible` that it deals with it, `near` that it is only close; `match.note` says why a mark was lowered. `voice` (on by default) reads who speaks in the passages of the first 10 results and returns only the court's own there (`speaker`: "דברי בית המשפט"); a result with `voice: none` had no such passage. `voice: false` returns the unchecked passages, most of them "לא סווג".
- `lookup(docket)`: a case by its number in any usual spelling (`ע"א 1234/20`, `תלה"מ 7246-04-22`, `תמ"ש (ת"א) 12345/09`, the bare number), with its documents and their `doc_id`. A miss says whether the spelling was not read (`unrecognized_format`) or the archive does not hold the case (`not_in_archive`). Free.
- `ruling(doc_id, offset, length, section, paragraph, judge, part)`: a ruling's summary, holdings, `outcome`, its map (`outline`: the opinions, who wrote each and whether it is the majority or a dissent, the parts, the numbering) and a window of its text. `section: "operative"` or `"end"` reads the result without guessing an offset; `paragraph: 12` goes to the court's paragraph 12 (`judge` or `part` when the count starts again). `next_offset` pages on.
- `find_in_ruling(doc_id, terms)`: where each term appears, how many times, with whole sentences and the place. A count of 0 is the negative check; a `match: "loose"` hit means the words were found in another form ("הערעור נדחה" finds "לדחות את הערעור"). The hits shown come in order of weight: the operative part (`in_operative`) and the court's own words first, then a dissent, a quoted block, and only then a party's claim or the court below.
- `verify_quote(doc_id or docket, quote)`: checks a quote against the ruling: `exact`, `exact_with_omissions`, `partial` (with the `deviations`) or `not_found`, with the court's own wording (`ruling_text`), the place and a citation. By `docket` it reads the case's main document and, when the quote is not there, the case's other documents newest first: `document` names the document the answer stands on (`doc_id`, `type`, `date`), and `main_document` appears when the main document did not hold the quote. Cite the document named in `document`. One ruling read however many documents it checks.
- `verify_quotes(items)`: up to 10 quotes in one call, each item `{doc_id or docket, quote}` (the citations of a brief). `results` holds, per item in order, exactly what `verify_quote` answers for it, or `error` with the refusal it would have met; one failed item does not stop the others. `matches` counts the outcomes. Each item counts as one ruling read, as a single call does (a ruling already read today is free).
- `cited_by(doc_id or docket, court_level, limit, offset, paragraph)`: the later rulings that cite a case, newest first, each with the sentence the citation supports; `later_proceedings` lists later documents that name the case in their header (a possible appeal or further hearing); `paragraph` keeps only citations that point to that paragraph. Free.
- `coverage(court_level, year)`: how many documents the archive holds per court and year. Free.
- `usage()`: what the account has left. Every answer also carries `usage`: `this_call` (what that call took: `searches`, `new_rulings`), the month's and today's totals, and `answer_footer`.
- `share_search(text, title, court_level, top_k)`: only when the user asks to share results. Runs one search (one from the quota) and makes a link anyone can open (`url`, psikan.com/s/...) to the question and the rulings found, with the court's quotes. `title` is the question as the link shows it: write the legal question without names or personal details, and tell the user the link is open to anyone who has it. A plain `search` shares and keeps nothing.

Every passage a tool returns carries its place, and you must carry it into what you write:

- `paragraph` is the court's own number. With `judge` and `opinion` it is that judge's paragraph: numbers start again in every opinion, so "פס' 4" alone is not a citation when a ruling has several opinions. With `section` the ruling counts each part anew ("פס' 4 בפרק דיון והכרעה").
- `paragraph_internal` and `page` appear when the court did not number its paragraphs. `paragraph_internal` is Psikan's count: never write it as a paragraph number. Cite by `page` if there is one, else without a pinpoint.
- `opinion` says "דעת מיעוט" for a dissent. A dissent is not the ruling's holding: cite it only as a dissent.
- `speaker` says who is talking when the text itself shows it: "טענת צד", "ערכאה קודמת", "דעת מיעוט", "ציטוט ממקור אחר", "תיאור קביעה של שופט אחר". "לא סווג" means nobody checked: read the passage before you attribute it to the court.
- `quoted_from` means the passage is copied from another ruling: cite that ruling (its `cite` is given), and say that the later ruling adopted it.
- `cite` is a ready citation in the usual form; use it as written.

Each search takes one from the user's monthly Psikan quota, and each new ruling read takes one from a daily cap. Everything the tools return also counts against the user's Claude usage. A thorough research round is about 20-35 searches and 30-50 rulings.

## 0. Budget first

- Call `usage` before starting. Tell the user how many searches and ruling reads are left, and how many this research needs.
- If fewer are left than needed, say so and agree on priorities before you search (the strongest claims first).
- End **every** reply in which you called Psikan with one line: the last call's `usage.answer_footer`, with `<N>` = the sum of `this_call.searches` and `<M>` = the sum of `this_call.new_rulings` over this reply's calls. For example: "שימוש בפסיקן בתשובה זו: 4 חיפושים מורכבים, 8 פסקי דין. החודש: 380 מתוך 2,000 חיפושים מורכבים (נותרו 1,620)." Never present the month's total as this reply's.
- Say so as well whenever the month's searches left drop below 20%.

## 1. Read the pleadings and list what must be answered

- Read every document the user gives: the other side's motion, our pleading, our reply. Extract the other side's claims one by one, and the doctrines each rests on (e.g. res judicata, issue estoppel, cause estoppel, splitting of remedies, lack of a cause of action).
- From our documents take the facts the other side cannot deny, and anything the other side said earlier that contradicts its claim now (judicial estoppel).
- Note the dates. Events after an earlier proceeding may be a separate cause of action.
- Privacy: never put a client's name, ID number or identifying details into a search. Search for the rule, not the people.

## 2. Write the rules, not the claims

For every claim, write the positive rule our side needs, in the words a court would use, in Hebrew. Write it at three levels and search each separately (joined into one search, they rank for none):

1. The doctrine in general terms, with no facts and no area of law. This finds the leading Supreme Court rulings. Example: "השתק עילה אינו חל כאשר בהליך הקודם לא ניתן היה לתבוע את הסעד הכספי בשל אופי ההליך או מגבלת סמכות".
2. The rule in our area of law.
3. The exception, or the application on facts like ours.

Phrase each one as the rule that defeats the other side's claim, not as "the claim is wrong": a negation brings back the same rulings as the claim itself.

## 3. Search

- `search` each phrasing with `top_k` 10 and read every row: a useful ruling often sits in place 6-8 with a grade of 1-2.
- Search each claim once as a neutral question too ("האם ...?"): it surfaces what rule-worded searches hide.
- Prefer rows marked `on_point`. A `notice` saying none deal with the matter is a finding: rephrase once (more general), and if it holds, say "no direct holding was found" and argue from analogy, out loud.
- `lookup` every docket either side cites, and check what those rulings really hold: they often state an exception that helps us.
- Several propositions at once: pass them as `claims` (each counts as one search). In a second round pass the `doc_id`s you already hold as `exclude_doc_ids`, so the quota buys only new rulings.
- To answer the other side's claim, search the rule that defeats it (there is no "opposing" switch: measured, it did not find rejecting rulings better than a well-worded counter-rule).

## 4. A second round

- Search again from what the first round found. A proviso in one ruling becomes the next query; a rule you had not thought of becomes its own query.

## 5. Read every candidate in its own text

For each ruling you intend to cite:
- Read its `outline` and `outcome` first (`ruling` with `section: "outline"`): who wrote the lead opinion, who dissented, and how the proceeding ended. A rule stated in an appeal that was dismissed on another ground, or by a dissenting judge, must be presented as such.
- `verify_quote` every quote you will use (several at once: `verify_quotes`). Use only `exact` or `exact_with_omissions`; for `partial`, replace your wording with `ruling_text`. Then `ruling` with `paragraph` (and `judge`) to read about a page around it: the decisive paragraph is often next to the quoted one.
- Quote only what is in the ruling's text, verbatim, with the `cite` the tool gives. Never quote a summary, a holding line or a reason written by the search: those are paraphrases.
- Note who speaks (`speaker`, `opinion`, `quoted_from`). A paragraph that reports the lower court or a party's claim is not the court's holding. A decision denying leave to appeal is not an affirmation of every word below.
- Run the negative check with `find_in_ruling` and the doctrine's name: a ruling that never writes "מעשה בית דין" shows practice, not a holding on res judicata. Say which it is.
- For every leading authority call `cited_by`: check `later_proceedings` (was it appealed, was a further hearing held) and how recent rulings describe it. Say what you found, and say when nothing was checked.

## 6. Label and write

Label every authority:
- **ישיר:** the court states the rule we need, on our matter.
- **היקש:** the same rule in another area of law.
- **רקע / נוהג:** the court did what we need without ruling on the objection.
- **נגדנו:** read it anyway, and answer it.

Write the report in Hebrew:
1. **שורה תחתונה:** what is directly supported, what rests on analogy, what is missing.
2. **One section per proposition.** Per authority: the citation (`cite`), the court, the Psikan link (`url`), the verbatim quote, the result of the proceeding, whose opinion the quote is from when the ruling has several, and one line on how it applies to our facts, with the caveat where there is one.
3. **What the other side will use:** the opposing rulings with their quotes, and our distinction.
4. **Method and limits:** what was searched, what was not verified, what was not found.
5. **Psikan usage:** the closing line above (this research's searches and new rulings, the month's used and left).

End with: "זה מיפוי מחקרי ולא ייעוץ משפטי. יש לבדוק את מספרי הפסקאות מול המקור לפני הגשה."
