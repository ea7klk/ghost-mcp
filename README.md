# Ghost MCP

Deploys [siva-sub/ghost-cms-mcp-server](https://github.com/siva-sub/ghost-cms-mcp-server)
as a remote MCP server for the Ghost blog at <https://ea7klk.es>, exposed at
<https://ghost-mcp.ea7klk.es> behind a Supergateway API key.

## How it works

`ghost-cms-mcp-server` only speaks MCP over stdio. The image installs the
published npm package (`ghost-cms-mcp-server@1.0.0`) and
[Supergateway](https://github.com/supercorp-ai/supergateway), which runs the
stdio server as a child process and serves it over Streamable HTTP at `/mcp`.

`entry.mjs` wraps the published package to work around two bugs in 1.0.0 that
would otherwise break the read tools:

- handlers pass `undefined` option values through to `@tryghost/content-api`,
  which serialises them as the literal string `undefined` and makes Ghost
  reject the request (`Validation error, cannot list posts`);
- `GhostAPIClient.getPosts()` returns the posts array directly while the list
  and search tools destructure `{ posts, meta }` from it.

The container listens on port `8000`. `GET /healthz` is the Supergateway health
endpoint (it checks that the child MCP server can answer), used by the
Deployment probes; it is answered before the API key check and stays
unauthenticated.

## Endpoint and authentication

- URL: `https://ghost-mcp.ea7klk.es/mcp` (Streamable HTTP)
- Authentication: Supergateway API key from `SUPERGATEWAY_API_KEY` in the
  `ghost-mcp-gateway` Secret. Clients send it as `Authorization: Bearer <key>`
  or `X-API-Key: <key>`; anything else gets `401` with
  `WWW-Authenticate: Bearer realm="supergateway"`. There is no Traefik BasicAuth.
- The local, uncommitted copy of the key is kept by the operator at
  `/root/secrets/ghost-mcp-api-key.txt` (not part of this repository).
- Ghost API credentials live in the `ghost-mcp-env` Secret
  (`GHOST_URL`, `GHOST_ADMIN_API_KEY`, `GHOST_CONTENT_API_KEY`).

Both Secrets are created from `bitnami.com/v1alpha1` SealedSecrets in
`fleet/ghost-mcp/sealed-secrets.yaml`; no credential is stored in plaintext here.
To rotate one, regenerate the SealedSecret with `kubeseal` against the cluster
controller certificate.

## Deployment

- Namespace: `ea7klk-blog` (the same namespace as Ghost, in
  `spainip/infra` `fleet/namespaces.yaml`).
- Fleet workspace: `ea7klk`; registered by `spainip/infra`
  `fleet/ghost-mcp-gitrepo.yaml`, path `fleet/ghost-mcp`.
- Image: `ghcr.io/ea7klk/ghost-mcp`, pinned by digest in
  `fleet/ghost-mcp/deployment.yaml`.
- Ingress: Traefik `IngressRoute` on `websecure`, certificate via
  `acmeresolver`; the route carries no authentication middleware.

### Releasing a new image

1. Push a version tag or a published GitHub release, or run the
   `Docker image` workflow with `workflow_dispatch` and a `version`
   (for example `1.0.1`).
2. The workflow publishes `linux/amd64` and pushes to GHCR, then its `pin` job
   rewrites the digest in `fleet/ghost-mcp/deployment.yaml` and commits it back
   to `main`.
3. Fleet reconciles the bundle and rolls the Deployment.

Do not use `kubectl set image` or edit the live Deployment: Fleet has
`correctDrift` enabled and will undo manual changes.

## MCP client example

```json
{
  "mcpServers": {
    "ghost-cms": {
      "type": "http",
      "url": "https://ghost-mcp.ea7klk.es/mcp",
      "headers": {
        "Authorization": "Bearer <api-key>"
      }
    }
  }
}
```
