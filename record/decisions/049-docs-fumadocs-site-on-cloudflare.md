# 049: The docs are a Fumadocs site at docs.dualinput.app, served by a Cloudflare Worker

Dual Input's documentation, for pilots, for developers of its code, and for profile authors, is a static site that Fumadocs builds on Next.js from the Markdown in `docs/`, served at `docs.dualinput.app` by a Cloudflare Worker, apart from the homepage `dualinput.app` will have.
CI builds it on each pull request that changes `docs/` or `src/docs-site/`, and a workflow of its own builds and deploys it on every push to `main`, without waiting for CI.
Decided by the user on 2026-11-21, for stage 22e's [designs first](../areas/build/plan.md#22e-the-docs).

## Context

v1 ships documentation for three readers ([the product plan](../areas/product/plan.md#3-v1-or-later)), from a public repository, at a quality the user calls top tier.
Pilots will reach it from the apps and from release notes, so a page's URL has to stay where it is once something links to it.
The repository's one GitHub Pages site serves the profiles at `profiles.dualinput.app` ([profiles in this repository](../areas/architecture/02-code-map.md#profiles-in-this-repository)).
The backend deploys to Cloudflare with wrangler, through a token in the repository's secrets ([the backend](../areas/build/01-the-build.md#the-backend)).
A homepage at `dualinput.app` comes later, with a design of its own.

## Options

Where the docs live:

1. **One site at `dualinput.app`, with the docs under `/docs`.**
   It has one header, one search, and one deploy, but the homepage, not designed yet, would have to be built in the docs' framework.
2. **The docs at `docs.dualinput.app`, with the homepage apart.**
   The homepage's design stays free of the docs' framework, and redesigning it never moves a docs page, as `api.`, `profiles.`, and `fra.relay.` are each their own deploy.
   It costs two sites whose headers link to each other, and a Cloudflare redirect rule could still merge them later without breaking a docs link.

Where the site is served from:

1. **GitHub Pages, from a second repository** that the docs' build pushes into, which adds a repository and a deploy key.
2. **A Cloudflare Worker's static assets,** deployed with wrangler as the backend is, whose requests Cloudflare doesn't bill (documented, [Billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)).

The framework, from four that build a static site from Markdown:

1. **Starlight, on Astro,** whose look the user found plain beside Fumadocs' (user, 2026-11-21).
2. **Fumadocs, on Next.js,** whose look the user picked, and which Synaptic's A220 docs run on (read on docs.synapticsim.com, 2026-11-21, in its stylesheet's `fd-` classes).
   It costs Next.js's upgrades, and Tailwind CSS 4, the only version Fumadocs' UI supports (documented, [Themes](https://www.fumadocs.dev/docs/ui/theme)), beside the 3.4.19 that our kit builds with through msfs-tailwind.
3. **Docusaurus, on React, and VitePress, on Vue,** neither of them picked, and VitePress would bring a second UI framework beside our React.

When the site deploys:

1. **When CI passes on `main`,** as the backend does.
2. **On every push to `main`, without waiting.**
   Nothing CI runs reads `docs/`, since `tools/check.ts` runs no prose-lint and the bench reads no page, so waiting would only hold each fix for CI's 19 minutes ([build log](../areas/build/log.md#2026-11-21-with-warm-caches-a-pull-requests-ci-took-19-minutes-12-seconds-inside-its-20-and-the-bench-passed-in-8-jobs-on-githubs-runners)).

## Decision

The docs live at `docs.dualinput.app`, apart from the homepage; a Cloudflare Worker serves them as static assets; Fumadocs builds them on Next.js as a static export; and they deploy on every push to `main`.

## What it commits us to

- `docs/` holds the pages as Markdown, and `src/docs-site/` holds the Fumadocs project, a member of the root's npm workspace with its own Next.js and Tailwind CSS 4.
- The site takes Dual Input's colors from `@dualinput/ui/palette`, not from the kit's stylesheet, which is built for Tailwind 3.
- Search runs in the visitor's browser, over an index the build writes, since a static export runs no route handler (documented, [Static build](https://www.fumadocs.dev/docs/deploying/static)).
- A page goes up when its commit lands on `main`, before the release that brings its feature to pilots (user, 2026-11-21).
- A pull request that changes `docs/` or `src/docs-site/` builds the site, so a fix from someone outside the team that breaks the build fails before it merges (user, 2026-11-21).
- The deploy runs in `docs.yml`, apart from `ci.yml`, so a page that fails to build on `main` fails only that workflow, and holds neither the backend's deploy nor a release, which start only when `ci.yml` passes.
- We take Next.js's upgrades as they come; if they cost more than they give, Fumadocs also runs on React Router (documented, [React Router](https://www.fumadocs.dev/docs/manual-installation/react-router)).
