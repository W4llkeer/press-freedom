import { defineChain } from "viem";

// GenLayer StudioNet (from `genlayer network info`).
export const GENLAYER_CHAIN_ID = 61999;
export const GENLAYER_RPC_URL = "https://studio.genlayer.com/api";
export const GENLAYER_EXPLORER_URL = "https://explorer-studio.genlayer.com";

// Deployed authority-bound multi-source PressFreedom contract on StudioNet.
export const CONTRACT_ADDRESS = "0xe5d699873025d2C279C077eFe056F262529CF95d" as const;

// genlayer-js network alias for client.connect(...) and the chains export.
export const GENLAYER_NETWORK = "studionet" as const;

export const genLayerBradbury = defineChain({
  id: GENLAYER_CHAIN_ID,
  name: "GenLayer StudioNet",
  nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
  rpcUrls: {
    default: { http: [GENLAYER_RPC_URL] },
    public: { http: [GENLAYER_RPC_URL] },
  },
  blockExplorers: {
    default: { name: "GenLayer Explorer", url: GENLAYER_EXPLORER_URL },
  },
  testnet: true,
});
