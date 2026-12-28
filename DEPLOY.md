# Deploy from the claude.ai chat

When the user says "deploy" in the "Landing page recreation" chat, do this with
the GitHub connector on `chuoru/rikyuu_landing_page`.

1. Work out which files under the artifact's `project/` changed since the last
   deploy. Compare with `design/` on the `publish` branch. If unsure, ask.
2. Push them to the same path under `design/` on the `publish` branch, in one
   commit. `project/Blog.dc.html` goes to `design/Blog.dc.html`.
3. Copy each file exactly. Do not rename links, reformat or fix anything. The
   workflow does the renaming.
4. Never push to `html` or `main`.
5. Report the result of the "Publish design" run at
   <https://github.com/chuoru/rikyuu_landing_page/actions>. If you cannot read
   workflow runs, give the user that link. A failed run changes nothing on the
   site, and its log lists each missing file or broken link.

## Files the chat cannot send

The connector writes text only.

- **Images.** Ask the user to upload them on github.com to the `publish` branch,
  under `design/uploads/` or `design/assets/`, before pushing the pages.
- **Changed images need a new name.** Browsers keep an image for up to 7 days,
  so reusing a name shows visitors the old picture. Add a version suffix, such as
  `cafe-v2.png`, and update every page that uses it.
- **Videos.** They are not in git. The user copies them to the server with `scp`.
- **`.image-slots.state.json`.** Too large to retype. Use a normal image file in
  `uploads/` instead of a new drag-and-drop slot.

## Good to know

Every run applies all of `design/` on top of `html`. An edit made directly to a
page on `html` is overwritten by the next deploy unless `design/` has it too.

A new page needs one line in the `PAGES` table of `scripts/publish-design.mjs`.
