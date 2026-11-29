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
  const objectMeta = await env.MEDIA.head(row.object_key);

  if (!objectMeta) {
    return new Response("Bestand niet gevonden", { status: 404 });
  }

  const size = objectMeta.size;

  //
  // RANGE REQUEST - nodig voor video
  //
  if (rangeHeader) {
    const match = rangeHeader.match(
      /^bytes=(\d+)-(\d*)$/
    );

    if (!match) {
      return new Response(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${size}`
        }
      });
    }

    const start = Number(match[1]);

    let end = match[2]
      ? Number(match[2])
      : size - 1;

    if (end >= size) {
      end = size - 1;
    }

    if (
      start < 0 ||
      start >= size ||
      end < start
    ) {
      return new Response(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${size}`
        }
      });
    }

    const length = end - start + 1;

    const object = await env.MEDIA.get(
      row.object_key,
      {
        range: {
          offset: start,
          length: length
        }
      }
    );

    if (!object) {
      return new Response(
        "Bestand niet gevonden",
        { status: 404 }
      );
    }

    const headers = new Headers();

    headers.set(
      "Content-Type",
      row.content_type ||
        "application/octet-stream"
    );

    headers.set(
      "Content-Length",
      String(length)
    );

    headers.set(
      "Content-Range",
      `bytes ${start}-${end}/${size}`
    );

    headers.set(
      "Accept-Ranges",
      "bytes"
    );

    headers.set(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(
        row.file_name
      )}`
    );

    headers.set(
      "Cache-Control",
      "private, no-transform"
    );

    return new Response(
      object.body,
      {
        status: 206,
        headers
      }
    );
  }

  //
  // NORMALE REQUEST - foto's / PDF / documenten
  //
  const object = await env.MEDIA.get(
    row.object_key
  );

  if (!object) {
    return new Response(
      "Bestand niet gevonden",
      { status: 404 }
    );
  }

  const headers = new Headers();

  headers.set(
    "Content-Type",
    row.content_type ||
      "application/octet-stream"
  );

  headers.set(
    "Content-Length",
    String(size)
  );

  headers.set(
    "Accept-Ranges",
    "bytes"
  );

  headers.set(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(
      row.file_name
    )}`
  );

  headers.set(
    "Cache-Control",
    "private, no-transform"
  );

  return new Response(
    object.body,
    {
      status: 200,
      headers
    }
  );
}
