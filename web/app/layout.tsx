export const metadata = {
  title: "RTC Calculadora — CBS · IBS · IS",
  description: "Calculadora da Reforma Tributária do Consumo (LC 214/2025)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>{children}</body>
    </html>
  );
}
