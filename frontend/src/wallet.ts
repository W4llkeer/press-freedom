import { useCallback, useEffect, useMemo, useState } from "react";
import { GENLAYER_CHAIN_ID, GENLAYER_RPC_URL } from "./chain";

type Hex = `0x${string}`;

type EthereumProvider = {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, handler: (...args: any[]) => void) => void;
  removeListener?: (event: string, handler: (...args: any[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const CHAIN_HEX = `0x${GENLAYER_CHAIN_ID.toString(16)}`;

function isHexAddress(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[a-fA-F0-9]{40}$/.test(value);
}

function firstAddress(value: unknown): Hex | undefined {
  return Array.isArray(value) && isHexAddress(value[0]) ? value[0] : undefined;
}

async function ensureBradbury(provider: EthereumProvider) {
  const active = await provider.request({ method: "eth_chainId" }).catch(() => null);
  if (active === CHAIN_HEX) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: CHAIN_HEX }],
    });
  } catch (error: any) {
    if (error?.code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: CHAIN_HEX,
        chainName: "GenLayer Testnet Bradbury",
        nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
        rpcUrls: [GENLAYER_RPC_URL],
      }],
    });
  }
}

export function useStandardWallet() {
  const [address, setAddress] = useState<Hex | undefined>();
  const [chainId, setChainId] = useState<string>("");
  const [error, setError] = useState("");

  const provider = useMemo(() => {
    if (typeof window === "undefined") return undefined;
    return window.ethereum;
  }, []);

  const refresh = useCallback(async () => {
    if (!provider) return;
    const [accounts, chain] = await Promise.all([
      provider.request({ method: "eth_accounts" }).catch(() => []),
      provider.request({ method: "eth_chainId" }).catch(() => ""),
    ]);
    setAddress(firstAddress(accounts));
    setChainId(typeof chain === "string" ? chain : "");
  }, [provider]);

  const connect = useCallback(async () => {
    setError("");
    if (!provider) {
      setError("No injected wallet found. Install MetaMask or another standard EIP-1193 wallet.");
      return undefined;
    }
    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      await ensureBradbury(provider);
      const selected = firstAddress(accounts);
      setAddress(selected);
      setChainId(CHAIN_HEX);
      return selected;
    } catch (e: any) {
      setError(String(e?.message || "Wallet connection failed."));
      return undefined;
    }
  }, [provider]);

  const disconnect = useCallback(() => {
    setAddress(undefined);
    setError("");
  }, []);

  useEffect(() => {
    refresh();
    if (!provider?.on) return;

    const onAccounts = (accounts: unknown) => setAddress(firstAddress(accounts));
    const onChain = (chain: unknown) => setChainId(typeof chain === "string" ? chain : "");
    provider.on("accountsChanged", onAccounts);
    provider.on("chainChanged", onChain);

    return () => {
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
    };
  }, [provider, refresh]);

  return {
    address,
    chainId,
    connect,
    disconnect,
    error,
    hasWallet: !!provider,
    isConnected: !!address,
    isWrongNetwork: !!chainId && chainId !== CHAIN_HEX,
  };
}

