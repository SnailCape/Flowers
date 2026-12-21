import { beforeEach, describe, expect, it } from 'vitest';
import { useBouquetStore } from './useBouquetStore';

describe('language focus', () => {
  beforeEach(() => useBouquetStore.setState({ focusLang: null }));

  it('focuses a tapped language and lets go when it is tapped again', () => {
    const { toggleFocus } = useBouquetStore.getState();
    toggleFocus(2);
    expect(useBouquetStore.getState().focusLang).toBe(2);
    toggleFocus(2);
    expect(useBouquetStore.getState().focusLang).toBeNull();
  });

  it('moves straight to another language, and null always clears', () => {
    const { toggleFocus } = useBouquetStore.getState();
    toggleFocus(0);
    toggleFocus(4);
    expect(useBouquetStore.getState().focusLang).toBe(4);
    toggleFocus(null);
    expect(useBouquetStore.getState().focusLang).toBeNull();
  });
});
