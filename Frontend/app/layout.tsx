import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "../providers/auth-provider";
import { RealtimeProvider } from "../providers/realtime-provider";
import { ToastProvider } from "../providers/toast-provider";

export const metadata: Metadata = {
  title: "AgriStore - Nông sản tươi sạch",
  description: "Nông sản VietGAP giao tận bếp trong 2 giờ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi">
      <body>
        <ToastProvider>
          <Suspense fallback={<div className="min-h-screen bg-[#f6fbf2]" />}>
            <AuthProvider>
              <RealtimeProvider>{children}</RealtimeProvider>
            </AuthProvider>
          </Suspense>
        </ToastProvider>
      </body>
    </html>
  );
}
