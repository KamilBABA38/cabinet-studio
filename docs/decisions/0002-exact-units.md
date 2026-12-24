# 2. Lengths in whole nanometres, money in whole cents

Date: 2026-12-23. Status: accepted.

## Decision

`Length` is an integer number of nanometres and `Money` an integer number of US cents. Both are
distinct TypeScript types, so a plain number cannot be passed by mistake.

## Why

North American cabinets are sized in fractions down to 1/64", while hinges, slides and drilling
patterns are metric. 1/64" is 396,875 nm and 1 mm is 1,000,000 nm, so both are exact. Micrometres or
decimal inches would have to round one of them. Integers also make "touching" and "overlapping"
unambiguous, which floating point does not.

JavaScript integers are exact up to 9,007 km in this unit, so range is not a concern.

## Consequences

- 1/128" and finer are rounded to the nearest nanometre.
- Rotated geometry (angled walls, crown moulding) needs floating point. Compute it from exact inputs,
  compare with an explicit tolerance, and do not store the result.
- A second currency needs a currency tag on `Money`.
