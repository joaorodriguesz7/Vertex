import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { VertexProviders } from "@/design-system/patterns/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VERTEX — Onde tudo converge.",
    template: "%s | VERTEX",
  },
  description:
    "Workspace pessoal de pesquisa e produção intelectual: integre fontes, investigue evidências, explore relações em 3D e produza notas e documentos.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#111318" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('vertex-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      data-theme="light"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <VertexProviders>{children}</VertexProviders>
      </body>
    </html>
  );
}
