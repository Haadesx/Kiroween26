# Public evidence that keyboard traps and invisible focus are real

TabQuest is a bounded keyboard audit: it drives a real browser with Tab, Shift+Tab, Enter, Space and Escape and reports
`trap`, `blocked`, `intentional-loop`, `completed`, `focus-lost` and invisible focus indicators. This file collects
**primary sources that show the problem is real and that automated scanners do not catch it** — not reproductions of
any site. Nothing here is a claim about a site we tested: we did not run the explorer against any third party.

Collected **3 December 2026**. Method: every page below was fetched over HTTPS on that date and the wording checked in
the page itself; the quote column holds the exact text, cut to one short sentence or list item. Where a date could not
be established from the page or its publisher metadata, it says **unverified**. Nothing here is inferred from memory.

Four of the sources in section A are published by the same organisation (the UK Government Digital Service, GDS) about
different services; they are listed separately because each is a separate published page.

---

## A. Public organisations that declare a keyboard failure on their own service

These are accessibility statements — pages a public body is legally required to publish under the UK
Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 — in which the
organisation names its own WCAG failure. They are the strongest kind of evidence available publicly: the organisation
itself says keyboard users cannot do the thing. The duty to publish, and the fact that the Central Digital and Data
Office publishes a notice when a statement is missing or incorrect, is set out in
<https://www.gov.uk/guidance/accessibility-requirements-for-public-sector-websites-and-apps>.

| Organisation and page                                                 | What it admits                                                                                                                                                                                                                                                                                                                                   | Source                                                                    | Date                                                                                                                                                                                                         | Quote                                                                                                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GDS — **GOV.UK One Login app: accessibility statement**               | Names **2.1.2 No Keyboard Trap** as a failure: with an external keyboard a user cannot scroll the whole document preview. The same page separately lists 1.4.11 Non-text contrast because focus may not be visible for dark-mode users on an external keyboard, and 2.1.1 Keyboard for a carousel that standard keyboard shortcuts cannot close. | <https://www.gov.uk/guidance/govuk-one-login-app-accessibility-statement> | page updated **12 Nov 2026** (first published 9 Jun 2025, per gov.uk content API)                                                                                                                            | “2.1.2 No Keyboard Trap (Level A) - external keyboard users cannot scroll to see the entire preview of the document they’re adding to the app”              |
| GDS — **GOV.UK One Login: accessibility statement** (webchat section) | Names **2.1.2 No keyboard trap** for the webchat: focus may not reach the question-and-answer section and can disappear.                                                                                                                                                                                                                         | <https://www.gov.uk/guidance/govuk-one-login-accessibility-statement>     | **partly unverified**: gov.uk metadata says Published 14 July 2021, but the text refers to WCAG 2.2 and the content API’s `updated_at` is 9 Sep 2026, so the date that sentence was added is not established | “If you are using an external keyboard on mobile devices, the keyboard focus may not reach the question and answer section and could disappear completely.” |
| GDS — **Accessibility statement for www.gov.uk**                      | Admits keyboard-only users cannot reach hidden table content, failing 2.1.1 Keyboard.                                                                                                                                                                                                                                                            | <https://www.gov.uk/help/accessibility-statement>                         | page updated **29 Jan 2026** (first published 23 Sep 2019, per gov.uk content API)                                                                                                                           | “If a table is too wide to fit on the screen, the hidden information cannot be reached with a keyboard.”                                                    |
| GDS — **Accessibility statement for the GOV.UK app**                  | Admits parts of the app cannot be reached with an external keyboard; separately lists 2.4.7 Focus Visible (hard to see what is focused) and 2.4.3 Focus Order.                                                                                                                                                                                   | <https://www.gov.uk/guidance/accessibility-statement-for-the-govuk-app>   | page updated **10 Sep 2026** (first published 18 Mar 2025, per gov.uk content API)                                                                                                                           | “parts of the app cannot be easily navigated with an external keyboard, preventing some users from accessing all content or selecting links”                |

What this establishes: keyboard barriers are not hypothetical. A national digital government publishes statements in
which its own sign-in service fails **2.1.2 No Keyboard Trap**, and in which focus is not visible for keyboard users.
The invisible focus matches TabQuest's invisible-focus finding. The two 2.1.2 failures do not match its `trap` verdict:
they describe a document preview the keyboard cannot scroll and a webchat that focus may never reach, not a ring that
focus cannot leave. The evidence for TabQuest's `trap` behaviour is the Monaco and CodeMirror 5 reproductions in this
folder, not these statements.

What it does **not** establish: these statements are self-assessment of UK public services, two of them mobile apps with
an external keyboard. None of them is a shop, and none is a site we audited. They are evidence that the class of bug
exists and is admitted in public, not evidence about any particular page.

---

## B. Regulator and legal actions that make keyboard access a duty

| Who                                                                                                                                                                         | What it does                                                                                                                                                                                                                                                                                                          | Source                                                                                                                            | Date                                                                                                                  | Quote                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| US Department of Justice                                                                                                                                                    | Title II web rule: state and local government web content and mobile apps must meet **WCAG 2.1 Level AA** (which contains 2.1.2 No Keyboard Trap). Compliance dates extended by an interim final rule to 26 Apr 2027 / 26 Apr 2028 depending on population. The fact sheet’s own example is about **buying tickets**. | <https://www.ada.gov/resources/2024-03-08-web-rule/>                                                                              | fact sheet dated **8 Apr 2024** (rule published 24 Apr 2024; interim final rule 20 Apr 2026, both stated on the page) | “If a person’s disability stops them from accessing a county’s mobile app that meets WCAG 2.1, Level AA to buy tickets to the county’s annual fair, the county needs to provide an alternative way for the person to purchase tickets.”       |
| GDS (monitoring body) and the Equality and Human Rights Commission (enforcement) — **Accessibility monitoring of public sector websites and mobile apps from 2022 to 2024** | The UK’s statutory monitoring programme. It found **26,171** issues; **2.1.1 Keyboard** was the third most common criterion at **10.8%** of issues; **3,693** issues were still unfixed at retest. Enforcement sits with the EHRC and ECNI.                                                                           | <https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024> | published **17 Dec 2024** (gov.uk content API)                                                                        | “Enforcement of the accessibility regulations by the Equality and Human Rights Commission (EHRC) and Equality Commission for Northern Ireland (ECNI) contributes to further accessibility issues being fixed by public sector organisations.” |
| GDS — **Accessibility monitoring of public sector websites and mobile apps from 2022 to 2024**, section 4.2 (simplified tests) | Sample size of the simplified monitoring pass: it covered **1,151 websites**, and the programme found **26,171 issues** in total. | <https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024> | published **17 Dec 2024**; figures checked **4 Dec 2026** | No sentence quoted: sample size and issue total read from section 4.2. |
| GDS — **Accessibility monitoring …**, section 4.2, issue frequencies | **2.4.7 Focus Visible** was the most common issue found, at **13.3%** of issues; **2.1.1 Keyboard** was the third most common at **10.8%** of issues. | <https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024> | published **17 Dec 2024**; figures checked **4 Dec 2026** | No sentence quoted: percentages read from the issue-frequency table in section 4.2. |
| GDS — **Accessibility monitoring …**, section 4.2, “Percentage of websites” table | Share of the websites tested that failed each criterion: **2.1.1 Keyboard 63.6%**, **2.4.7 Focus Visible 76.3%**. | <https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024> | published **17 Dec 2024**; figures checked **4 Dec 2026** | No sentence quoted: values read from the report’s “Percentage of websites” table. |

### The honest gap: no court case verified

I could **not** verify a court judgment where _keyboard-only_ access to buying or booking was the deciding issue, so this
file claims none. What was checked:

- a full-text search of CourtListener for the phrase `keyboard trap` (3 Dec 2026) returned **no opinions**; the same
  search for `"keyboard accessible" website` returned one unrelated 2021 district-court case;
- the well-known US ADA website cases in the secondary literature are about screen-reader and alt-text access, not
  about a keyboard trap, and their primary records could not be fetched in this session — **not used here**.

So section B rests on a regulator’s published rule and a regulator’s published monitoring statistics, both primary.
Anyone repeating a court case as TabQuest evidence should fetch the record first; this file does not supply one.

---

## C. Automated scanners cannot detect this

| Claim                                                                                                                                                                                                      | Source                                                                                                                                | Date                                                                             | Quote / observed value                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **axe-core has no rule for 2.1.2 No Keyboard Trap**, and none for 2.4.7 Focus Visible or 2.4.3 Focus Order either.                                                                                         | axe-core rule list, [`doc/rule-descriptions.md`](https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md)         | read at commit `b1f3ffc` (2 Dec 2026); latest release **v4.14.1** of 16 Nov 2026 | **105** rules are listed (105 table rows, and 105 distinct Deque rule links); the number of them carrying tag `wcag212` is **0** (`wcag247` = 0, `wcag243` = 0, `wcag211` = 3). Reproduce with the commands at the end of this file.                                                                                                                                                 |
| Even in principle, some checks are manual.                                                                                                                                                                 | W3C WAI, _Selecting Web Accessibility Evaluation Tools_                                                                               | page states **Updated 13 May 2024**                                              | “Some accessibility checks just cannot be automated and require manual intervention.”                                                                                                                                                                                                                                                                                                |
| The UK’s own monitoring body tests 2.1.2 by hand, tabbing the page, because automated tests do not find these barriers. Its methodology document also puts automated coverage at roughly 30–40% of issues. | GDS, _Accessibility monitoring of public sector websites and mobile apps from 2022 to 2024_, its “how we test” section and appendix C | published **17 Dec 2024**                                                        | “We then carry out manual tests for some of the most common barriers to users with accessibility needs that are not likely to be found by automated tests.” (The same page lists the manual keyboard pass as: navigate to all links without a mouse — 2.1.1; no keyboard traps — 2.1.2; visible focus — 2.4.7; logical focus order — 2.4.3; no unexpected actions on focus — 3.1.2.) |

Consequence for the product story, stated carefully: an axe-clean page says nothing about whether a keyboard user can
finish a purchase. That is not a claim that axe is bad — it is that the rule list contains no rule for these criteria,
by the axe-core project’s own published list.

---

## D. What the standard calls a trap — and why an escaping dialog is not one

TabQuest distinguishes a `trap` from an `intentional-loop`. That distinction is not invented; it is the standard’s.

| Source                                                                                                                                                                 | Date                                                                                                          | Quote                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| W3C, _Understanding Success Criterion 2.1.2: No Keyboard Trap_ (WCAG 2.1 Understanding document) — <https://www.w3.org/WAI/WCAG21/Understanding/no-keyboard-trap.html> | undated page; fetched 3 Dec 2026. Part of the WCAG 2.1 supporting documents (W3C Recommendation, 5 June 2018) | “This does not fail the requirements of this criterion, as long as the user knows how to "untrap" the focus and leave that component.” |

The same page also calls Escape a commonly used "standard exit method", which is why TabQuest treats an Escape that
leaves the ring as an exit and not as a trap — and why a loop whose only exit is Escape is reported as
`intentional-loop`.

---

## E. Mapping: which finding each source supports

| TabQuest finding                       | Supported by                                                                                                               | Strength                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `trap`                                 | The Monaco and CodeMirror 5 reproductions in this folder (`trap` before the documented fix, `completed` after)             | reproduced and recorded here                                             |
| keyboard barriers in general           | A (both GOV.UK One Login statements name 2.1.2; neither describes a focus loop)                                            | admitted by the organisation, not a `trap` as TabQuest defines it        |
| invisible focus ring                   | A (One Login app 1.4.11 dark-mode focus; GOV.UK app 2.4.7) and C (axe has no `wcag247` rule)                               | admitted by the organisation, invisible to scanners                      |
| `blocked` / unreachable goal           | A (www.gov.uk: table content cannot be reached with a keyboard; GOV.UK app: parts not reachable with an external keyboard) | admitted by the organisation                                             |
| why a modal loop is `intentional-loop` | D (W3C Understanding 2.1.2)                                                                                                | W3C explanation (Understanding documents are informative, not normative) |
| why a green scan means little          | C (axe rule list, W3C, GDS methodology)                                                                                    | primary, reproducible counts                                             |

**What this file does not prove.** (1) It does not show TabQuest reporting any finding on a real third-party site: we
did not run it there, by design — the explorer presses Enter and could submit a form. (2) The two 2.1.2 statements describe
a native app's document preview and a browser webchat, both used with an external keyboard on a mobile device, so they
are near-misses for a web shop rather than one-to-one. (3) The
plainest 2.1.2 pattern in section A — a scrollable document preview that keyboard focus never enters, so it cannot be
scrolled — is a _reachability_ failure, not a focus ring. TabQuest’s trap verdict is about a ring focus cannot leave, so
it is **unverified** whether TabQuest would report that pattern at all; the honest expectation is that it would not, and
a reproduction was not built here.

---

## How to re-check every number in this file

Run on 3 Dec 2026; output as shown.

```console
$ curl -sL https://raw.githubusercontent.com/dequelabs/axe-core/develop/doc/rule-descriptions.md -o axe-rules.md
$ grep -c '^| \[' axe-rules.md
105
$ grep -o 'dequeuniversity.com/rules/axe/[0-9.]*/[a-z0-9-]*' axe-rules.md | sort -u | wc -l
     105
$ for t in wcag212 wcag247 wcag243 wcag211; do printf '%s: ' "$t"; grep -c "$t" axe-rules.md; done
wcag212: 0
wcag247: 0
wcag243: 0
wcag211: 3
$ curl -s https://api.github.com/repos/dequelabs/axe-core/releases/latest | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["tag_name"],d["published_at"])'
v4.14.1 2026-11-16T11:52:32Z
$ curl -s https://api.github.com/repos/dequelabs/axe-core/commits/develop | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["sha"],d["commit"]["committer"]["date"])'
b1f3ffcbcbb229a1d25d3a1e00c43b3dc0a08d9f 2026-12-02T15:57:25Z
```

Dates for the gov.uk pages were read from the publisher’s own content API, not from a search result. The three columns
are `first_published_at`, `public_updated_at`, `updated_at`:

```console
$ for p in guidance/govuk-one-login-app-accessibility-statement guidance/govuk-one-login-accessibility-statement \
    help/accessibility-statement guidance/accessibility-statement-for-the-govuk-app \
    government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024; do
    printf '%s -> ' "$p"; curl -s "https://www.gov.uk/api/content/$p" \
      | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["first_published_at"][:10], d["public_updated_at"][:10], d["updated_at"][:10])'
  done
guidance/govuk-one-login-app-accessibility-statement -> 2025-06-09 2026-11-12 2026-11-12
guidance/govuk-one-login-accessibility-statement -> 2021-07-14 2021-07-14 2026-09-09
help/accessibility-statement -> 2019-09-23 2026-01-29 2026-09-09
guidance/accessibility-statement-for-the-govuk-app -> 2025-03-18 2026-09-10 2026-09-10
government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024 -> 2024-12-17 2024-12-17 2026-09-09
```

`updated_at` moves on any republication, which is why the One Login webchat statement is marked partly unverified: its
`public_updated_at` still reads 2021-07-14 while its `updated_at` reads 2026-09-09 and its text refers to WCAG 2.2.

No page in this directory is a copy of another site, and no third-party site was loaded by TabQuest or any browser
automation while collecting this. Only text was fetched, with `curl`.
