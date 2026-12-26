// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { NewDatabaseModal } from '../features/backstage/components/NewDatabaseModal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('previews, submits and resets the project palette without submitting on preset clicks', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  const root = createRoot(container);
  const create = vi.fn();
  const button = (text: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent === text)!;
  const submit = () => act(() => { container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  try {
    act(() => root.render(<NewDatabaseModal isOpen onClose={vi.fn()} onCreate={create} />));
    act(() => container.querySelectorAll<HTMLButtonElement>('fieldset button')[1].click());
    const inputs = container.querySelectorAll<HTMLInputElement>('input[type=color]');
    expect(inputs[0].value).toBe('#0f766e');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inputs[1], '#112233');
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.querySelector('fieldset span')?.getAttribute('style')).toContain('rgb(17, 34, 51)');
    expect(create).not.toHaveBeenCalled();
    submit();
    expect(create.mock.calls[0][4].frontendColors).toEqual({ primary: '#0f766e', accent: '#112233' });
    act(() => button('ribbonButtons.reset').click());
    submit();
    expect(create.mock.calls[1][4].frontendColors).toBeUndefined();
    act(() => button('startChoice.apiOnly').click());
    expect(container.querySelector('fieldset')).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
