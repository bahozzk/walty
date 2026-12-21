"use client";

import { useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";

interface QrScannerProps {
  onScan: (value: string) => void;
  onError: (message: string) => void;
}

export default function QrScanner({ onScan }: QrScannerProps) {
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let active = true;
    const scanner = new Html5QrcodeScanner(
      "walty-qr-scanner",
      { fps: 10, qrbox: { width: 240, height: 240 }, rememberLastUsedCamera: true },
      false,
    );
    scannerRef.current = scanner;
    scanner.render(
      (decodedText) => {
        if (active) onScanRef.current(decodedText);
      },
      () => undefined,
    );

    return () => {
      active = false;
      const currentScanner = scannerRef.current;
      scannerRef.current = null;
      if (currentScanner) {
        void currentScanner.clear().catch(() => undefined);
      }
    };
  }, []);

  return <div id="walty-qr-scanner" className="overflow-hidden rounded-2xl" />;
}
