export type WalletPlatform = "google" | "apple" | "web_fallback";

export interface WalletCardInput {
  issuerName: string;
  classId: string;
  objectId: string;
  businessName: string;
  firstName: string;
  qrToken: string;
  currentStamps: number;
  stampsRequired: number;
  rewardLabel: string;
  brandColor: string;
  logoUrl?: string | null;
}

export interface WalletCardUpdate {
  loyaltyPoints?: {
    label: string;
    balance: {
      string: string;
    };
  };
  heroImage?: {
    sourceUri: {
      uri: string;
    };
    contentDescription?: {
      defaultValue: {
        language: string;
        value: string;
      };
    };
  };
  state?: "ACTIVE" | "INACTIVE" | "EXPIRED" | "COMPLETED";
}

export interface WalletProvider {
  createSaveUrl(input: WalletCardInput): string;
  updateCard(objectId: string, payload: WalletCardUpdate): Promise<void>;
  sendNotification(objectId: string, header: string, body: string): Promise<void>;
  deleteCard(objectId: string): Promise<void>;
}
