# Project report and presentation

| File | What it is |
|---|---|
| `PrivMeet_Project_Report_Final.pdf` | **The report to hand in** (45 pages), with the improved diagrams and no border on the Abstract page. |
| `PrivMeet_Final_Presentation.pptx` | The final presentation, 15 slides on the college template, built from the report. |
| `site-style/PrivMeet_Site_Style_<Theme>.pptx` | The same 15 slides in the website's PrivMeet style, one file per site theme (13), built by `scripts/site-deck/`. |
| `per-person/PrivMeet_Project_Report_<Name>.pdf` | Four copies of the final report, one per student, whose Certificate names only that student. Built by `build-per-person.ps1` (Windows) or `build-per-person.sh` (Linux). |
| `archive/PrivMeet_Project_Report.pdf` | The first build of the report, kept for comparison. |
| `archive/PrivMeet_Project_Report_improved_diagrams.pdf` | The build with the improved figures, before the final page fixes. |

## Sources

- `main.tex`: the document class, fonts, page layout, header and footer, the TikZ styles of every
  diagram, and the order of the chapters.
- `frontmatter/`: cover, certificate, declaration, acknowledgement, abstract and abbreviations.
- `chapters/`: the eight chapters and the references, one file each.
- `images/`: the college and university logos. The screenshots come from `docs/screenshots/`.

## Building

The report needs **XeLaTeX** (it uses `fontspec`). It is set in Times New Roman where that font is
installed, and in TeX Gyre Termes, a Times clone from TeX Live, otherwise.

```
report/build.sh                                               # Linux, TeX Live
powershell -ExecutionPolicy Bypass -File report\build.ps1     # Windows, MiKTeX
```

Both run three passes so the contents and lists are complete, and leave `main.pdf` (ignored by git).
To hand in a new version, copy it over `PrivMeet_Project_Report_Final.pdf` and commit that.

`build-per-person.ps1` and `build-per-person.sh` build the four per-student copies into `per-person/`, three
passes each; commit them with the final PDF when the report changes.

In TeXstudio, set Options → Configure → Build → Default Compiler to **XeLaTeX**; the default pdfLaTeX
cannot build it.
