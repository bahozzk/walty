import type { WalletProvider } from "./types";

export const appleWalletProvider: WalletProvider = {
  createSaveUrl(): string {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async updateCard(): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async sendNotification(): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async deleteCard(): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
};
