// @vitest-environment jsdom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NumberInput } from '../src/components/ui/NumberInput';

let host: HTMLDivElement;
let root: Root;
let prevActEnv: unknown;
let latest = -1;

function Harness({ initial }: { initial: number }) {
  const [value, setValue] = useState(initial);
  latest = value;
  return createElement(
    'div',
    null,
    createElement(NumberInput, { value, onValueChange: setValue, 'aria-label': 'meta' }),
    createElement('button', { type: 'button', onClick: () => setValue(2900) }, 'externo')
  );
}

function typeInto(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  prevActEnv = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevActEnv);
});

describe('NumberInput', () => {
  it('permite apagar o campo sem reaparecer "0" e não gera "080"', () => {
    act(() => root.render(createElement(Harness, { initial: 115 })));
    const input = host.querySelector('input')!;
    expect(input.value).toBe('115');

    typeInto(input, '');
    expect(input.value).toBe('');
    expect(latest).toBe(0);

    typeInto(input, '80');
    expect(input.value).toBe('80');
    expect(latest).toBe(80);
  });

  it('remove zeros à esquerda e sincroniza mudança externa', () => {
    act(() => root.render(createElement(Harness, { initial: 0 })));
    const input = host.querySelector('input')!;
    typeInto(input, '080');
    expect(input.value).toBe('80');
    expect(latest).toBe(80);

    act(() => host.querySelector('button')!.click());
    expect(input.value).toBe('2900');
  });

  it('restaura o valor ao sair do campo vazio', () => {
    act(() => root.render(createElement(Harness, { initial: 80 })));
    const input = host.querySelector('input')!;
    typeInto(input, '');
    act(() => {
      input.focus();
      input.blur();
    });
    expect(input.value).toBe('0');
  });
});
