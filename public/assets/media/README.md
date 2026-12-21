# Committed project media

Drop a video or still here and push to `main` — the gallery on the Project page
picks it up on the next load, with no code change.

| File | Where it appears |
| --- | --- |
| `hero.mp4` / `hero.jpg` | Project page hero (video replaces the render) |
| `tour.mp4` | Gallery, first video tile (drone tour of the boulevard) |
| `gallery.mp4` / `gallery.jpg` | Gallery, alongside the developer renders |

Notes

- MP4 (H.264) or WebM for video; JPG/PNG/WebP under 1 MB for stills. Keep clips
  under ~40 MB so the page stays fast on mobile data.
- Anything the team uploads from the browser stays on that machine until it is
  committed here — a static site cannot write to GitHub from the browser.
- The gallery only lists a slot when the file really exists; a missing file is
  ignored, so adding one at a time is safe.
