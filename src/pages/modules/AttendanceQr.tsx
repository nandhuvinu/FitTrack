import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, Upload, Download } from 'lucide-react';
import { api, extractErrorMessage, formatDateTime } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingRows,
  PageHeader,
  StatusText,
} from '../../components/ui/Primitives';

interface AttendanceRow {
  id: string;
  member_name: string;
  member_email?: string;
  check_in_time: string;
  check_out_time: string | null;
  method: string;
}

export function AttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const isStaff = user?.role === 'admin' || user?.role === 'trainer';

  const [qrInfo, setQrInfo] = useState<{
    qrToken: string;
    qrDataUrl: string;
    isActive: boolean;
  } | null>(null);
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [manualToken, setManualToken] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{ ok: boolean; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const requests: Array<Promise<unknown>> = [
        api.get('/attendance').then((r) => setRecords(r.data.attendance || [])),
      ];
      if (!isStaff) {
        requests.push(api.get('/attendance/my-qr').then((r) => setQrInfo(r.data)));
      }
      await Promise.all(requests);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => stopCamera();
  }, []);

  const submitScan = async (token: string, method: 'qr' | 'manual' = 'qr') => {
    try {
      const { data } = await api.post('/attendance/scan', { qrToken: token.trim(), method });
      setScanResult({ ok: true, text: data.message });
      toast.success(data.message);
      setManualToken('');
      load();
    } catch (err) {
      const msg = extractErrorMessage(err);
      setScanResult({ ok: false, text: msg });
      toast.error(msg);
    }
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code?.data) {
              stopCamera();
              submitScan(code.data, 'qr');
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      toast.error('Camera permission unavailable. Use QR image upload or manual token entry.');
      setScanning(false);
    }
  };

  const handleImageDecode = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code?.data) {
          submitScan(code.data, 'qr');
        } else {
          toast.error('No QR code could be read from that image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isStaff ? 'QR Attendance Scanner' : 'My QR Pass & Attendance'}
        description={
          isStaff
            ? 'Scan member QR codes to record check-ins and check-outs while preventing duplicate active sessions.'
            : 'Show this QR code at the front desk to check in and out of the gym.'
        }
      />

      {!isStaff && qrInfo && (
        <Card className="p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="p-3 bg-white rounded-xl border border-neutral-200 shrink-0">
            <img src={qrInfo.qrDataUrl} alt="Member check-in QR code" className="w-44 h-44" />
          </div>
          <div className="space-y-2 text-center sm:text-left">
            <h2 className="font-display text-xl font-bold text-[#111111] dark:text-white">
              {user?.name}
            </h2>
            <p className="font-mono text-sm tabular-nums text-neutral-600 dark:text-neutral-300">
              {qrInfo.qrToken}
            </p>
            <p className="text-sm">
              Account:{' '}
              <StatusText status={qrInfo.isActive ? 'active' : 'inactive'} />
            </p>
            <div className="pt-2">
              <a
                href={qrInfo.qrDataUrl}
                download={`fittrack-qr-${qrInfo.qrToken}.png`}
                className="inline-flex items-center gap-2 text-xs font-medium underline underline-offset-4"
              >
                <Download className="w-3.5 h-3.5" /> Download QR image
              </a>
            </div>
          </div>
        </Card>
      )}

      {isStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-6 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                Camera QR Scanner
              </h2>
              {scanning ? (
                <Button variant="danger" size="sm" onClick={stopCamera}>
                  <CameraOff className="w-4 h-4" /> Stop Camera
                </Button>
              ) : (
                <Button size="sm" onClick={startCamera}>
                  <Camera className="w-4 h-4" /> Start Camera
                </Button>
              )}
            </div>
            <div className="aspect-video rounded-lg overflow-hidden bg-neutral-900 border border-neutral-800 flex items-center justify-center relative">
              <video ref={videoRef} className={`w-full h-full object-cover ${scanning ? 'block' : 'hidden'}`} muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
              {!scanning && (
                <p className="text-xs text-neutral-400 px-4 text-center">
                  Start the camera to scan a member QR code automatically, or upload a QR image below.
                </p>
              )}
            </div>
            <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800">
              <Upload className="w-4 h-4" />
              Decode QR from image file
              <input type="file" accept="image/*" className="sr-only" onChange={handleImageDecode} />
            </label>
          </Card>

          <Card className="lg:col-span-6 p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                Manual Code Check-In / Check-Out
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Enter a member QR code (e.g. FTK-...) to toggle verified entry or exit. Account status is verified server-side.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (manualToken.trim()) submitScan(manualToken, 'manual');
                }}
                className="flex gap-2 items-end"
              >
                <div className="flex-1">
                  <Input
                    label="Member QR token"
                    placeholder="FTK-A1B2C3D4..."
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                  />
                </div>
                <Button type="submit">Verify & Record</Button>
              </form>
            </div>
            {scanResult && (
              <div
                className={`p-3 rounded-lg text-sm border ${
                  scanResult.ok
                    ? 'border-emerald-300 dark:border-[#C6FF00]/40 text-emerald-800 dark:text-[#C6FF00] bg-emerald-50/60 dark:bg-[#C6FF00]/5'
                    : 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 bg-red-50/60 dark:bg-red-950/20'
                }`}
              >
                {scanResult.text}
              </div>
            )}
          </Card>
        </div>
      )}

      <Card className="p-6 overflow-x-auto">
        <h2 className="font-display text-base font-bold text-[#111111] dark:text-white mb-4">
          Attendance History
        </h2>
        {loading ? (
          <LoadingRows rows={4} />
        ) : records.length === 0 ? (
          <EmptyState
            title="No attendance records yet"
            description="Check-ins and check-outs recorded via QR scan appear here with timestamps."
          />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="pb-2 pr-4 font-medium">Member</th>
                <th className="pb-2 pr-4 font-medium">Check In</th>
                <th className="pb-2 pr-4 font-medium">Check Out</th>
                <th className="pb-2 pr-4 font-medium">Method</th>
                <th className="pb-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-medium">{r.member_name}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums">{formatDateTime(r.check_in_time)}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-neutral-500">
                    {r.check_out_time ? formatDateTime(r.check_out_time) : 'Still inside'}
                  </td>
                  <td className="py-2.5 pr-4 uppercase text-xs text-neutral-500">{r.method}</td>
                  <td className="py-2.5 text-right">
                    <StatusText status={r.check_out_time ? 'completed' : 'active'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
