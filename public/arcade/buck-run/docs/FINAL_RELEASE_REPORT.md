# Final release report — Buck Run: Open Season

Date: 2026-12-20
Release candidate: `buck-run-v1.0.0-rc1`
Release branch: `devin/buck-run-final-release`
Baseline commit before this final pass: `1080863aca58085f4d2d001f09b331f0cf963d1e`
Repository: `Forger-Digital-Solutions/forger-digital-solutions.github.io`

## Release recommendation

**READY FOR OWNER APPROVAL**

This recommendation means the local release candidate is feature-complete, builds successfully, passes the documented automated verification, integrates into the Astro website payload and has no known critical gameplay, rendering, licensing or deployment blocker. It does **not** mean the game is published. Owner review and explicit approval are still required before pushing, opening/merging a pull request or deploying.

Nothing was deployed, pushed, merged into `main` or published during this pass.

## Release artifacts

| Artifact | Location |
| --- | --- |
| Game source | `arcade/buck-run/` |
| Production game build | `arcade/buck-run/dist/` (generated locally; ignored by git) |
| Astro static payload mirror | `public/arcade/buck-run/` |
| Website integration source | `src/components/BuckRunSpotlight.astro`, `src/pages/arcade/`, `src/components/Header.astro`, `src/pages/index.astro` |
| Screenshots | `arcade/buck-run/screenshots/` |
| Press/sponsor kit | `arcade/buck-run/public/press/`, published as `/arcade/buck-run/press/` |
| QA harnesses | `arcade/buck-run/scripts/profile-release.mjs`, `scripts/buck-run-site-qa.mjs` |
| Verification details | `docs/TESTING.md` |
| Development history | `docs/FINAL_DEVELOPMENT_REPORT.md` |
| Fixed-defect evidence | `docs/VERIFIED_FIXES.md` |
| Asset/license manifest | `docs/ASSET_LICENSES.md` |

## Exact verification results

### Game project (`arcade/buck-run/`)

| Check | Result |
| --- | --- |
| `npm run check` | Pass, exit 0 |
| `npm test -- --reporter=dot` | Pass: 4 files, **90 tests**, 0 failed |
| `npm run build` | Pass, exit 0; main JS 168.50 kB / 54.04 kB gzip; CSS 67.57 kB / 17.69 kB gzip; Phaser chunk 1.21 MB / 332.16 kB gzip |
| Playwright matrix | **29 passed, 0 failed, 26 skipped by project design** out of 55 entries across five projects |
| Browser projects | Chromium desktop/mobile, Firefox desktop, WebKit desktop/mobile emulation |
| Fairness sweep | 10,000 seeds passed the documented structural invariants |
| axe-core accessibility scan | **12 final states, 0 violations** |
| Performance profile | 59.95 FPS mean over 20 s gameplay; p95 frame 16.8 ms; 0 long tasks; 0 console/page errors |
| Restart probe | 30 restarts; listener count stable at 109; no runaway DOM growth; heap 7.16 MB → 8.63 MB |
| Game dependency audit | 0 vulnerabilities |

### Website integration (repository root)

Final local root validation after synchronizing the game payload:

| Check | Result |
| --- | --- |
| `npm run validate` | Pass, exit 0 |
| Content/Kayla validation gates | Pass as part of `npm run validate` |
| `astro check` | 0 errors, 0 warnings, 3 pre-existing hints |
| Astro production build | Pass, **72 pages built** |
| Internal-link validation | **8,582 links across 74 pages; 0 broken** |
| Validation-live Vitest target | 1 file / 5 tests passed |
| Full root Vitest suite | **68 files / 1,091 tests passed** |
| Site QA browser harness | Pass, exit 0: homepage art/navigation, `/arcade/` desktop/mobile, static game route refresh/assets/metadata, and press images/layout/report link all loaded with no page errors |

The 3 hints are existing TypeScript deprecation/unused-symbol hints in unrelated site source and are not introduced by Buck Run.

## Exact build commands

From a fresh checkout with Node.js 22 or 24 and npm:

```bash
# game
cd arcade/buck-run
npm ci
npm run check
npm test
npm run build

# synchronize into the Astro payload from the repository root
cd ../..
# copy the contents of arcade/buck-run/dist/ into public/arcade/buck-run/,
# replacing obsolete generated files inside that directory only

# website validation/build
npm ci
npm run validate
npm test -- --reporter=dot
npm run build
node scripts/check-internal-links.mjs
node scripts/buck-run-site-qa.mjs
```

Windows PowerShell synchronization used for this release candidate was equivalent to:

```powershell
robocopy arcade\buck-run\dist public\arcade\buck-run /MIR
```

`/MIR` was deliberately limited to `public/arcade/buck-run/`, which is generated payload space. Do not run it against broader website directories.

## Deployment procedure — owner only after approval

1. Review this report, screenshots, sponsor package and the local diff on `devin/buck-run-final-release`.
2. If approved, push the release branch to GitHub and open a pull request into `main`.
3. Let the existing GitHub Actions pull-request workflow run: dependency security gate, unit/Kayla gates, production build, internal-link validation, secret scan and Playwright browser certification. The Pages deploy job is intentionally skipped for pull requests.
4. Merge only after checks pass and the owner explicitly approves publication.
5. Merging to `main` triggers `.github/workflows/deploy.yml`, which publishes the tested static `dist/` artifact through `actions/deploy-pages@v5` to the existing GitHub Pages/custom-domain setup. No DNS changes are part of this release.
6. After deployment, verify the live HTTPS routes:
   - `https://forgerdigitalsolutions.com/`
   - `https://forgerdigitalsolutions.com/arcade/`
   - `https://forgerdigitalsolutions.com/arcade/buck-run/`
   - `https://forgerdigitalsolutions.com/arcade/buck-run/press/`
   - `https://forgerdigitalsolutions.com/arcade/buck-run/og-image.png`
   - `https://forgerdigitalsolutions.com/arcade/buck-run/site.webmanifest`
7. On the live URL, verify first load, refresh/direct access, keyboard play, touch play on a real phone, mute/volume, Daily Challenge, share action, press images, no console errors and a social preview.

The Cloudflare Kayla Worker is unrelated to Buck Run and was not modified or deployed in this pass. Do not run `npm run kayla:deploy` as part of this game release unless the owner separately approves a Worker deployment.

## Rollback procedure

If Buck Run causes a website regression after deployment, use the repository's existing audited rollback path:

```bash
git checkout main
git pull origin main
git revert -m 1 <merge-commit-sha>
git push origin main
```

GitHub Actions will rebuild and redeploy the reverted static site through the normal gated workflow. For a narrower manual rollback before merge, remove/revert only:

- `public/arcade/buck-run/`
- `arcade/buck-run/`
- `src/components/BuckRunSpotlight.astro`
- `src/pages/arcade/`
- the Buck Run links/blocks in `src/components/Header.astro` and `src/pages/index.astro`
- `scripts/buck-run-site-qa.mjs`

A full Git revert is preferable because it preserves the audit trail. No database, DNS, server state or paid infrastructure exists to roll back for the game itself.

## Security and privacy position

- No secrets or private API keys were found in the game source or payload.
- Game package audit: zero vulnerabilities.
- Root site audit: five moderate advisories in the build-time Astro/SVGO dependency chain, previously documented as build-tooling risk; no Astro server runtime ships in the static artifact. No high-severity advisory is present.
- No runtime external scripts, fonts, images, trackers, ads, analytics provider or CDN is required.
- Save data and local analytics counters remain in browser storage unless the owner later connects an approved adapter.
- Optional analytics forwarding is allowlisted/coarse and suppressed by Global Privacy Control or Do Not Track.

## Remaining verification limitations

These are documented rather than hidden:

- Browser mobile behavior was tested in emulation, not on physical phones.
- No real Safari/iOS/macOS browser pass was available; WebKit is the local proxy.
- No audible speaker/headphone sound-quality review was available.
- No NVDA/JAWS/VoiceOver/TalkBack screen-reader pass was available.
- Hardware-accelerated WebGL performance was not measurable in the software-rendered headless environment; hardware WebGL remains enabled where appropriate.
- Multi-hour memory soak testing was not performed.
- The 10,000-seed sweep validates implemented structural invariants and does not prove every dynamic crossing is subjectively fair.

None of these is a critical release blocker for a static browser game, but the owner may choose to perform a real-device pass before publication.

## Owner decisions required

1. Approve or reject publication of this release candidate.
2. Decide whether to push `devin/buck-run-final-release` and open a pull request.
3. Decide whether to merge to `main` after CI passes.
4. Decide whether `/arcade/buck-run/press/` should remain indexed.
5. Decide whether to keep analytics local-only or approve/connect a consent-aware provider and update the privacy notice.
6. Decide whether real-device mobile/audio/screen-reader testing is required before go-live or immediately after a staged release.
7. Decide whether to create the git tag `buck-run-v1.0.0-rc1` or `buck-run-v1.0.0` after approval. No tag was created in this pass.

## Final release statement

Buck Run: Open Season v1.0.0-rc1 is a complete local release candidate. It preserves the recovered FreeBuff/Luna baseline, completes the missing final-pass implementation where the accessible evidence supported it, fixes confirmed defects rather than rewriting working systems, and is synchronized into the Astro website payload. The evidence supports owner review for publication, subject to the explicit decisions above.
