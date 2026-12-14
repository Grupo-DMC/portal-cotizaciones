import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // La app es 100 % dinámica y autenticada: no usamos Cache Components.
  serverExternalPackages: ["mssql"],
  // El PDF lee del disco los TTF y el logo con rutas armadas en tiempo de ejecución: se incluyen a mano en el
  // despliegue (output file tracing, standalone o serverless). La clave es la ruta de la ruta, no del archivo.
  outputFileTracingIncludes: {
    "/api/documentos/*/pdf": ["./src/app/fonts/*.ttf", "./public/img/dmc-barra.png"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // Las imágenes de producto se limitan a 1 MB; el resto del formulario es pequeño.
      bodySizeLimit: "2mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
