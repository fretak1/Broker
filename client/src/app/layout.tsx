import type { Metadata } from "next";
import { Archivo, Noto_Sans_Ethiopic } from "next/font/google";
import "./globals.css";
import { ClientLayout } from "@/components/ClientLayout";

const archivo = Archivo({
    subsets: ["latin"],
    weight: "variable",
    variable: "--font-archivo",
    display: "swap",
});

const notoSansEthiopic = Noto_Sans_Ethiopic({
    subsets: ["ethiopic"],
    weight: "variable",
    variable: "--font-noto-ethiopic",
    display: "swap",
});

export const metadata: Metadata = {
    title: "DelalaNetwork — B2B Broker Network",
    description: "Ethiopian B2B broker-to-broker matchmaking and contact exchange network for Addis Ababa and Bahir Dar.",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" className={`${archivo.variable} ${notoSansEthiopic.variable}`} suppressHydrationWarning>
            <body>
                <ClientLayout>
                    {children}
                </ClientLayout>
            </body>
        </html>
    );
}
