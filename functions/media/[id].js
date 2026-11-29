export async function onRequestGet({ params, request, env }) {
  const row = await env.DB
    .prepare(`
      SELECT object_key, content_type, file_name, external
      FROM media
      WHERE id = ?
    `)
    .bind(params.id)
    .first();

  if (!row) {
    return new Response("Niet gevonden", { status: 404 });
  }

  const authorization = request.headers.get("authorization") || "";
  const isAdmin =
    env.ADMIN_TOKEN &&
    authorization === `Bearer ${env.ADMIN_TOKEN}`;

  if (!row.external && !isAdmin) {
    return new Response("Niet gemachtigd", { status: 401 });
  }

  const rangeHeader = request.headers.get("Range");

  let object;

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\\d*)-(\\d*)/);

    if (!match) {
      return new Response("Ongeldige range", { status: 416 });
    }

    const meta = await env.MEDIA.head(row.object_key);

    if (!meta) {
      return new Response("Bestand niet gevonden", { status: 404 });
    }

    const size = meta.size;
    const start = match[1] ? parseInt(match[1], 10) : 0;
    const end = match[2]
      ? Math.min(parseInt(match[2], 10), size - 1)
      : size - 1;

    if (start >= size || start > end) {
      return new Response(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${size}`,
        },
      });
    }

    object = await env.MEDIA.get(row.object_key, {
      range: {
        offset: start,
        length: end - start + 1,
      },
    });

    if (!object) {
      return new Response("Bestand niet gevonden", { status: 404 });
    }

    const headers = new Headers();

    object.writeHttpMetadata(headers);

    headers.set(
      "Content-Type",
      row.content_type || "application/octet-stream"
    );

    headers.set("Accept-Ranges", "bytes");
    headers.set(
      "Content-Range",
      `bytes ${start}-${end}/${size}`
    );
    headers.set(
      "Content-Length",
      String(end - start + 1)
    );
    headers.set("ETag", object.httpEtag);
    headers.set(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(row.file_name)}`
    );

    return new Response(object.body, {
      status: 206,
      headers,
    });
  }

  object = await env.MEDIA.get(row.object_key);

  if (!object) {
    return new Response("Bestand niet gevonden", { status: 404 });
  }

  const headers = new Headers();

  object.writeHttpMetadata(headers);

  headers.set(
    "Content-Type",
    row.content_type || "application/octet-stream"
  );

  headers.set("Content-Length", String(object.size));
  headers.set("Accept-Ranges", "bytes");
  headers.set("ETag", object.httpEtag);

  headers.set(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(row.file_name)}`
  );

  return new Response(object.body, {
    status: 200,
    headers,
  });
}
