import type { NextRequest } from "next/server";

const ICON_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2962ff" />
      <stop offset="100%" stop-color="#00bcd4" />
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="28" height="28" rx="6" fill="url(#grad)" />
  <path d="M10 22 L14 10 L18 22 L22 10" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" fill="none" />
</svg>`;

export function GET(_request: NextRequest): Response {
  return new Response(ICON_SVG, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
