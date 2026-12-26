import { OrmVaultRepository } from "./orm-vault.repository";
import type { IVaultBackendRepository } from "./vault-backend.types";

export const createVaultBackendRepository = (): IVaultBackendRepository => {
  return new OrmVaultRepository();
};

export const vaultBackendRepository = createVaultBackendRepository();
