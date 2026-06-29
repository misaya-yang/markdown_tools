# Agent Notes

## Project
- App: MarkLens, a Vite/React Markdown reading and export tool.
- Production URL: https://marklens-reader.netlify.app/
- GitHub remote: git@github.com:misaya-yang/markdown_tools.git

## Netlify Deployment
- Netlify project name: `marklens-reader`
- Netlify site ID: `42d9ecef-912b-4ba3-b62f-5656e65b9b6c`
- Use the Netlify plugin/connector for deployment whenever available.
- Do not assume `netlify-cli` is authenticated locally. In the last deployment, local CLI returned `Authentication required`, but the Netlify connector was authorized and successfully deployed.
- Preferred deployment flow:
  1. Run local checks: `npm run lint` and `npm run build`.
  2. Push the intended commit to `origin/main`.
  3. Use Netlify connector `get-project` with the site ID above to confirm the project.
  4. Use Netlify connector `deploy-site` for that site ID.
  5. If the connector returns a one-time `@netlify/mcp` command, run it from the repo root. Do not commit or document the generated proxy URL.
  6. Verify the deploy state is `ready`, then smoke-test the production URL.

## Production Verification
- Confirm the public site returns HTTP 200.
- Confirm the production bundle contains current UI markers such as `阅读设置`, `源码优先`, `适配页面宽度`, `另存为`, and `导出全部历史`.
- Open https://marklens-reader.netlify.app/ and check that the first screen is not blank and the console has no app errors.

## Last Known Successful Deploy
- Deploy ID: `6a427d216694a6124af21175`
- Build ID: `6a427d216694a6124af21173`
- State: `ready`
- Published at: `2026-06-29T14:12:12Z`
