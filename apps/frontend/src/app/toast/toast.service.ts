import {
  ApplicationRef,
  Component,
  ComponentRef,
  DOCUMENT,
  EnvironmentInjector,
  Injectable,
  createComponent,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Observable, Subject } from 'rxjs';

/**
 * Minimal replacement for ngx-toastr (unmaintained, no Angular 22 support).
 * Keeps its API surface as used in this app and its DOM/CSS classes, so the
 * toast styles in styles.css apply unchanged.
 */

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  /** Milliseconds until the toast closes itself. */
  timeOut?: number;
  /** Close the toast when it is clicked. */
  tapToDismiss?: boolean;
  /** Show a bar that shrinks until the toast closes. */
  progressBar?: boolean;
}

export interface ActiveToast {
  toastId: number;
  /** Emits when the toast is clicked; completes when the toast closes. */
  onTap: Observable<void>;
}

interface Toast {
  id: number;
  type: ToastType;
  message: string;
  title?: string;
  options: Required<ToastOptions>;
  tap: Subject<void>;
  paused: ReturnType<typeof signal<boolean>>;
  remaining: number;
  startedAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

const DEFAULT_OPTIONS: Required<ToastOptions> = {
  timeOut: 3000,
  tapToDismiss: true,
  progressBar: false,
};

@Component({
  selector: 'app-toast-container',
  template: `
    <div id="toast-container" class="toast-container toast-bottom-right">
      @for (toast of toasts(); track toast.id) {
        <div
          class="ngx-toastr toast-{{ toast.type }}"
          role="alert"
          (click)="service.tap(toast)"
          (mouseenter)="service.pause(toast)"
          (mouseleave)="service.resume(toast)"
        >
          @if (toast.title) {
            <div class="toast-title">{{ toast.title }}</div>
          }
          <div class="toast-message">{{ toast.message }}</div>
          @if (toast.options.progressBar) {
            <div
              class="toast-progress"
              [style.animation-duration.ms]="toast.options.timeOut"
              [style.animation-play-state]="
                toast.paused() ? 'paused' : 'running'
              "
            ></div>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .toast-progress {
      width: 100%;
      animation-name: toast-progress;
      animation-timing-function: linear;
      animation-fill-mode: forwards;
    }
    @keyframes toast-progress {
      from {
        width: 100%;
      }
      to {
        width: 0;
      }
    }
  `,
})
export class ToastContainerComponent {
  protected readonly service = inject(ToastService);
  protected readonly toasts = this.service.toasts;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(EnvironmentInjector);
  private readonly document = inject(DOCUMENT);
  private container?: ComponentRef<ToastContainerComponent>;
  private nextId = 1;

  readonly toasts = signal<readonly Toast[]>([]);

  success(
    message: string,
    title?: string,
    options?: ToastOptions,
  ): ActiveToast {
    return this.show('success', message, title, options);
  }

  error(message: string, title?: string, options?: ToastOptions): ActiveToast {
    return this.show('error', message, title, options);
  }

  info(message: string, title?: string, options?: ToastOptions): ActiveToast {
    return this.show('info', message, title, options);
  }

  warning(
    message: string,
    title?: string,
    options?: ToastOptions,
  ): ActiveToast {
    return this.show('warning', message, title, options);
  }

  /** Close one toast, or all toasts when no id is given. */
  clear(toastId?: number): void {
    for (const toast of this.toasts()) {
      if (toastId === undefined || toast.id === toastId) this.remove(toast);
    }
  }

  /** @internal Called by the container on click. */
  tap(toast: Toast): void {
    toast.tap.next();
    if (toast.options.tapToDismiss) this.remove(toast);
  }

  /** @internal Hovering keeps the toast open. */
  pause(toast: Toast): void {
    if (toast.paused()) return;
    clearTimeout(toast.timer);
    toast.remaining -= Date.now() - toast.startedAt;
    toast.paused.set(true);
  }

  /** @internal */
  resume(toast: Toast): void {
    if (!toast.paused()) return;
    toast.paused.set(false);
    this.startTimer(toast, toast.remaining);
  }

  private show(
    type: ToastType,
    message: string,
    title?: string,
    options?: ToastOptions,
  ): ActiveToast {
    // Like ngx-toastr's preventDuplicates: an identical message that is still shown is not repeated.
    const duplicate = this.toasts().find((t) => t.message === message);
    if (duplicate) return this.toActive(duplicate);

    const merged = { ...DEFAULT_OPTIONS, ...options };
    const toast: Toast = {
      id: this.nextId++,
      type,
      message,
      title,
      options: merged,
      tap: new Subject<void>(),
      paused: signal(false),
      remaining: merged.timeOut,
      startedAt: 0,
    };
    this.ensureContainer();
    this.toasts.update((list) => [...list, toast]);
    this.startTimer(toast, merged.timeOut);
    return this.toActive(toast);
  }

  private startTimer(toast: Toast, ms: number): void {
    toast.startedAt = Date.now();
    toast.timer = setTimeout(() => this.remove(toast), Math.max(ms, 0));
  }

  private remove(toast: Toast): void {
    if (!this.toasts().includes(toast)) return;
    clearTimeout(toast.timer);
    this.toasts.update((list) => list.filter((t) => t !== toast));
    toast.tap.complete();
  }

  private toActive(toast: Toast): ActiveToast {
    return { toastId: toast.id, onTap: toast.tap.asObservable() };
  }

  private ensureContainer(): void {
    if (this.container) return;
    this.container = createComponent(ToastContainerComponent, {
      environmentInjector: this.injector,
    });
    this.appRef.attachView(this.container.hostView);
    this.document.body.appendChild(this.container.location.nativeElement);
  }
}
