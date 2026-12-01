# Fonts

The design uses three typefaces, all under the SIL Open Font License:

| File in this folder     | Family             | Used for        | Source (github.com/google/fonts)                  |
|-------------------------|--------------------|-----------------|---------------------------------------------------|
| `CormorantGaramond.ttf` | Cormorant Garamond | Headlines       | `ofl/cormorantgaramond/CormorantGaramond[wght].ttf` |
| `Jost.ttf`              | Jost               | Text            | `ofl/jost/Jost[wght].ttf`                         |
| `Wittgenstein.ttf`      | Wittgenstein       | Spaced capitals | `ofl/wittgenstein/Wittgenstein[wght].ttf`         |

The files are **not in the repository**. Fetch them once:

```sh
cd native/appletv
./fetch-fonts.sh
```

Then build again. Nothing else is needed:

- The build phase "Copy fonts (when present)" copies each file that exists into the app
  and prints a warning for each one that is missing.
- `Info.plist` already lists the three names under `UIAppFonts`.
- `VAFont` in `VillaAmanoTV/Theme.swift` looks the families up by name ("Cormorant Garamond",
  "Jost", "Wittgenstein"). When a family is missing it uses the system serif (headlines and
  capitals) or the system font (text), so the app builds and runs without the files.

If you add the files by hand, keep exactly these three file names. The `.ttf` files are
git-ignored (`native/appletv/.gitignore`); remove that line if you prefer to commit them.
