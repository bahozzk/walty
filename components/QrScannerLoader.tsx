"use client";

import dynamic from "next/dynamic";
import { fr } from "@/lib/i18n";

interface QrScannerLoaderProps {
  onScan: (value: string) => void;
  onError: (message: string) => void;
}

const QrScanner = dynamic(() => import("./QrScanner"), {
  ssr: false,
  loading: () => <p className="text-sm text-slate-500">{fr.cashier.scannerLoading}</p>,
});

export function QrScannerLoader(props: QrScannerLoaderProps) {
  return <QrScanner {...props} />;
}
