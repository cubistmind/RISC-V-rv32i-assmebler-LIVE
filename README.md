# RV32I Assembler Web

A static browser version of the uploaded RV32I C assembler. The interface follows the supplied Windows GUI recording, and the encoder implements the instruction forms present in `RV32I-ASSEMBLER.c`.

## Run locally

Open `index.html` in a modern browser. No build step or server is required.

## Publish with GitHub Pages

1. Create a GitHub repository and upload `index.html`, `style.css`, and `assembler.js` to its root.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Select the `main` branch and `/ (root)`, then save.
5. Wait for GitHub Pages to publish the site.

## Notes

- The browser implementation is a port of the uploaded C assembler's instruction encodings; it does not execute the Windows EXE.
- The source C file currently implements the instructions represented in `assembler.js`. Instructions not implemented in that C source remain unsupported here.
- Input syntax accepts comma-separated operands, for example `add,x3,x2,x1` or `add x3, x2, x1`.
- Branch and jump operands are byte offsets, matching the C source.
