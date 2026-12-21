# AI Event Assist

Set `GEMINI_API_KEY` in the Next.js server environment to enable suggestions. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). Never put the key in an `EXPO_PUBLIC_` variable or commit it to source control.

The default model is `gemini-3.1-flash-lite`. Set `GEMINI_MODEL` to override it. Restart the server after changing its environment.

In Create, choose **Draft with AI**, describe the event, review and edit the suggestions, then apply them to setup. Create draft uses the existing private invitation flow. The app never publishes automatically.

Only the entered brief and time zone are sent to Gemini. Google may use free-tier inputs and outputs to improve its products. Avoid sensitive or personal information. Review [Google's terms](https://ai.google.dev/gemini-api/terms) and [pricing](https://ai.google.dev/gemini-api/docs/pricing) before enabling this for production users.

Requests have per-user and guest limits plus a per-process global limit. For multiple server instances, use a shared rate limiter and provider quota controls before opening the feature broadly.
