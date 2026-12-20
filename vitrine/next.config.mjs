/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Réduit le JavaScript des bibliothèques 3D et d'animation : seuls les modules utilisés sont gardés.
  experimental: { optimizePackageImports: ["@react-three/drei", "@react-three/postprocessing", "gsap"] },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    }];
  },
};
export default nextConfig;
