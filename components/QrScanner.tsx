"use client";

import { useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { fr } from "@/lib/i18n";

interface QrScannerProps {
  onScan: (value: string) => void;
  onError: (message: string) => void;
}

export default function QrScanner({ onScan, onError }: QrScannerProps) {
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      "walty-qr-scanner",
      { fps: 10, qrbox: { width: 240, height: 240 }, rememberLastUsedCamera: true },
      false,
    );
    scannerRef.current = scanner;
    scanner.render(
      (decodedText) => onScan(decodedText),
      () => undefined,
    );

    return () => {
      const currentScanner = scannerRef.current;
      scannerRef.current = null;
      if (currentScanner) {
        void currentScanner.clear().catch(() => onError(fr.cashier.scannerError));
      }
    };
  }, [onError, onScan]);

  return <div id="walty-qr-scanner" className="overflow-hidden rounded-2xl" />;
}
