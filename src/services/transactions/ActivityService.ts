import AsyncStorage from '@react-native-async-storage/async-storage';

export type Ron1nActivityType =
  | 'FORGE'
  | 'RESTORE'
  | 'COPY'
  | 'RECEIVE_VIEW'
  | 'RECOVERY_VIEW'
  | 'SEND_REVIEW'
  | 'SEND_BLOCKED'
  | 'SECURITY'
  | 'SYNC'
  | 'ERROR';

export type Ron1nActivity = {
  id: string;
  type: Ron1nActivityType;
  title: string;
  detail: string;
  createdAt: string;
  archived?: boolean;
};

const ACTIVITY_KEY = 'ron1n_activity_v1';
const MAX_ACTIVITY_ITEMS = 150;

export class ActivityService {
  static async addActivity(
    type: Ron1nActivityType,
    title: string,
    detail: string
  ): Promise<void> {
    // Uses getAllRaw (not getActivities) so archived entries are kept
    // across new activity being added, instead of being silently dropped
    // by the cap below.
    const current = await this.getAllRaw();

    const event: Ron1nActivity = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type,
      title,
      detail,
      createdAt: new Date().toISOString(),
    };

    const next = [event, ...current].slice(0, MAX_ACTIVITY_ITEMS);
    await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  }

  static async getActivities(): Promise<Ron1nActivity[]> {
    return this.getAllRaw().then((all) => all.filter((item) => !item.archived));
  }

  static async getArchivedActivities(): Promise<Ron1nActivity[]> {
    return this.getAllRaw().then((all) => all.filter((item) => item.archived));
  }

  private static async getAllRaw(): Promise<Ron1nActivity[]> {
    try {
      const raw = await AsyncStorage.getItem(ACTIVITY_KEY);

      if (!raw) {
        return [];
      }

      const parsed = JSON.parse(raw);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((item) => item && item.id && item.type && item.title)
        .sort((a, b) => {
          const aTime = new Date(a.createdAt || 0).getTime();
          const bTime = new Date(b.createdAt || 0).getTime();
          return bTime - aTime;
        });
    } catch (error) {
      console.warn('Failed to read local activity:', error);
      return [];
    }
  }

  // Used by ActivityScreen's own "archive" action - every entry is kept,
  // just flagged archived=true and hidden from the default (unarchived)
  // view. Nothing is removed from storage here. Settings' deliberate data
  // wipe flows (Clear Private Activity, Clear Local Non-Vault Data, Delete
  // Local Vault) intentionally keep using clearActivities() below instead -
  // those are an explicit "delete this for good" action, not casual
  // activity-list tidying, so archiving would not satisfy their own stated
  // purpose.
  static async archiveAll(): Promise<void> {
    const all = await this.getAllRaw();
    const next = all.map((item) => ({ ...item, archived: true }));
    await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  }

  static async unarchive(id: string): Promise<void> {
    const all = await this.getAllRaw();
    const next = all.map((item) => (item.id === id ? { ...item, archived: false } : item));
    await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  }

  static async clearActivities(): Promise<void> {
    await AsyncStorage.removeItem(ACTIVITY_KEY);
  }
}
