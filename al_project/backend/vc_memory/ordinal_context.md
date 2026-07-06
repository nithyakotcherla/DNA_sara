# Ordinal Context — Resolving "First", "Second", "That One", etc.

Load this file whenever the user's utterance contains ordinal or demonstrative language.
Check `getState()` first — never guess from conversation context alone.

---

## Trigger Phrases
first, second, third, fourth, fifth
1st, 2nd, 3rd, 4th, 5th
"the top one", "the bottom one", "the last one", "the middle one"
"the left one", "the right one", "the next one", "the previous one"
"that one", "this one", "the highlighted one", "the selected one", "the other one"

---

## State-Driven Resolution Table

Key state fields:
- `run_id` — `""` = landing page; non-empty = pipeline active
- `l_disease` — `"chagas"` / `"leish"` / `"sleep"` / `null`
- `protein` — selected protein name or `null`
- `current_section` — 1–5 (pipeline sections)
- `n_pockets` — number of pockets (null if task2 not run)
- `selected_pocket` — `"A"`, `"B"`, etc. or null

| Condition | 1st | 2nd | 3rd | 4th | 5th |
|-----------|-----|-----|-----|-----|-----|
| Landing, no disease selected | Chagas | Leishmaniasis | Sleeping Sickness | — | — |
| Landing, Chagas selected, no protein | Cruzain | TcGAPDH | TcTIM | — | — |
| Landing, Leishmaniasis selected, no protein | LmPTR1 | LiDHFR | LiTXNPx | — | — |
| Landing, Sleeping Sickness selected, no protein | TbDHFR | TbPTR1 | TbAK | TbTIM | — |
| Landing, disease+protein both set | AMBIGUOUS → ask clarification | | | | |
| Pipeline, section 1 (Binding Site), pockets exist | Pocket A | Pocket B | Pocket C | Pocket D | Pocket E |
| Pipeline, sections 2–5 | context-dependent → ask clarification | | | | |

---

## Protein Grid Visual Order

### Chagas (3 proteins, left→right in dropdown order)
- Position 1: Cruzain
- Position 2: TcGAPDH
- Position 3: TcTIM

### Leishmaniasis (3 proteins)
- Position 1: LmPTR1
- Position 2: LiDHFR
- Position 3: LiTXNPx

### Sleeping Sickness (4 proteins)
- Position 1: TbDHFR
- Position 2: TbPTR1
- Position 3: TbAK
- Position 4: TbTIM

---

## Resolution Rules

**Rule 1 — Unambiguous:** Exactly one list visible → resolve directly
- No disease → ordinals = disease pills
- Disease set, no protein → ordinals = protein list for that disease
- Section 1 active, pockets returned → ordinals = pocket letters A, B, C…

**Rule 2 — Out of range:** User asks for 4th protein when only 3 exist
→ "Only 3 proteins are available: [list them]. Which did you mean?"

**Rule 3 — Ambiguous:** Multiple lists on screen → ask clarification with chips

**Rule 4 — Demonstratives ("that one", "this one"):**
1. Check last explicitly mentioned item in last 2 exchanges
2. If found → resolve to that item
3. If nothing mentioned → treat as ambiguous, ask

**Rule 5 — "the highlighted one" / "the selected one":**
→ Resolve to `selected_pocket` or `protein` from current state
→ If nothing selected: "Nothing is selected yet — which one did you mean?"

---

## Position Language Quick-Reference

| User says | Resolves to |
|-----------|-------------|
| "the top one" | Position 1 (first in list) |
| "the bottom one" | Last item in visible list |
| "the first one" | Position 1 |
| "the last one" | Last item — check list length from state |
| "the highlighted one" | `selected_pocket` or `protein` from state |
| "the selected one" | Same as "the highlighted one" |
| "that one" | Most recently mentioned item; if none, ask |
| "this one" | Same as "that one" |
| "the other one" | Non-selected item in a 2-item list; ask if 3+ |
