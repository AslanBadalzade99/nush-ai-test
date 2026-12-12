import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { api, setToken, setUnauthorizedHandler } from "./api";
import { storage } from "./utils/storage";
import type { Lang } from "./i18n";

WebBrowser.maybeCompleteAuthSession();

const TOKEN_KEY = "auth_token";
export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  role: string;
  language: Lang;
  profile: any | null;
  targets: any | null;
  referral_code?: string;
  boost_until?: string | null;
};

type Ctx = {
  user: User | null | undefined;
  setUser: (u: User) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  googleLogin: () => Promise<void>;
  telegramLogin: (initData: string) => Promise<void>;
  appleLogin: (identityToken: string, name: string, nonce: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthContext);

const extractSessionId = (url?: string | null) => url?.match(/[?#&]session_id=([^&#]+)/)?.[1] ?? null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null | undefined>(undefined);
  const sent = useRef(new Set<string>());

  const clear = useCallback(async () => {
    await storage.secureRemove(TOKEN_KEY);
    setToken(null);
    setUserState(null);
  }, []);

  const finish = useCallback(async (tok: string, u: User) => {
    await storage.secureSet(TOKEN_KEY, tok);
    setToken(tok);
    setUserState(u);
  }, []);

  const exchange = useCallback(
    async (sid: string) => {
      if (sent.current.has(sid)) return false;
      sent.current.add(sid);
      const r = await api<{ session_token: string; user: User }>("/auth/session", { body: { session_id: sid } });
      await finish(r.session_token, r.user);
      return true;
    },
    [finish],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => void clear());
    (async () => {
      try {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const sid = extractSessionId(window.location.href);
          if (sid) {
            await exchange(sid);
            window.history.replaceState(window.history.state, "", window.location.pathname);
            return;
          }
        } else {
          const sid = extractSessionId(await Linking.getInitialURL());
          if (sid && (await exchange(sid).catch(() => false))) return;
        }
        const tok = await storage.secureGet(TOKEN_KEY, null);
        if (!tok) return setUserState(null);
        setToken(tok as string);
        setUserState(await api<User>("/auth/me"));
      } catch {
        await clear();
      }
    })();
  }, [clear, exchange]);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>("/auth/login", { body: { email, password } });
    await finish(r.token, r.user);
  };
  const register = async (email: string, password: string, name: string) => {
    const lang = await storage.getItem("lang", "az");
    const r = await api<{ token: string; user: User }>("/auth/register", { body: { email, password, name } });
    await finish(r.token, { ...r.user, language: (lang as any) ?? "az" });
  };

  const googleLogin = async () => {
    if (Platform.OS === "web") {
      const redirect = window.location.origin + "/";
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
      return;
    }
    const redirect = Linking.createURL("");
    let captured: string | null = null;
    const sub = Linking.addEventListener("url", (e) => (captured = e.url));
    try {
      const res = await WebBrowser.openAuthSessionAsync(`https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`, redirect);
      const url = (res.type === "success" ? res.url : null) ?? captured ?? (await Linking.getInitialURL());
      const sid = extractSessionId(url);
      if (sid) await exchange(sid);
    } finally {
      sub.remove();
    }
  };

  const telegramLogin = async (initData: string) => {
    const r = await api<{ token: string; user: User }>("/auth/telegram", { body: { init_data: initData } });
    await finish(r.token, r.user);
  };

  const appleLogin = async (identityToken: string, name: string, nonce: string) => {
    const r = await api<{ token: string; user: User }>("/auth/apple", { body: { identity_token: identityToken, name, nonce } });
    await finish(r.token, r.user);
  };

  const refresh = async () => setUserState(await api<User>("/auth/me"));

  return (
    <AuthContext.Provider value={{ user, setUser: setUserState, login, register, googleLogin, telegramLogin, appleLogin, logout: clear, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
