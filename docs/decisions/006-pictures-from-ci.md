# 006: Pictures of screens are drawn by CI only

**Date:** 25 December 2026

## Why

Two computers draw letters differently. Pictures from a laptop fail everywhere else.

## What we do

CI draws them. Whoever changed the look downloads them, looks at each one and commits them with `scripts/save-looks.mjs` ([LOOKS.md](../LOOKS.md)).

## What it costs

A change to a screen needs a second round of CI, and a small shift in the page redraws many pictures.
