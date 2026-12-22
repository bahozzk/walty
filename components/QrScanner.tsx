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
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  const errorReportedRef = useRef(false);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let active = true;
    errorReportedRef.current = false;

    try {
      const scanner = new Html5QrcodeScanner(
        "walty-qr-scanner",
        { fps: 10, qrbox: { width: 240, height: 240 }, rememberLastUsedCamera: true },
        false,
      );
      scannerRef.current = scanner;
      scanner.render(
        (decodedText) => {
          if (active) {
            errorReportedRef.current = false;
            onScanRef.current(decodedText);
          }
        },
        (errorMessage) => {
          if (!active || errorReportedRef.current) return;
          if (
            typeof errorMessage === "string" &&
            (errorMessage.includes("NotAllowedError") ||
              errorMessage.includes("NotFoundError") ||
              errorMessage.includes("Permission"))
          ) {
            errorReportedRef.current = true;
            onErrorRef.current(fr.cashier.scannerError);
          }
        },
      );
    } catch {
      if (active) {
        onErrorRef.current(fr.cashier.scannerError);
      }
    }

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
