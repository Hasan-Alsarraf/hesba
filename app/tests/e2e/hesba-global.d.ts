export {};

declare global {
  interface Window {
    /** Dev-only hook exposed by src/main.tsx for seeding and inspecting data. */
    __hesba: {
      repo: typeof import('../../src/data/repo').repo;
      listGroups: typeof import('../../src/data/repo').listGroups;
      listMembers: typeof import('../../src/data/repo').listMembers;
      listExpenses: typeof import('../../src/data/repo').listExpenses;
      listSettlements: typeof import('../../src/data/repo').listSettlements;
      setUpdateReady: typeof import('../../src/ui/update/updateState').setUpdateReady;
    };
  }
}
