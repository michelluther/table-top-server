import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  const container = () => document.getElementById('toast-container');
  const rendered = () => {
    TestBed.inject(ApplicationRef).tick(); // the container is attached to <body>, outside any fixture
    return Array.from(container()?.querySelectorAll('.ngx-toastr') ?? []);
  };

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 0, 1));
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    service.clear();
    container()?.parentElement?.remove();
    jasmine.clock().uninstall();
  });

  it('renders a toast with the ngx-toastr classes, title and message', () => {
    service.success('Du bist online.', 'Hallo');

    const [toast] = rendered();
    expect(toast.classList).toContain('toast-success');
    expect(toast.querySelector('.toast-title')?.textContent).toContain('Hallo');
    expect(toast.querySelector('.toast-message')?.textContent).toContain('Du bist online.');
    expect(container()?.classList).toContain('toast-bottom-right');
  });

  it('closes itself after the default timeout of 3s', () => {
    service.info('weg gleich');
    jasmine.clock().tick(2999);
    expect(service.toasts().length).toBe(1);
    jasmine.clock().tick(1);
    expect(service.toasts().length).toBe(0);
  });

  it('does not repeat a message that is still shown', () => {
    const first = service.error('Fehler', 'A');
    const second = service.error('Fehler', 'B');
    expect(second.toastId).toBe(first.toastId);
    expect(service.toasts().length).toBe(1);
  });

  it('clears a single toast by id, or all toasts', () => {
    const a = service.info('a');
    service.info('b');
    service.clear(a.toastId);
    expect(service.toasts().map((t) => t.message)).toEqual(['b']);
    service.clear();
    expect(service.toasts().length).toBe(0);
  });

  it('emits onTap on click and keeps the toast when tapToDismiss is false', () => {
    const toast = service.info('Bedenkzeit', undefined, { timeOut: 60000, tapToDismiss: false, progressBar: true });
    let taps = 0;
    toast.onTap.subscribe(() => taps++);

    const [element] = rendered();
    expect(element.querySelector('.toast-progress')).not.toBeNull();
    (element as HTMLElement).click();

    expect(taps).toBe(1);
    expect(service.toasts().length).toBe(1);
  });

  it('closes on click by default and completes onTap', () => {
    let completed = false;
    service.success('klick mich').onTap.subscribe({ complete: () => (completed = true) });
    (rendered()[0] as HTMLElement).click();
    expect(service.toasts().length).toBe(0);
    expect(completed).toBeTrue();
  });

  it('pauses the timeout while hovered', () => {
    const toast = service.info('hover');
    const state = service.toasts().find((t) => t.id === toast.toastId)!;
    jasmine.clock().tick(1000);
    service.pause(state);
    jasmine.clock().tick(10000);
    expect(service.toasts().length).toBe(1);
    service.resume(state);
    jasmine.clock().tick(1999);
    expect(service.toasts().length).toBe(1);
    jasmine.clock().tick(1);
    expect(service.toasts().length).toBe(0);
  });
});

