"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, QrCode } from "lucide-react";

export default function DeliveryScanPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manualUrl, setManualUrl] = useState("");
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let rafId = 0;
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera API unavailable in this browser. Paste the QR link below.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (videoRef.current && active) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const Detector = (window as any).BarcodeDetector;
        if (!Detector) {
          setCameraError("Live QR detection unsupported in this browser. Use your phone camera app or paste the verification URL below.");
          return;
        }
        const detector = new Detector({ formats: ["qr_code"] });
        const tick = async () => {
          if (!active || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes?.length && codes[0].rawValue) {
              handleScannedValue(codes[0].rawValue);
              return;
            }
          } catch {
            // ignore frame read errors
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError("Camera permission denied or unavailable over non-HTTPS.");
      }
    }

    startCamera();
    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleScannedValue(val: string) {
    const trimmed = val.trim();
    const match = trimmed.match(/\/delivery\/verify\/([A-Za-z0-9_-]+)/);
    const token = match ? match[1] : trimmed;
    if (token) router.push(`/delivery/verify/${token}`);
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-[#fffdfa] px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/delivery/dashboard"
          className="outline inline-flex items-center gap-1.5 text-xs"
        >
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <span className="font-serif text-base font-semibold text-[#800020]">
          Scan Delivery QR
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#eadfd6] bg-black">
        <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full object-cover" />
      </div>

      {cameraError && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <Camera size={16} className="mt-0.5 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}

      <form
        className="mt-5 space-y-2 rounded-xl border border-[#eadfd6] bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          handleScannedValue(manualUrl);
        }}
      >
        <label className="block text-xs font-medium text-[#421521]">
          Or paste QR verification URL / token
          <input
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="https://.../delivery/verify/..."
            className="mt-1 w-full text-xs"
          />
        </label>
        <button type="submit" className="solid flex w-full items-center justify-center gap-1.5 text-xs">
          <QrCode size={14} /> Open Shipment Verification
        </button>
      </form>
    </main>
  );
}
