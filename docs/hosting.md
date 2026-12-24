# Hosting

`portableui.org` serves the spec site in [`site/`](../site) from a Cloudflare Worker, `portableui-site`, that holds
only static files. It is set up the same way as `nxlang.org`, in the same Cloudflare account.
[`site/wrangler.jsonc`](../site/wrangler.jsonc) has the Worker's settings, and
[the Deploy site workflow](../.github/workflows/deploy-site.yml) publishes every change to the site.

While the draft is unmerged, the workflow publishes from its branch, `claude/project-thread-ufx5r6`, as well as from
`main`, and the site's GitHub links point to that branch. When it is merged, remove the branch from the workflow and
change the links in `site/` to `main`.

## One-time setup

1. **Domain:** `portableui.org`, registered through Cloudflare.
2. **API token:** an account API token named `portableui deploy`, stored as the repository secret
   `CLOUDFLARE_API_TOKEN`. It allows Workers Admin on the account, and Workers Routes Write and Zone Read on the
   `portableui.org` zone. Workers Editor isn't enough for the first deploy, because it can't create a Worker.
3. **DNS:** proxied `AAAA` records for `@` and `www`, both pointing to `100::`. That is a placeholder, because Worker
   routes only run on proxied names and there is no server behind them.
4. **Always Use HTTPS:** on.
5. **Bot Fight Mode:** off, because it blocks the workflow's check of the live site.
6. **Redirect rule:** `www.portableui.org` to `https://portableui.org`, keeping the path and query, status 301.

## Undo a deploy

Run `npx wrangler rollback` in `site/`.
