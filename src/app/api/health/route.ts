export function GET() {
  return Response.json(
    { status: "ok", service: "quozira-workspace" },
    {
      headers: {
        "cache-control": "no-store",
      },
    }
  );
}

export function HEAD() {
  return new Response(null, {
    status: 200,
    headers: {
      "cache-control": "no-store",
    },
  });
}
