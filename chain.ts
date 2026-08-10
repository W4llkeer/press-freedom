import { defineChain } from "viem";

// GenLayer Testnet Bradbury (from `genlayer network info`).
export const GENLAYER_CHAIN_ID = 4221;
export const GENLAYER_RPC_URL = "https://rpc-bradbury.genlayer.com";
export const GENLAYER_EXPLORER_URL = "https://explorer-bradbury.genlayer.com";

// Deployed (fixed) PressFreedom contract on Testnet Bradbury.
export const CONTRACT_ADDRESS = "0x76B0fC19A273DD9756482AebE940a49bF3eEdD71" as const;

// genlayer-js network alias for client.connect(...) and the chains export.
export const GENLAYER_NETWORK = "testnetBradbury" as const;

export const genLayerBradbury = defineChain({
  id: GENLAYER_CHAIN_ID,
  name: "GenLayer Testnet Bradbury",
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
