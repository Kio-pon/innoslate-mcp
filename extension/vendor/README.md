# Libraries that come with the extension

Loaded only when a file is made or read (`overview/office.js`). Nothing here is fetched from the internet, and none of it needs `eval` or a worker.
The files are the published ones, unchanged, except the fonts, which hold fewer characters to stay small.

| File | What it does | Version | Licence | Source |
| --- | --- | --- | --- | --- |
| fflate.min.js | Opens and makes the zip that a .docx or .xlsx is | 0.8.2 | MIT, fflate.LICENSE.txt | https://www.npmjs.com/package/fflate/v/0.8.2 (umd/index.js) |
| pdf-lib.min.js | Makes PDF files | 1.17.1 | MIT, pdf-lib.LICENSE.txt | https://www.npmjs.com/package/pdf-lib/v/1.17.1 (dist/pdf-lib.min.js) |
| fontkit.umd.min.js | Puts our own fonts in the PDF and joins Urdu letters | 1.1.1 | MIT, fontkit.LICENSE.txt | https://www.npmjs.com/package/@pdf-lib/fontkit/v/1.1.1 (dist/fontkit.umd.min.js) |
| fonts/*.ttf | Noto Sans regular and bold (Latin, Greek, Cyrillic), Noto Naskh Arabic (Arabic, Urdu), Noto Sans Math and Symbols2 (signs only) | 2.004, 2.001 | SIL Open Font License 1.1, fonts/OFL.txt | https://github.com/notofonts, taken from the Debian package fonts-noto-core 20201225 |

The fonts were cut down with fonttools 4.60.1, for example:

    pyftsubset NotoSans-Regular.ttf --no-hinting --layout-features=kern,liga,mark,mkmk,ccmp,locl --unicodes="U+0020-02FF,U+0300-036F,U+0370-03FF,U+0400-052F,U+1E00-1EFF,U+2000-20CF,U+2100-214F,U+FB00-FB06,U+FFFD"
