import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/config")({
  server: {
    handlers: {
      GET: async () => {
        const env = process.env;
        return Response.json({
          configured: !!env["IMAGE_API_KEY"],
          baseUrl: env["IMAGE_API_BASE_URL"] || "https://mee3.ai/v1",
          model: env["IMAGE_API_MODEL"] || "gpt-image-2.5-flare",
          supportsEdits: env["IMAGE_API_SUPPORTS_EDITS"] === "true",
        });
      },
    },
  },
});
