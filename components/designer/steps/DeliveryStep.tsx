"use client";

import { useState } from 'react';
import { Building2, Check, Home, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRequiredCatalog } from '@/components/catalog/catalog-provider';
import { getShippingAmount } from '@/lib/catalog/catalog-helpers';
import {
  getDeliveryDataFieldErrors,
  type DeliveryDataField,
} from '@/lib/designer/validation';
import { formatArsPrice } from '@/types/catalog';
import type { DeliveryData, DeliveryMethod } from '@/types/collar';

interface DeliveryStepProps {
  data: DeliveryData;
  onChange: (data: DeliveryData) => void;
  /** When true, show all field errors (e.g. after a failed "Siguiente"). */
  forceShowErrors?: boolean;
}

const DELIVERY_OPTIONS: {
  method: DeliveryMethod;
  icon: typeof Home;
  title: string;
  description: string;
}[] = [
  {
    method: 'PICKUP',
    icon: Home,
    title: 'Retiro presencial',
    description:
      'Retirás tu pedido los sábados, domingos y feriados en el stand de TikkiGuau, en la Plaza de las Carretas (Muñíz, Provincia de Buenos Aires).',
  },
  {
    method: 'CORREO_SUCURSAL',
    icon: Building2,
    title: 'Retiro por sucursal',
    description: 'Retirás el paquete en la sucursal de Correo Argentino más cercana.',
  },
  {
    method: 'CORREO_DOMICILIO',
    icon: MapPin,
    title: 'Envío a domicilio',
    description: 'Tu pedido llega hasta la puerta de tu casa.',
  },
];

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export default function DeliveryStep({
  data,
  onChange,
  forceShowErrors = false,
}: DeliveryStepProps) {
  const catalog = useRequiredCatalog();
  const [touched, setTouched] = useState<Partial<Record<DeliveryDataField, boolean>>>(
    {}
  );
  const errors = getDeliveryDataFieldErrors(data);

  const markTouched = (field: DeliveryDataField) => {
    setTouched((current) => ({ ...current, [field]: true }));
  };

  const showError = (field: DeliveryDataField) =>
    touched[field] || forceShowErrors ? errors[field] : undefined;

  const selectMethod = (method: DeliveryMethod) => {
    setTouched({});
    onChange({
      method,
      address: method === 'CORREO_DOMICILIO' ? data.address : undefined,
      city: method === 'CORREO_DOMICILIO' ? data.city : undefined,
      province: method !== 'PICKUP' ? data.province : undefined,
      postalCode: method === 'CORREO_DOMICILIO' ? data.postalCode : undefined,
      branchPreference: method === 'CORREO_SUCURSAL' ? data.branchPreference : undefined,
    });
  };

  return (
    <div className="space-y-6 max-w-lg mx-auto">
      <div className="text-left md:text-center">
        <h2 className="text-2xl font-semibold text-foreground">Método de entrega</h2>
        <p className="text-muted-foreground mt-1">
          Elegí cómo querés recibir tu pedido
        </p>
      </div>

      <div className="space-y-3">
        {DELIVERY_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = data.method === option.method;
          const shippingCost = getShippingAmount(catalog, option.method);
          const shippingLabel =
            shippingCost === 0 ? 'Sin costo' : formatArsPrice(shippingCost);

          return (
            <button
              key={option.method}
              type="button"
              onClick={() => selectMethod(option.method)}
              className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                isSelected
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-card hover:border-primary/50'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${
                    isSelected ? 'bg-primary/15' : 'bg-muted'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{option.title}</span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {shippingLabel}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{option.description}</p>
                </div>
                {isSelected && (
                  <Check className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {data.method === 'CORREO_DOMICILIO' && (
        <div className="space-y-4 pt-2 border-t border-border">
          <div className="space-y-2">
            <Label htmlFor="province">Provincia</Label>
            <Input
              id="province"
              name="address-level1"
              autoComplete="address-level1"
              placeholder="Ej: Buenos Aires"
              value={data.province ?? ''}
              aria-invalid={Boolean(showError('province'))}
              aria-describedby={showError('province') ? 'province-error' : undefined}
              onBlur={() => markTouched('province')}
              onChange={(event) => onChange({ ...data, province: event.target.value })}
            />
            <FieldError id="province-error" message={showError('province')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">Localidad</Label>
            <Input
              id="city"
              name="address-level2"
              autoComplete="address-level2"
              placeholder="Ej: San Miguel"
              value={data.city ?? ''}
              aria-invalid={Boolean(showError('city'))}
              aria-describedby={showError('city') ? 'city-error' : undefined}
              onBlur={() => markTouched('city')}
              onChange={(event) => onChange({ ...data, city: event.target.value })}
            />
            <FieldError id="city-error" message={showError('city')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address">Dirección completa</Label>
            <Input
              id="address"
              name="street-address"
              autoComplete="street-address"
              placeholder="Calle, altura, piso y departamento"
              value={data.address ?? ''}
              aria-invalid={Boolean(showError('address'))}
              aria-describedby={showError('address') ? 'address-error' : undefined}
              onBlur={() => markTouched('address')}
              onChange={(event) => onChange({ ...data, address: event.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Incluí calle, altura, y piso/departamento cuando corresponda.
            </p>
            <FieldError id="address-error" message={showError('address')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="postalCode">Código postal</Label>
            <Input
              id="postalCode"
              name="postal-code"
              autoComplete="postal-code"
              placeholder="Ej: 1663"
              value={data.postalCode ?? ''}
              aria-invalid={Boolean(showError('postalCode'))}
              aria-describedby={
                showError('postalCode') ? 'postalCode-error' : undefined
              }
              onBlur={() => markTouched('postalCode')}
              onChange={(event) => onChange({ ...data, postalCode: event.target.value })}
            />
            <FieldError id="postalCode-error" message={showError('postalCode')} />
          </div>
        </div>
      )}

      {data.method === 'CORREO_SUCURSAL' && (
        <div className="space-y-4 pt-2 border-t border-border">
          <div className="space-y-2">
            <Label htmlFor="branchProvince">Provincia</Label>
            <Input
              id="branchProvince"
              name="address-level1"
              autoComplete="address-level1"
              placeholder="Ej: Buenos Aires"
              value={data.province ?? ''}
              aria-invalid={Boolean(showError('province'))}
              aria-describedby={
                showError('province') ? 'branchProvince-error' : undefined
              }
              onBlur={() => markTouched('province')}
              onChange={(event) => onChange({ ...data, province: event.target.value })}
            />
            <FieldError id="branchProvince-error" message={showError('province')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="branchPreference">Dirección de la sucursal</Label>
            <Input
              id="branchPreference"
              placeholder="Ej: Correo Argentino San Miguel — Av. Presidente Perón 1234"
              value={data.branchPreference ?? ''}
              aria-invalid={Boolean(showError('branchPreference'))}
              aria-describedby={
                showError('branchPreference') ? 'branchPreference-error' : undefined
              }
              onBlur={() => markTouched('branchPreference')}
              onChange={(event) =>
                onChange({ ...data, branchPreference: event.target.value })
              }
            />
            <p className="text-xs text-muted-foreground">
              Indicá el nombre de la sucursal y la calle donde está ubicada.
            </p>
            <FieldError
              id="branchPreference-error"
              message={showError('branchPreference')}
            />
          </div>
        </div>
      )}
    </div>
  );
}
