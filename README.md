# MetalMind procurement demo
Open site/index.html in a modern browser. Use fictional information only. Optional dictation requires browser support and microphone permission. Requests stay in local storage. Prices are fixed examples, independent of product. No AI, supplier API, backend, identity or payment service is connected. Reminders are simulated on page ticks and reopening. Run node test.cjs to check workflow logic with mock DOM objects.

## Publish demo
Push this directory including .github to a dedicated private GitHub repository on main. Create a separate Azure Static Web App using Other as deployment source to avoid duplicate workflows. Copy the deployment token directly into GitHub Actions repository secret AZURE_STATIC_WEB_APPS_API_TOKEN. Run Deploy MetalMind demo from GitHub Actions and inspect the Azure default URL. Future site changes on main trigger deployment. The demo site is public by default. Never commit a token.
