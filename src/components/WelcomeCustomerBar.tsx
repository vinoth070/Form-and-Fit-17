import { MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { fetchAddresses } from '../lib/firestoreService';

export function WelcomeCustomerBar() {
  const { user, profile } = useStore();
  const [locationLabel, setLocationLabel] = useState<string>('');
  const [hasAddress, setHasAddress] = useState<boolean>(false);

  useEffect(() => {
    if (!user) {
      setLocationLabel('');
      setHasAddress(false);
      return;
    }
    let active = true;
    fetchAddresses(user.uid)
      .then((list) => {
        if (!active) return;
        const chosen = list.find((a) => a.isDefault) || list[0];
        if (chosen) {
          setHasAddress(true);
          const label = [chosen.city || chosen.district, chosen.postalCode].filter(Boolean).join(' · ');
          setLocationLabel(label);
        } else {
          setHasAddress(false);
          setLocationLabel('');
        }
      })
      .catch(() => {
        if (active) {
          setHasAddress(false);
          setLocationLabel('');
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const displayName = (profile?.fullName || user.displayName || '').trim() || 'Guest';

  return (
    <div className="border-b border-[rgba(216,195,154,0.18)] bg-[#0f0f11] px-4 py-2.5 sm:px-8 lg:px-14">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px]">
        <p className="m-0 text-[#f3ede2]">
          Welcome Back, <strong className="font-medium text-[#d8c39a]">{displayName}</strong>
        </p>
        <Link
          to="/account/addresses"
          className="inline-flex items-center gap-1.5 text-[12px] text-[#c7c0b3] no-underline transition-colors hover:text-[#d8c39a]"
        >
          <MapPin size={13} className="shrink-0 text-[#d8c39a]" aria-hidden="true" />
          <span>{hasAddress && locationLabel ? locationLabel : 'Add delivery address'}</span>
        </Link>
      </div>
    </div>
  );
}
