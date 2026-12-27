// Static export for GitHub Pages. No server runtime: all data lives in the browser.
// Set NEXT_PUBLIC_BASE_PATH to "/<repo-name>" for a project page (for example /GlobalMarket-Prov2).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
};

export default nextConfig;
