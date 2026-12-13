---
title: Upload decks
sidebar:
  order: 1
---

![A PowerPoint file is dropped on the deck list; a progress box shows, then the new card gets a picture of slide 1](/deckview/clips/upload.webp)

- Accepted files: `.html` (or `.htm`), `.zip`, `.pptx` and `.pdf`, up to 25 MB. Old
  `.ppt` files are refused: save them as `.pptx` first.
- A website `.zip` needs `index.html` at the top, or in one folder at the top. Any `.zip`
  can hold at most 2,000 files and 100 MB unpacked. Paths with `..`, absolute paths,
  backslashes, symlinks and password-protected files are refused. `__MACOSX/`,
  `.DS_Store`, `Thumbs.db` and `desktop.ini` are skipped.
- A `.zip` with only `.jpg`, `.png`, `.webp` or `.gif` pictures (in any folders) is a photo
  deck: one picture per slide, in file-name order (`Slide2` before `Slide10`). Pictures
  picked or dropped together become one photo deck the same way. A photo deck takes
  `.pptx`, `.pdf` and picture versions.
- Each version lives in `<DATA_DIR>/decks/<deckId>/v<n>/`: the file as uploaded
  (`original.<ending>`), plus the site to show (`site/`) for HTML and ZIP decks, the
  slides as a PDF (`render/deck.pdf`) for PowerPoint and PDF decks, or the pictures as
  `slides/0001.<ext>`, … for photo decks. For a PDF it is a hard link to the original.
- A `.pptx` is turned into a PDF at upload. If that fails or takes more than 60 s, the
  upload is refused.
- A `.pdf` is shown as it is. A PDF that needs a password to open, or that is damaged,
  is refused. A `.pdf` and a `.pptx` can be versions of the same deck.
- An upload is built in `<DATA_DIR>/tmp/` first. That folder is emptied at start.
