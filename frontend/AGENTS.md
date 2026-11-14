# WSON frontend invariants

- Preserve the original UI brand colors in `src/design/tokens.ts` (`brand`). See `../docs/WSON_BRAND.md` for exact historical sources. Do not replace teal with purple or any other hue during UX work. A brand change requires an explicit owner request; keep the brand regression tests.
- Keep light/dark layouts and typography independent from immutable brand values. Use semantic tokens for accessible text/controls; do not derive a new UI palette from the app artwork.
- Home must not contain the removed “Campus & local +” panel or its spacing. Campus/local flows remain in Explore/Community.
- Use the shared AccountCategoryIcon for category identity. Keep screen-reader category names. Categories must never grant or imply verification; checkmarks remain controlled by the backend verification flag.
