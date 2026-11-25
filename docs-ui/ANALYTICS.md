# Local page-visit experiment

From the repository root:

```sh
node docs-ui/analytics-server.js
```

In another terminal, build and serve the site:

```sh
SITE_ANALYTICS_URL=http://127.0.0.1:8787/events npm run build-all
python3 -m http.server 8000 --directory docs-site/build/site
```

Open http://localhost:8000 and visit documentation pages. Each page load sends
one `visited page` event. Without `SITE_ANALYTICS_URL` at build time, collection
is disabled. This collector accepts only local HTTP origins and binds to loopback;
it is for local experimentation, not public deployment.

The collector reads `docs-site/clickstack-creds.yml` (gitignored), with `url`,
`username`, `password`, `table`, and optional `database` (defaults to `default`).
The existing misspelling `passwored` is also accepted. Credentials are never
included in generated pages.

Events use the server's current time, a random UUID, and JSON text in the
`eventDetail String` column: `{"path":"/acorn/intro/intro.html","title":"..."}`.
Query strings and URL fragments are excluded. ClickHouse async inserts are
enabled, and the collector waits for acknowledgement before returning success.

```sql
SELECT eventTime, eventID, eventType,
       JSONExtractString(eventDetail, 'path') AS path
FROM default.AcornEvents
ORDER BY eventTime DESC
LIMIT 20;
```
