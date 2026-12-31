# How to run ANATOMIA
1. Install Node.js (LTS, version 22 or newer) from https://nodejs.org
2. Unzip `anatomia.zip`. You get one folder, `anatomia`, with both the male and female bodies inside.
3. Open a terminal (Mac: Terminal app; Windows: PowerShell).
4. Go into the folder: type `cd ` (with a space), drag the `anatomia` folder onto the window, press Enter.
5. Install the libraries (first time only, needs internet): `npm install`
6. Start the app: `npm run dev`
7. Open http://localhost:5173 in Chrome. Keep the terminal open while you use it.
8. To stop it, press Ctrl+C in the terminal.

Do not open index.html by double-clicking it; the app only works through the steps above.

Other commands: `npm test` (tests), `npm run build` then `npm run preview` (production version, http://localhost:4173).
The python and model-building scripts in `tools/` are not needed to run the app.

## If something goes wrong
- `npm: command not found` or "not recognized": Node.js is not installed, or the terminal was open before you installed it. Open a new one.
- Windows says running scripts is disabled: use Command Prompt instead of PowerShell.
- "Port 5173 is in use": open the other address the terminal prints.
- Blank 3D view: update Chrome and turn on hardware acceleration in its settings.

## Hosting (put it on the internet)
ANATOMIA is a static site: no server or database. First build it, inside the `anatomia` folder:

    npm install
    npm run build

This creates the `dist` folder. That folder is the whole website.

### Option A: Netlify Drop (easiest)
1. Open https://app.netlify.com/drop
2. Drag the `dist` folder onto the page. You get a `...netlify.app` link.
3. Sign up and claim the site. An unclaimed site is deleted after a short time.
4. To update: build again and drag the new `dist` onto the site's Deploys page.

### Option B: GitHub Pages (good for a portfolio)
1. Create a GitHub repository and push the `anatomia` folder's contents to it (`node_modules` and `dist` are not needed).
2. Run `npm run build`, then `npx gh-pages -d dist --nojekyll` (publishes `dist` to a `gh-pages` branch).
3. In the repository: Settings > Pages > Deploy from a branch > `gh-pages` / root.
The site appears at `https://<username>.github.io/<repository>/`.

### Option C: Vercel
Import the GitHub repository at https://vercel.com/new. Framework: Vite. Build command `npm run build`, output folder `dist`.

### Before you share the link
- Anyone with the link can use it.
- Keep the credit line at the bottom of the page and `docs/ASSETS_AND_LICENSING.md`. The models are CC BY and CC BY-SA, which require credit; changed CC BY-SA models must be shared under the same licence.
- Many female muscles and other parts are adapted from the male model, not scanned from a woman. Say so wherever you present it.
