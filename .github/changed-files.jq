# The changed files of a pull request, one a line. Used by the description job.
# src/index.css holds more than the look people know the game by, so it only counts when a font or a main colour changed.
.[] | .filename, (.previous_filename // empty),
  (select(.filename == "src/index.css" and ((.patch // "") | test("(^|\n)[-+][^\n]*(@fontsource|--font-|--(felt|rail|card|primary|background)(-dark|-ink|-foreground)?:)")))
    | "src/index.css (fonts or main colours)")
