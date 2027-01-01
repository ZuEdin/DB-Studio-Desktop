// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CronBuilderModal,
  parseInitialCronForBuilder,
} from '../features/scheduler/CronBuilderModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe('AUD-004 (T4) – CronBuilderModal preserves initialValue and unknown expressions', () => {
  const roots: Array<{ root: ReturnType<typeof createRoot>; container: HTMLDivElement }> = [];

  afterEach(() => {
    for (const { root, container } of roots.splice(0)) {
      act(() => root.unmount());
      container.remove();
    }
  });

  function mountModal(initialValue: string, onSave = vi.fn(), onClose = vi.fn()) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <CronBuilderModal initialValue={initialValue} onSave={onSave} onClose={onClose} />
      );
    });
    roots.push({ root, container });
    return { container, onSave, onClose };
  }

  it('parses weekly, daily, hourly, minute-interval and custom expressions accurately', () => {
    expect(parseInitialCronForBuilder('0 9 * * 1')).toMatchObject({
      type: 'weekly',
      minute: '0',
      hour: '9',
      dayOfWeek: '1',
    });
    expect(parseInitialCronForBuilder('*/15 * * * *')).toMatchObject({
      type: 'minutes',
      intervalMinutes: '15',
    });
    expect(parseInitialCronForBuilder('30 14 * * *')).toMatchObject({
      type: 'daily',
      minute: '30',
      hour: '14',
    });
    expect(parseInitialCronForBuilder('*/15 8-18 * * 1-5')).toMatchObject({
      type: 'custom',
      customCron: '*/15 8-18 * * 1-5',
    });
  });

  it('preserves "0 9 * * 1" unchanged when clicking apply without edits', () => {
    const { container, onSave } = mountModal('0 9 * * 1');
    const applyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('small_mod.scheduler.apply_btn')
    );
    expect(applyBtn).toBeTruthy();

    act(() => {
      applyBtn!.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('0 9 * * 1');
  });

  it('preserves complex custom expressions ("*/15 8-18 * * 1-5") unchanged on apply', () => {
    const { container, onSave } = mountModal('*/15 8-18 * * 1-5');
    const applyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('small_mod.scheduler.apply_btn')
    );
    expect(applyBtn).toBeTruthy();

    act(() => {
      applyBtn!.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('*/15 8-18 * * 1-5');
  });

  it('does not call onSave when clicking cancel', () => {
    const { container, onSave, onClose } = mountModal('0 9 * * 1');
    const cancelBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('small_mod.scheduler.cancel_btn')
    );
    expect(cancelBtn).toBeTruthy();

    act(() => {
      cancelBtn!.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});
