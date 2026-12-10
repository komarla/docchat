import './globals.css';
export const metadata = { title: 'DocChat', description: 'Chat with your documents, with sources.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
