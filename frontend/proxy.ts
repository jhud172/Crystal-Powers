import { NextResponse, type NextRequest } from "next/server";

const nativeProjects = /^\/api\/projects(?:\/[^/]+)?$/;
const nativeMedia = /^\/api\/media\/[^/]+$/;
const nativeDocksRelease = /^\/api\/docks\/releases\/windows-x64(?:\/[^/]+\/(?:download|features))?$/;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if ((request.method === "GET" || request.method === "HEAD") && (nativeProjects.test(pathname) || nativeMedia.test(pathname) || pathname === "/api/site/docks-terms")
      || request.method === "GET" && nativeDocksRelease.test(pathname)) {
    return NextResponse.next();
  }

  const port = process.env.CRYSTAL_PREVIEW_API_PORT ?? "18084";
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
    return new Response(null, { status: 503 });
  }
  // Only the path and search come from the request. The upstream is always loopback.
  const upstream = new URL("http://127.0.0.1");
  upstream.port = port;
  upstream.pathname = pathname;
  upstream.search = search;
  return NextResponse.rewrite(upstream);
}

export const config = { matcher: "/api/:path*" };
