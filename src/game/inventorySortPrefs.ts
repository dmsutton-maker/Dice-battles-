import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SORTS, InventorySort, readSort } from './inventorySort';

/**
 * Which sort each Inventory sub-tab was left on, remembered on this
 * phone between visits and between launches. A convenience and nothing
 * more: it is not part of the save, never backed up, and if the phone's
 * storage fails the page simply opens on the defaults
 * (DEFAULT_SORTS in inventorySort.ts). Nothing here throws or rejects.
 */
export type SortTab = 'mine' | 'index';
type Sorts = Record<SortTab, InventorySort>;

const STORAGE_KEY = 'dice-battles:inventory-sort';

let current: Sorts = { ...DEFAULT_SORTS };
let loading: Promise<Sorts> | null = null;

export function getInventorySorts(): Sorts {
  return current;
}

/** Read once per launch; every later call shares the same answer. */
export function loadInventorySorts(): Promise<Sorts> {
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          current = {
            mine: readSort(parsed?.mine) ?? current.mine,
            index: readSort(parsed?.index) ?? current.index,
          };
        }
      } catch {
        // The defaults are fine.
      }
      return current;
    })();
  }
  return loading;
}

export function setInventorySort(tab: SortTab, sort: InventorySort): void {
  current = { ...current, [tab]: sort };
  try {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  } catch {
    // Remembering is a nicety; the page already shows the new order.
  }
}

/** Test-only reset so suites do not leak state between cases. */
export function resetInventorySortsForTests(): void {
  current = { ...DEFAULT_SORTS };
  loading = null;
}
