'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  EllipsisVertical,
  Monitor,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type PwaInstallButtonProps = {
  locale?: 'pt' | 'en';
  onInstalledChange?: (installed: boolean) => void;
};

type InstallGuide = 'apple' | 'android' | 'desktop';
type DesktopBrowser = 'safari' | 'other';

export function PwaInstallButton({
  locale = 'pt',
  onInstalledChange,
}: PwaInstallButtonProps) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<InstallGuide>('desktop');
  const [desktopBrowser, setDesktopBrowser] = useState<DesktopBrowser>('other');
  const [isInstalled, setIsInstalled] = useState<boolean | null>(null);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );

  const isEnglish = locale === 'en';
  const pathname = usePathname();
  const isDashboardPage =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/my-bookings';

  useEffect(() => {
    const userAgent = window.navigator.userAgent;
    const isAppleMobile =
      /iPhone|iPad|iPod/i.test(userAgent) ||
      (window.navigator.platform === 'MacIntel' &&
        window.navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(userAgent);
    const isMacSafari =
      /Macintosh|Mac OS X/i.test(userAgent) &&
      /Safari/i.test(userAgent) &&
      !/(Chrome|Chromium|CriOS|Edg|OPR|FxiOS)/i.test(userAgent);
    const standaloneNavigator = window.navigator as Navigator & {
      standalone?: boolean;
    };
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      standaloneNavigator.standalone === true;

    setGuide(isAppleMobile ? 'apple' : isAndroid ? 'android' : 'desktop');
    setDesktopBrowser(isMacSafari ? 'safari' : 'other');
    setIsInstalled(standalone);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallFeedback(null);
      setOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (isInstalled !== null) onInstalledChange?.(isInstalled);
  }, [isInstalled, onInstalledChange]);

  const handleInstallClick = async (fromDialog = false) => {
    if (!installPrompt) {
      if (fromDialog) {
        setInstallFeedback(
          guide === 'apple'
            ? isEnglish
              ? 'On iPhone and iPad, Safari does not allow a website to open the install prompt automatically. Use Share, choose “Add to Home Screen” and confirm.'
              : 'No iPhone e iPad, o Safari não permite abrir a instalação automaticamente. Usa Partilhar, escolhe «Adicionar ao ecrã principal» e confirma.'
            : isEnglish
              ? 'This browser has not made a direct install prompt available. Follow the steps beside this card and use your browser menu.'
              : 'Este navegador não disponibilizou a instalação direta. Segue os passos ao lado e utiliza o menu do navegador.',
        );
        document
          .getElementById('install-guide-panel')
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        setOpen(true);
      }
      return;
    }

    const deferredPrompt = installPrompt;
    setInstallPrompt(null);

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setInstallFeedback(null);
        setOpen(false);
      } else {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }
  };

  if (isInstalled) return null;

  const devices: {
    id: InstallGuide;
    label: string;
    Icon: typeof Smartphone;
  }[] = [
    {
      id: 'apple',
      label: 'iPhone / iPad',
      Icon: Smartphone,
    },
    { id: 'android', label: 'Android', Icon: Smartphone },
    {
      id: 'desktop',
      label: 'PC / Mac',
      Icon: Monitor,
    },
  ];

  const installSteps =
    guide === 'apple'
      ? [
          {
            title: isEnglish ? 'Open in Safari' : 'Abre no Safari',
            description: isEnglish
              ? 'If you opened this page inside another app, open it directly in Safari first.'
              : 'Se abriste esta página dentro de outra aplicação, abre-a primeiro diretamente no Safari.',
            Icon: Smartphone,
          },
          {
            title: isEnglish ? 'Tap Share' : 'Toca em Partilhar',
            description: isEnglish
              ? 'Use the Share icon in Safari’s toolbar.'
              : 'Usa o ícone Partilhar na barra de ferramentas do Safari.',
            Icon: Share,
          },
          {
            title: isEnglish
              ? 'Choose Add to Home Screen'
              : 'Escolhe Adicionar ao ecrã principal',
            description: isEnglish
              ? 'Scroll through the available actions if you do not see this option immediately.'
              : 'Percorre as ações disponíveis se esta opção não aparecer logo.',
            Icon: PlusSquare,
          },
          {
            title: isEnglish ? 'Confirm with Add' : 'Confirma em Adicionar',
            description: isEnglish
              ? 'The Silentra icon will be available on your home screen.'
              : 'O ícone da Silentra ficará disponível no ecrã principal.',
            Icon: CheckCircle2,
          },
        ]
      : guide === 'android'
        ? [
            {
              title: isEnglish
                ? 'Open the browser menu'
                : 'Abre o menu do navegador',
              description: isEnglish
                ? 'In Chrome or a compatible browser, tap the three-dot menu.'
                : 'No Chrome ou num navegador compatível, toca no menu dos três pontos.',
              Icon: EllipsisVertical,
            },
            {
              title: isEnglish
                ? 'Choose Install app'
                : 'Escolhe Instalar aplicação',
              description: isEnglish
                ? 'Depending on the browser, it may say “Install app” or “Add to Home screen”.'
                : 'Consoante o navegador, pode aparecer «Instalar aplicação» ou «Adicionar ao ecrã principal».',
              Icon: Download,
            },
            {
              title: isEnglish
                ? 'Confirm installation'
                : 'Confirma a instalação',
              description: isEnglish
                ? 'Accept the browser prompt. You can then open Silentra from your home screen.'
                : 'Aceita a confirmação do navegador. Depois, podes abrir a Silentra no ecrã principal.',
              Icon: CheckCircle2,
            },
          ]
        : desktopBrowser === 'safari'
          ? [
              {
                title: isEnglish
                  ? 'Open the File menu'
                  : 'Abre o menu Ficheiro',
                description: isEnglish
                  ? 'In a compatible version of Safari on macOS, use the menu at the top of your screen.'
                  : 'Numa versão compatível do Safari no macOS, abre o menu no topo do ecrã.',
                Icon: Monitor,
              },
              {
                title: isEnglish
                  ? 'Choose Add to Dock'
                  : 'Escolhe Adicionar à Dock',
                description: isEnglish
                  ? 'Select “Add to Dock” to keep Silentra available like an app.'
                  : 'Seleciona «Adicionar à Dock» para teres a Silentra disponível como uma aplicação.',
                Icon: Download,
              },
            ]
          : [
              {
                title: isEnglish
                  ? 'Look in the address bar'
                  : 'Procura na barra de endereço',
                description: isEnglish
                  ? 'Chrome and Edge may show an install icon on the right side of the address bar.'
                  : 'O Chrome e o Edge podem mostrar um ícone de instalação à direita da barra de endereço.',
                Icon: Download,
              },
              {
                title: isEnglish
                  ? 'Or open the browser menu'
                  : 'Ou abre o menu do navegador',
                description: isEnglish
                  ? 'Choose “Install app” or “Install this site as an app”, if available.'
                  : 'Escolhe «Instalar aplicação» ou «Instalar este site como aplicação», se a opção estiver disponível.',
                Icon: EllipsisVertical,
              },
              {
                title: isEnglish
                  ? 'Confirm installation'
                  : 'Confirma a instalação',
                description: isEnglish
                  ? 'Silentra will open in its own app window when supported by your browser.'
                  : 'Quando o navegador for compatível, a Silentra passa a abrir numa janela própria.',
                Icon: CheckCircle2,
              },
            ];

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleInstallClick()}
        className="h-10 shrink-0 gap-2 rounded-xl border-emerald-300/20 bg-emerald-300/[0.07] px-3 text-xs font-semibold text-emerald-100 hover:border-emerald-200/35 hover:bg-emerald-300/[0.12] sm:px-3.5 sm:text-sm"
        aria-label={
          isEnglish ? 'Install Silentra app' : 'Instalar aplicação Silentra'
        }
      >
        <Download className="size-4" aria-hidden="true" />
        <span className="sm:hidden">{isEnglish ? 'Install' : 'Instalar'}</span>
        <span className="hidden sm:inline">
          {isEnglish ? 'Install app' : 'Instalar app'}
        </span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[min(56rem,calc(100vw-1rem))] flex-col gap-0 overflow-x-clip overflow-y-hidden rounded-[1.5rem] border-white/10 bg-zinc-950/95 p-0 text-zinc-50 shadow-[0_32px_120px_rgba(0,0,0,0.7)] sm:max-h-[min(88dvh,52rem)] sm:w-[calc(100vw-2rem)] sm:max-w-[min(56rem,calc(100vw-2rem))]">
          <div className="relative isolate flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 size-56 max-w-full rounded-full bg-emerald-300/[0.12] blur-[80px]" />
            <div aria-hidden="true" className="pointer-events-none absolute -left-16 top-32 -z-10 size-48 max-w-full rounded-full bg-sky-300/[0.05] blur-[80px]" />

            <DialogHeader className="relative w-full min-w-0 shrink-0 px-5 pb-5 pr-14 pt-6 sm:px-8 sm:pb-6 sm:pt-8">
              <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2">
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-100 sm:text-[11px]">
                  <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{isEnglish ? 'Silentra web app' : 'Aplicação Web Silentra'}</span>
                </span>
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.035] px-2.5 py-1.5 text-[10px] font-medium text-zinc-400 sm:text-[11px]">
                  <ShieldCheck className="size-3.5 shrink-0 text-emerald-200" aria-hidden="true" />
                  <span>{isEnglish ? 'Free · No app store' : 'Gratuita · Sem loja de apps'}</span>
                </span>
              </div>
              <DialogTitle className="max-w-3xl text-[1.65rem] font-semibold leading-tight tracking-tight text-white sm:text-3xl">
                {isEnglish ? 'Your workspace. One tap away.' : 'O teu espaço de trabalho. A um toque.'}
              </DialogTitle>
              <DialogDescription className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-base sm:leading-7">
                {isEnglish
                  ? 'Install Silentra on your device for a quicker, more focused way to access your workspace.'
                  : 'Instala a Silentra no teu dispositivo para acederes ao teu espaço de trabalho de forma mais rápida e prática.'}
              </DialogDescription>
            </DialogHeader>

            <div className="relative w-full min-w-0 space-y-5 px-4 pb-5 sm:space-y-6 sm:px-8 sm:pb-8">
              <section className="min-w-0 rounded-2xl border border-emerald-200/12 bg-gradient-to-br from-emerald-300/[0.075] via-white/[0.025] to-white/[0.015] p-4 sm:p-5">
                <div className="mb-4 flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200/15 bg-emerald-300/[0.09] text-emerald-100">
                    <Sparkles className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white sm:text-base">
                      {isEnglish ? 'Why install Silentra?' : 'Porque instalar a Silentra?'}
                    </h3>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-400">
                      {isEnglish ? 'A few useful advantages, every day.' : 'Pequenas vantagens que fazem diferença no dia a dia.'}
                    </p>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      title: isEnglish ? 'Faster access' : 'Acesso mais rápido',
                      description: isEnglish ? 'Open Silentra directly from your home screen, Dock or taskbar.' : 'Abre a Silentra diretamente pelo ecrã principal, Dock ou barra de tarefas.',
                      Icon: Download,
                    },
                    {
                      title: isEnglish ? 'A focused app window' : 'Uma janela dedicada',
                      description: isEnglish ? 'On supported devices, use Silentra in its own window, without the usual browser tabs.' : 'Nos dispositivos compatíveis, utiliza a Silentra numa janela própria, sem os separadores habituais do navegador.',
                      Icon: Monitor,
                    },
                    {
                      title: isEnglish ? 'Your account stays the same' : 'A tua conta mantém-se',
                      description: isEnglish ? 'Your existing login, workspace and data remain exactly the same.' : 'Manténs o mesmo início de sessão, espaço de trabalho e dados.',
                      Icon: ShieldCheck,
                    },
                    {
                      title: isEnglish ? 'No store or extra cost' : 'Sem loja nem custos extra',
                      description: isEnglish ? 'Install from your browser for free. No separate app-store download or account.' : 'Instala gratuitamente a partir do navegador. Não precisas de outra loja ou conta.',
                      Icon: CheckCircle2,
                    },
                  ].map(({ title, description, Icon }) => (
                    <div key={title} className="flex min-w-0 items-start gap-3 rounded-xl border border-white/[0.06] bg-black/15 p-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-300/[0.08] text-emerald-200">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold leading-5 text-zinc-100">{title}</h4>
                        <p className="mt-1 break-words text-xs leading-5 text-zinc-400">{description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="min-w-0 space-y-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white sm:text-base">
                    {isEnglish ? 'Install on your device' : 'Instalar no teu dispositivo'}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    {isEnglish ? 'Select your device to see the right instructions.' : 'Seleciona o teu dispositivo para veres as instruções certas.'}
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label={isEnglish ? 'Choose your device' : 'Escolhe o teu dispositivo'}
                  className="grid min-w-0 grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-black/25 p-1 sm:gap-1.5 sm:p-1.5"
                >
                  {devices.map(({ id, label, Icon }) => {
                    const selected = guide === id;
                    return (
                      <button
                        key={id}
                        id={`install-guide-tab-${id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls="install-guide-panel"
                        onClick={() => {
                          setGuide(id);
                          setInstallFeedback(null);
                        }}
                        className={selected
                          ? 'flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-emerald-200/20 bg-emerald-300/[0.12] px-1 text-[10px] font-semibold text-emerald-50 transition-colors sm:gap-2 sm:px-3 sm:text-sm'
                          : 'flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-transparent px-1 text-[10px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.045] hover:text-zinc-100 sm:gap-2 sm:px-3 sm:text-sm'}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  id="install-guide-panel"
                  role="tabpanel"
                  aria-labelledby={`install-guide-tab-${guide}`}
                  className="min-w-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5 sm:p-5"
                >
                  <div className="mb-4 flex min-w-0 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-white sm:text-base">
                        {isEnglish ? 'Installation steps' : 'Passos de instalação'}
                      </h4>
                      <p className="mt-1 text-xs text-zinc-500">
                        {isEnglish ? `${installSteps.length} simple steps` : `${installSteps.length} passos simples`}
                      </p>
                    </div>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.035] text-zinc-300">
                      {guide === 'desktop' ? <Monitor className="size-4" aria-hidden="true" /> : <Smartphone className="size-4" aria-hidden="true" />}
                    </span>
                  </div>
                  <ol className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                    {installSteps.map((step, index) => {
                      const StepIcon = step.Icon;
                      return (
                        <li key={step.title} className="flex min-w-0 items-start gap-3 rounded-xl border border-white/[0.06] bg-black/15 p-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200/15 bg-emerald-300/[0.07] text-xs font-semibold tabular-nums text-emerald-100">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <StepIcon className="size-4 shrink-0 text-zinc-300" aria-hidden="true" />
                              <h5 className="min-w-0 break-words text-sm font-semibold leading-5 text-zinc-100">{step.title}</h5>
                            </div>
                            <p className="mt-1.5 break-words text-xs leading-5 text-zinc-400">{step.description}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {isDashboardPage ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallClick(true)}
                    className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                  >
                    <Download className="size-4 shrink-0" aria-hidden="true" />
                    <span>{isEnglish ? 'Install Silentra' : 'Instalar a Silentra'}</span>
                  </button>
                ) : (
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.045] px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                  >
                    <span>{isEnglish ? 'Open dashboard' : 'Abrir dashboard'}</span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                  </Link>
                )}
                {installFeedback ? (
                  <p role="status" aria-live="polite" className="min-w-0 break-words rounded-xl border border-amber-200/10 bg-amber-200/[0.045] px-3 py-2.5 text-xs leading-5 text-amber-100/85">
                    {installFeedback}
                  </p>
                ) : null}
                <p className="flex min-w-0 items-start justify-center gap-2 px-1 text-center text-[11px] leading-5 text-zinc-500 sm:text-xs">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    {isEnglish
                      ? 'Installing adds a shortcut to the web app. You can still use Silentra in your browser, and availability may vary by browser.'
                      : 'A instalação adiciona um atalho para a aplicação Web. Podes continuar a usar a Silentra no navegador e a disponibilidade depende do navegador.'}
                  </span>
                </p>
              </section>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
