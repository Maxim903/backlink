/** @type {import('next').NextConfig} */
const nextConfig = {
  // Les fichiers des skills de l'agent IA sont lus à l'exécution par /api/ai.
  outputFileTracingIncludes: { "/api/ai": ["./ai/skills/**/*"] },
};
export default nextConfig;
