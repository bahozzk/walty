import type { WalletCardInput, WalletCardUpdate, WalletProvider } from "./types";

export const appleWalletProvider: WalletProvider = {
  createSaveUrl(_input: WalletCardInput): string {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async updateCard(_objectId: string, _payload: WalletCardUpdate): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async sendNotification(_objectId: string, _header: string, _body: string): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
  async deleteCard(_objectId: string): Promise<void> {
    throw new Error("Apple Wallet integration is not implemented yet.");
  },
};
