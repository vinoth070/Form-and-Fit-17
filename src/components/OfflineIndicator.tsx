import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-[110] flex items-center gap-2.5 border border-[rgba(216,195,154,0.4)] bg-[#141417] px-4 py-2.5 text-[12px] text-[#f3ede2] shadow-lg"
    >
      <WifiOff size={14} className="text-[#d8c39a]" aria-hidden="true" />
      <span>Offline mode — showing cached assets</span>
    </div>
  );
}
