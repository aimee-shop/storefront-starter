'use client';

import { useState } from 'react';
import { COUNTRIES, DEFAULT_COUNTRY, subdivisionsFor } from '@/lib/address-codes';
import { useCheckoutStore } from '@/stores/checkout-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { FormAlert } from '@/components/account/FormAlert';

export function DigitalBillingForm({
  initialAddress,
  email,
}: {
  initialAddress?: {
    country?: string | null;
    zip?: string | null;
    email?: string | null;
  };
  email?: string | null;
}) {
  const update = useCheckoutStore((s) => s.updateBillingAddress);
  const busy = useCheckoutStore((s) => s.isLoading);
  const [country, setCountry] = useState(initialAddress?.country || DEFAULT_COUNTRY);
  const [zip, setZip] = useState(initialAddress?.zip ?? '');
  const [needsState, setNeedsState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetState() {
    setNeedsState(false);
    setError(null);
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        setError(null);
        try {
          await update({
            email: String(fields.get('email')).trim(),
            country,
            ...(zip.trim() && { zip: zip.trim() }),
            ...(needsState && { state: String(fields.get('state')) }),
          });
        } catch (err) {
          const code = err && typeof err === 'object' && 'code' in err ? err.code : null;
          if (code === 'STATE_REQUIRED') {
            setNeedsState(true);
            setError('Select your state or province to calculate tax.');
          } else if (code === 'ZIP_STATE_MISMATCH') {
            setError('Check that the postal code matches your state.');
          } else {
            setError('Check your email, country and postal code and try again.');
          }
        }
      }}
    >
      <FieldGroup>
        <FormAlert message={error} />
        <Field>
          <FieldLabel htmlFor="billing-email">Email</FieldLabel>
          <Input
            id="billing-email"
            disabled={busy}
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={email ?? initialAddress?.email ?? ''}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="billing-country">Country</FieldLabel>
          <NativeSelect
            id="billing-country"
            disabled={busy}
            autoComplete="billing country"
            required
            value={country}
            onChange={(event) => {
              setCountry(event.target.value);
              setZip('');
              resetState();
            }}
          >
            {COUNTRIES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="billing-zip">Postal code</FieldLabel>
          <Input
            id="billing-zip"
            disabled={busy}
            autoComplete="billing postal-code"
            value={zip}
            required={country === 'US' || country === 'CA'}
            onChange={(event) => {
              setZip(event.target.value);
              resetState();
            }}
          />
        </Field>
        {needsState && (
          <Field>
            <FieldLabel htmlFor="billing-state">State / province</FieldLabel>
            <NativeSelect
              id="billing-state"
              disabled={busy}
              name="state"
              autoComplete="billing address-level1"
              required
              defaultValue=""
            >
              <option value="">Select...</option>
              {subdivisionsFor(country)?.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy}>
          {busy ? 'Saving...' : 'Continue to payment'}
        </Button>
      </FieldGroup>
    </form>
  );
}
