'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, Loader2, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import type { Client, Professional, Service } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  services: Service[];
  professionals: Professional[];
  locale: 'pt' | 'en';
  onCreated: () => void | Promise<void>;
};

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

const fieldClass =
  'min-h-11 w-full min-w-0 rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-emerald-400/40 focus:ring-2 focus:ring-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-60 [color-scheme:dark]';

export function RegisterCompletedAppointmentDialog({
  open,
  onOpenChange,
  clients,
  services,
  professionals,
  locale,
  onCreated,
}: Props) {
  const isEnglish = locale === 'en';
  const today = useMemo(() => localDateValue(), []);
  const [clientId, setClientId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [descriptionProducts, setDescriptionProducts] = useState('');
  const [valueProducts, setValueProducts] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedClient = clients.find((client) => client.id === clientId);
  const selectedService = services.find((service) => service.id === serviceId);
  const rawServiceDuration = Number(selectedService?.duration ?? 30);
  const serviceDurationMinutes = Number.isFinite(rawServiceDuration)
    ? Math.min(Math.max(Math.round(rawServiceDuration), 1), 1440)
    : 30;
  const hasPastSelection = Boolean(
    date &&
      time &&
      new Date(date + 'T' + time + ':00').getTime() +
        serviceDurationMinutes * 60_000 <= Date.now(),
  );

  useEffect(() => {
    if (!open) return;
    setClientId('');
    setManualName('');
    setManualPhone('');
    setManualEmail('');
    setServiceId(services[0]?.id ?? '');
    setProfessionalId(professionals[0]?.id ?? '');
    setDate(localDateValue());
    setTime('');
    setPaymentMethod('');
    setDescriptionProducts('');
    setValueProducts('');
  }, [open, professionals, services]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!serviceId || !professionalId || !date || !time || !paymentMethod) {
      toast.error(
        isEnglish
          ? 'Choose the service, barber, date, time and payment method.'
          : 'Escolhe o serviço, o barbeiro, a data, a hora e o método de pagamento.',
      );
      return;
    }

    const localDateTime = new Date(date + 'T' + time + ':00');
    if (
      Number.isNaN(localDateTime.getTime()) ||
      localDateTime.getTime() + serviceDurationMinutes * 60_000 > Date.now()
    ) {
      toast.error(
        isEnglish
          ? 'The full service duration must already have elapsed.'
          : 'O atendimento tem de estar totalmente terminado.',
      );
      return;
    }

    if (
      !selectedClient &&
      (!manualName.trim() || !manualPhone.trim())
    ) {
      toast.error(
        isEnglish
          ? 'Enter the customer name and phone number.'
          : 'Indica o nome e o telemóvel do cliente.',
      );
      return;
    }

    if (
      !selectedClient &&
      manualEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(manualEmail.trim())
    ) {
      toast.error(
        isEnglish
          ? 'Enter a valid customer email address.'
          : 'Indica um endereço de email válido para o cliente.',
      );
      return;
    }

    const extraValue = valueProducts.trim() ? Number(valueProducts) : 0;
    if (!Number.isFinite(extraValue) || extraValue < 0) {
      toast.error(
        isEnglish
          ? 'The extra product amount is not valid.'
          : 'O valor do produto extra não é válido.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/appointments/register-completed', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: clientId || null,
          clientName: selectedClient?.name_complete ?? manualName.trim(),
          clientPhone: selectedClient?.num_phone ?? manualPhone.trim(),
          clientEmail: selectedClient?.email ?? manualEmail.trim(),
          serviceId,
          professionalId,
          date_hour: localDateTime.toISOString(),
          paymentMethod,
          valueProducts: extraValue,
          descriptionProducts: descriptionProducts.trim(),
        }),
      });

      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error ||
            (isEnglish
              ? 'Could not save this completed appointment.'
              : 'Não foi possível guardar este atendimento.'),
        );
      }

      toast.success(
        isEnglish
          ? 'Completed appointment added to the history.'
          : 'Atendimento registado no histórico.',
      );
      onOpenChange(false);
      await onCreated();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save this completed appointment.'
            : 'Não foi possível guardar este atendimento.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto border-white/10 bg-zinc-950 p-4 text-white shadow-[0_24px_100px_rgba(0,0,0,0.65)] sm:max-h-[min(92dvh,820px)] sm:rounded-2xl sm:p-6">
        <DialogHeader className="pr-8">
          <div className="mb-1 flex size-11 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-400/[0.09] text-violet-200">
            <Scissors className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-xl font-semibold tracking-tight text-zinc-50">
            {isEnglish ? 'Register a completed appointment' : 'Registar atendimento passado'}
          </DialogTitle>
          <DialogDescription className="text-sm leading-6 text-zinc-400">
            {isEnglish
              ? 'Save a visit that happened without an online booking. It will be added as completed and will not reserve the time slot or send customer notifications.'
              : 'Guarda um corte que aconteceu sem marcação online. Fica logo como concluído, não ocupa o horário e não envia notificações ao cliente.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="size-4 text-violet-200" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-zinc-100">
                {isEnglish ? 'Customer' : 'Cliente'}
              </h3>
            </div>

            <div className="grid gap-2">
              <label htmlFor="historical-client" className="text-xs font-medium text-zinc-400">
                {isEnglish ? 'Existing customer' : 'Cliente existente'}{' '}
                <span className="font-normal text-zinc-600">
                  ({isEnglish ? 'optional' : 'opcional'})
                </span>
              </label>
              <select
                id="historical-client"
                className={fieldClass}
                value={clientId}
                onChange={(event) => {
                  setClientId(event.target.value);
                  setManualName('');
                  setManualPhone('');
                  setManualEmail('');
                }}
                disabled={isSubmitting}
              >
                <option value="">
                  {isEnglish ? 'Enter customer details manually' : 'Introduzir cliente manualmente'}
                </option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name_complete}
                    {client.num_phone ? ' · ' + client.num_phone : ''}
                  </option>
                ))}
              </select>
            </div>

            {selectedClient ? (
              <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3 text-xs leading-5 text-zinc-300">
                <p className="font-semibold text-emerald-200">{selectedClient.name_complete}</p>
                <p>{selectedClient.num_phone || (isEnglish ? 'No phone saved' : 'Sem telemóvel guardado')}</p>
                {selectedClient.email ? <p>{selectedClient.email}</p> : null}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <label htmlFor="historical-client-name" className="text-xs font-medium text-zinc-400">
                    {isEnglish ? 'Customer name' : 'Nome do cliente'}
                  </label>
                  <input
                    id="historical-client-name"
                    className={fieldClass}
                    value={manualName}
                    onChange={(event) => setManualName(event.target.value)}
                    maxLength={120}
                    autoComplete="name"
                    required
                    disabled={isSubmitting}
                    placeholder={isEnglish ? 'e.g. John Smith' : 'Ex.: João Silva'}
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="historical-client-phone" className="text-xs font-medium text-zinc-400">
                    {isEnglish ? 'Phone number' : 'Telemóvel'}
                  </label>
                  <input
                    id="historical-client-phone"
                    className={fieldClass}
                    value={manualPhone}
                    onChange={(event) => setManualPhone(event.target.value)}
                    maxLength={40}
                    autoComplete="tel"
                    required
                    disabled={isSubmitting}
                    placeholder="+351 900 000 000"
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <label htmlFor="historical-client-email" className="text-xs font-medium text-zinc-400">
                    {isEnglish ? 'Email (optional)' : 'Email (opcional)'}
                  </label>
                  <input
                    id="historical-client-email"
                    type="email"
                    className={fieldClass}
                    value={manualEmail}
                    onChange={(event) => setManualEmail(event.target.value)}
                    maxLength={254}
                    autoComplete="email"
                    disabled={isSubmitting}
                    placeholder="cliente@email.com"
                  />
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 sm:p-4">
            <h3 className="text-sm font-semibold text-zinc-100">
              {isEnglish ? 'Appointment details' : 'Detalhes do atendimento'}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <label htmlFor="historical-service" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Service' : 'Serviço'}
                </label>
                <select
                  id="historical-service"
                  className={fieldClass}
                  value={serviceId}
                  onChange={(event) => setServiceId(event.target.value)}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">{isEnglish ? 'Choose a service' : 'Escolher serviço'}</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="historical-professional" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Barber' : 'Barbeiro'}
                </label>
                <select
                  id="historical-professional"
                  className={fieldClass}
                  value={professionalId}
                  onChange={(event) => setProfessionalId(event.target.value)}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">{isEnglish ? 'Choose a barber' : 'Escolher barbeiro'}</option>
                  {professionals.map((professional) => (
                    <option key={professional.id} value={professional.id}>
                      {professional.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="historical-date" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Date' : 'Data'}
                </label>
                <input
                  id="historical-date"
                  type="date"
                  className={fieldClass}
                  value={date}
                  max={localDateValue()}
                  onChange={(event) => setDate(event.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="historical-time" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Time' : 'Hora'}
                </label>
                <input
                  id="historical-time"
                  type="time"
                  className={fieldClass}
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>
            <p className="text-[11px] leading-5 text-zinc-500">
              {isEnglish
                ? 'Only appointments whose full service duration has elapsed can be registered.'
                : 'Só podes registar atendimentos cuja duração completa já tenha terminado.'}
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 sm:p-4">
            <h3 className="text-sm font-semibold text-zinc-100">
              {isEnglish ? 'Payment received' : 'Pagamento recebido'}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <label htmlFor="historical-payment" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Payment method' : 'Método de pagamento'}
                </label>
                <select
                  id="historical-payment"
                  className={fieldClass}
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">{isEnglish ? 'Choose payment method' : 'Escolher método'}</option>
                  <option value="cash">{isEnglish ? 'Cash' : 'Dinheiro'}</option>
                  <option value="mbway">MB WAY</option>
                  <option value="card">{isEnglish ? 'Card' : 'Cartão'}</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="historical-product-value" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Extra products (€)' : 'Produtos extra (€)'}
                  <span className="ml-1 font-normal text-zinc-600">
                    ({isEnglish ? 'optional' : 'opcional'})
                  </span>
                </label>
                <input
                  id="historical-product-value"
                  type="number"
                  min="0"
                  max="100000"
                  step="0.01"
                  className={fieldClass}
                  value={valueProducts}
                  onChange={(event) => setValueProducts(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="0,00"
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label htmlFor="historical-product-description" className="text-xs font-medium text-zinc-400">
                  {isEnglish ? 'Extra product details' : 'Descrição dos produtos extra'}
                  <span className="ml-1 font-normal text-zinc-600">
                    ({isEnglish ? 'optional' : 'opcional'})
                  </span>
                </label>
                <input
                  id="historical-product-description"
                  className={fieldClass}
                  value={descriptionProducts}
                  onChange={(event) => setDescriptionProducts(event.target.value)}
                  maxLength={500}
                  disabled={isSubmitting}
                  placeholder={isEnglish ? 'e.g. Styling clay' : 'Ex.: Pomada'}
                />
              </div>
            </div>
          </section>

          <div className="rounded-xl border border-violet-400/15 bg-violet-400/[0.045] p-3 text-xs leading-5 text-zinc-400">
            {isEnglish
              ? 'This record is saved as completed straight away. It does not block the calendar or send booking confirmations, reminders or review emails.'
              : 'Este registo fica logo como concluído. Não bloqueia a agenda nem envia confirmações, lembretes ou emails de avaliação.'}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="min-h-11 text-zinc-300 hover:bg-white/[0.06] hover:text-white"
            >
              {isEnglish ? 'Cancel' : 'Cancelar'}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !hasPastSelection || !serviceId || !professionalId || !paymentMethod}
              className="min-h-11 bg-violet-500 px-5 text-white hover:bg-violet-400 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Scissors className="mr-2 size-4" aria-hidden="true" />
              )}
              {isSubmitting
                ? isEnglish
                  ? 'Saving…'
                  : 'A guardar…'
                : isEnglish
                  ? 'Save completed appointment'
                  : 'Registar atendimento'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
