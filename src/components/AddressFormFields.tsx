import { Loader2, LocateFixed } from 'lucide-react';
import { useState } from 'react';

export interface AddressFormValue {
  recipientName: string;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  deliveryInstructions: string;
}

interface AddressFormFieldsProps {
  value: AddressFormValue;
  onChange: (next: AddressFormValue) => void;
  showEmail?: boolean;
  idPrefix?: string;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

export function AddressFormFields({
  value,
  onChange,
  showEmail = false,
  idPrefix = 'addr',
}: AddressFormFieldsProps) {
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const patch = (updates: Partial<AddressFormValue>) => {
    onChange({ ...value, ...updates });
  };

  const handleUseLiveLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice({
        kind: 'err',
        text: 'Location access is not supported on this browser. Please enter your address manually.',
      });
      return;
    }

    setLocating(true);
    setLocationNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        try {
          const ctrl = new AbortController();
          const timer = window.setTimeout(() => ctrl.abort(), 8000);
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
              lat
            )}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`,
            {
              signal: ctrl.signal,
              headers: { Accept: 'application/json' },
            }
          );
          window.clearTimeout(timer);

          if (!res.ok) throw new Error('Reverse geocoding failed');
          const data = (await res.json()) as { address?: NominatimAddress };
          const a = data?.address;
          if (!a) throw new Error('No address returned');

          const streetLine = [a.house_number, a.road].filter(Boolean).join(', ');
          const areaLine = [a.neighbourhood, a.suburb].filter(Boolean).join(', ');
          const cityVal = a.city || a.town || a.village || '';
          const districtVal = (a.state_district || a.county || '').replace(/\s+district$/i, '');
          const pinDigits = String(a.postcode || '')
            .replace(/\D/g, '')
            .slice(0, 6);

          patch({
            addressLine1: streetLine || value.addressLine1,
            addressLine2: areaLine || value.addressLine2,
            city: cityVal || value.city,
            district: districtVal || cityVal || value.district,
            state: a.state || value.state || 'Tamil Nadu',
            postalCode: pinDigits.length === 6 ? pinDigits : value.postalCode,
          });
          setLocationNotice({
            kind: 'ok',
            text: 'Address fields populated from your location. Please review and confirm your house/flat number and 6-digit PIN code.',
          });
        } catch {
          const coords = `GPS: ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
          const nextInst = value.deliveryInstructions
            ? value.deliveryInstructions.includes('GPS:')
              ? value.deliveryInstructions.replace(/GPS:\s*-?\d+\.\d+,\s*-?\d+\.\d+/, coords)
              : `${value.deliveryInstructions} (${coords})`
            : coords;
          patch({ deliveryInstructions: nextInst });
          setLocationNotice({
            kind: 'err',
            text: 'Could not look up the street name automatically. GPS coordinates were saved to delivery instructions — please type your address and PIN below.',
          });
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocationNotice({
          kind: 'err',
          text: 'Location permission was declined or unavailable. You can enter your address manually below.',
        });
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 9000 }
    );
  };

  const inputCls =
    'mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[12px] text-[#a69e90]">
          Enter your complete delivery address or fill it automatically from your current location.
        </p>
        <button
          type="button"
          disabled={locating}
          onClick={handleUseLiveLocation}
          className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
        >
          {locating ? <Loader2 size={13} className="animate-spin" /> : <LocateFixed size={13} />}
          <span>{locating ? 'Detecting...' : 'Use My Live Location'}</span>
        </button>
      </div>

      {locationNotice && (
        <p
          role="status"
          className={`m-0 border px-3.5 py-2 text-[12px] ${
            locationNotice.kind === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
          }`}
        >
          {locationNotice.text}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-name`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Full Name *
          </label>
          <input
            id={`${idPrefix}-name`}
            required
            value={value.recipientName}
            onChange={(e) => patch({ recipientName: e.target.value })}
            className={inputCls}
          />
        </div>

        {showEmail && (
          <div>
            <label htmlFor={`${idPrefix}-email`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Email *
            </label>
            <input
              id={`${idPrefix}-email`}
              required
              type="email"
              value={value.email || ''}
              onChange={(e) => patch({ email: e.target.value })}
              className={inputCls}
            />
          </div>
        )}

        <div>
          <label htmlFor={`${idPrefix}-phone`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Mobile Number (India) *
          </label>
          <input
            id={`${idPrefix}-phone`}
            required
            type="tel"
            inputMode="tel"
            placeholder="10-digit mobile number"
            value={value.phone}
            onChange={(e) => patch({ phone: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-pin`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            6-Digit PIN Code *
          </label>
          <input
            id={`${idPrefix}-pin`}
            required
            type="text"
            inputMode="numeric"
            maxLength={6}
            pattern="[0-9]{6}"
            placeholder="641604"
            value={value.postalCode}
            onChange={(e) => patch({ postalCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            className={inputCls}
          />
          <p className="m-0 mt-1 text-[11px] text-[#8d8678]">
            Delivery availability is confirmed by our store team after order placement.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={`${idPrefix}-line1`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            House / Flat / Address Line 1 *
          </label>
          <input
            id={`${idPrefix}-line1`}
            required
            placeholder="House no., building name, street"
            value={value.addressLine1}
            onChange={(e) => patch({ addressLine1: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-line2`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Street / Area / Locality
          </label>
          <input
            id={`${idPrefix}-line2`}
            placeholder="Area or locality"
            value={value.addressLine2}
            onChange={(e) => patch({ addressLine2: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-landmark`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Landmark (Optional)
          </label>
          <input
            id={`${idPrefix}-landmark`}
            placeholder="Near..."
            value={value.landmark}
            onChange={(e) => patch({ landmark: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-city`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            City / Town *
          </label>
          <input
            id={`${idPrefix}-city`}
            required
            value={value.city}
            onChange={(e) => patch({ city: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-district`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            District *
          </label>
          <input
            id={`${idPrefix}-district`}
            required
            value={value.district}
            onChange={(e) => patch({ district: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-state`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            State *
          </label>
          <input
            id={`${idPrefix}-state`}
            required
            value={value.state}
            onChange={(e) => patch({ state: e.target.value })}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-inst`} className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Delivery Instructions (Optional)
          </label>
          <input
            id={`${idPrefix}-inst`}
            placeholder="Gate code, call before delivery..."
            value={value.deliveryInstructions}
            onChange={(e) => patch({ deliveryInstructions: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>
    </div>
  );
}
